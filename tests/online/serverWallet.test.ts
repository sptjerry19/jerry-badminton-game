import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameApi } from '../../server/game/GameApi';
import { GameStore } from '../../server/game/GameStore';
import { Wallet, walletConfig } from '../../server/game/Wallet';
import type { MatchResult } from '../../src/net/MatchResult';
import { levelOf, type WalletState } from '../../src/wardrobe/Wallet';
import { defaultOutfit, wardrobeCatalog, type WardrobeCatalog, type WardrobeItem } from '../../src/wardrobe/WardrobeCatalog';
import { doubles, GameServer, singles, START, USERS } from './gameServer';

const item = (id: string, slot: WardrobeItem['slot'], more: Partial<WardrobeItem> = {}): WardrobeItem => ({ id, slot, name: id, description: '', swatch: '#fff', owned: false, ...more });
/** The items of the F04 cases, and one default for each slot. */
const catalog: WardrobeCatalog = { version: 7, defaults: { racket: 'racket-0', shoes: 'shoes-0', pants: 'pants-0', shirt: 'shirt-0',
  wristband: 'wristband-0', headband: 'headband-0', socks: 'socks-0', trail: 'trail-0', smash: 'smash-0', celebration: 'celebration-0' }, items: [
  ...(['wristband', 'headband', 'socks', 'trail', 'smash', 'celebration'] as const).map(slot => item(slot + '-0', slot, { owned: true })),
  item('racket-0', 'racket', { owned: true }), item('shoes-0', 'shoes', { owned: true }), item('pants-0', 'pants', { owned: true }), item('shirt-0', 'shirt', { owned: true }),
  item('v1', 'racket', { price: 300 }), item('g1', 'shoes', { price: 300 }), item('ao', 'shirt', { price: 200 }), item('quan', 'pants', { price: 200 }),
  item('v1-free', 'racket', { owned: true }), item('q1', 'pants', { owned: true }), item('a1', 'shirt', { owned: true, retired: true }), item('old', 'shirt', { price: 100, retired: true }), item('band', 'wristband', { price: 10 }),
] };
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, M1 = uuid(1);
const rows = (store: GameStore, account = 1) => store.sql<{ source: string; coins: number; xp: number }>('SELECT source, coins, xp FROM ledger WHERE account = ? ORDER BY id').all(account).map(row => ({ ...row }));

/** A store file that `open` closes and opens again, as a restarted server does. */
function onFile(run: (open: (items?: WardrobeCatalog) => { store: GameStore; wallet: Wallet }) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'jb-wallet-')), now = () => START;
  let store: GameStore | undefined;
  try {
    run((items = catalog) => { store?.close(); store = new GameStore(join(dir, 'game.db'), { now }); return { store, wallet: new Wallet(store, new GameApi({ store }), { catalog: items, now }) }; });
  } finally { store?.close(); rmSync(dir, { recursive: true }); }
}
let server: GameServer, wallet: Wallet;
const give = (coins: number, xp = 0, account = USERS.a) => { server.store.seen(account); wallet.grant(account.id, 'test:start', { coins, xp }); };
const state = async (token = 'a') => (await server.call(token, 'GET', '/wallet')).body as WalletState;
const buy = (id: string, ticket: string, token = 'a', version = catalog.version) => server.call(token, 'POST', '/wallet/purchases', { ticket, item: id, catalog: version });
beforeEach(async () => { server = new GameServer(); wallet = new Wallet(server.store, server.api, { catalog, now: () => server.now }); await server.start(); });
afterEach(() => server.close());

describe('F04 mua đồ', () => {
  it('F04-01 hai phiên cùng xác nhận một phiếu: trừ một lần, một quyền sở hữu; gửi lại được cùng giao dịch', async () => {
    give(300);
    const [one, two] = await Promise.all([buy('v1', M1), buy('v1', M1)]);
    expect([one.status, two.status]).toEqual([200, 200]);
    expect(one.body.purchase).toEqual({ ticket: M1, item: 'v1', price: 300, at: server.now });
    expect(two.body.purchase).toEqual(one.body.purchase);
    expect(await state()).toMatchObject({ coins: 0, owned: ['v1'] });
    server.now += 3600_000;
    const again = await buy('v1', M1), fresh = await buy('v1', uuid(2));
    expect([again.status, again.body.purchase]).toEqual([200, one.body.purchase]);
    expect([fresh.status, fresh.body]).toEqual([409, { error: 'owned' }]);
    expect(await state()).toMatchObject({ coins: 0, owned: ['v1'] });
    expect(rows(server.store)).toEqual([{ source: 'test:start', coins: 300, xp: 0 }, { source: 'purchase:' + M1, coins: -300, xp: 0 }]);
  });
  it('F04-02 thiếu xu không để lại dấu vết; hai món cùng lúc chỉ một món thành công', async () => {
    give(299);
    expect(await buy('g1', M1)).toEqual({ status: 409, body: { error: 'not-enough-coins' } });
    expect(await state()).toMatchObject({ coins: 299, owned: [] });
    expect(rows(server.store)).toHaveLength(1);
    const answers = await Promise.all([buy('ao', uuid(2)), buy('quan', uuid(3))]);
    expect(answers.map(a => a.status).sort()).toEqual([200, 409]);
    expect(answers.find(a => a.status === 409)!.body).toEqual({ error: 'not-enough-coins' });
    const { coins, owned } = await state();
    expect([coins, owned]).toEqual([99, [answers[0].status === 200 ? 'ao' : 'quan']]);
  });
  it('phiếu đã dùng không mua được món khác và không dùng được ở tài khoản khác', async () => {
    give(900); give(900, 0, USERS.b);
    await buy('v1', M1);
    expect((await buy('ao', M1)).body).toEqual({ error: 'ticket-used' });
    expect((await buy('v1', M1, 'b')).body).toEqual({ error: 'ticket-used' });
    expect(await state('b')).toMatchObject({ coins: 900, owned: [] });
  });
  it('món miễn phí, đã ngừng bán, không có hay danh mục cũ đều không bán; phiếu cũ vẫn trả lời sau khi danh mục đổi', async () => {
    give(900);
    for (const id of ['racket-0', 'old', 'nothing', '__proto__']) expect((await buy(id, M1)).body).toEqual({ error: 'not-for-sale' });
    expect((await buy('v1', M1, 'a', 6)).body).toEqual({ error: 'catalog-changed' });
    expect((await buy('v1', M1)).status).toBe(200);
    expect((await buy('v1', M1, 'a', 6)).status).toBe(200);
    for (const body of [{}, { ticket: 'x', item: 'ao', catalog: 7 }, { ticket: uuid(9), item: 5, catalog: 7 }, { ticket: [uuid(9)], item: 'ao', catalog: 7 }, { ticket: uuid(9), item: 'ao' }])
      expect(await server.call('a', 'POST', '/wallet/purchases', body)).toEqual({ status: 400, body: { error: 'bad-request' } });
    expect(await state()).toMatchObject({ coins: 600, owned: ['v1'] });
  });
  it('khởi động lại với cùng tệp vẫn giữ xu, đồ và phiếu', () => onFile(open => {
    let s = open();
    s.store.seen(USERS.a); s.wallet.grant(1, 'test:start', { coins: 500 });
    const bought = s.wallet.buy(1, { ticket: M1, item: 'v1', catalog: 7 }, 5);
    s.wallet.wear(1, { ...catalog.defaults, racket: 'v1' });
    s = open();
    expect(s.wallet.state(1)).toMatchObject({ coins: 200, owned: ['v1'], outfit: { racket: 'v1' } });
    expect(s.wallet.buy(1, { ticket: M1, item: 'v1', catalog: 7 }, 9)).toEqual(bought);
    expect(rows(s.store)).toHaveLength(2);
  }));
});

describe('F04 sổ xu và XP', () => {
  it('mỗi nguồn cộng một lần; tiêu quá số dư thì hủy cả giao dịch bên ngoài', () => {
    give(100, 10);
    expect(wallet.grant(1, 'quest:q1', { coins: 10 })).toBe(true);
    expect(wallet.grant(1, 'quest:q1', { coins: 10 })).toBe(false);
    expect(wallet.spend(1, 'entry:e1', 60)).toBe(true);
    expect(wallet.spend(1, 'entry:e1', 60)).toBe(false);
    expect(wallet.balance(1)).toEqual({ coins: 50, xp: 10 });
    expect(() => server.store.transaction(() => { wallet.grant(1, 'mail:m1', { xp: 5 }); wallet.spend(1, 'entry:e2', 56); })).toThrow('not-enough-coins');
    expect(wallet.balance(1)).toEqual({ coins: 50, xp: 10 });
    for (const bad of [-1, 1.5, NaN, Infinity]) { expect(() => wallet.grant(1, 'x', { coins: bad })).toThrow(); expect(() => wallet.spend(1, 'x', bad)).toThrow(); }
  });
  it('cộng và tiêu trùng tên nguồn, hoặc nguồn cũ với số khác, là lỗi chứ không phải "đã trả rồi"', () => {
    give(100);
    wallet.grant(1, 'e', { coins: 30, xp: 5 });
    expect(() => wallet.spend(1, 'e', 30)).toThrow('other amounts');
    expect(() => wallet.grant(1, 'e', { coins: 31, xp: 5 })).toThrow('other amounts');
    expect(() => wallet.grant(1, 'e', { coins: 30 })).toThrow('other amounts');
    wallet.spend(1, 'entry:e1', 60);
    expect(() => wallet.grant(1, 'entry:e1', { coins: 60 })).toThrow('other amounts');
    expect(wallet.grant(1, 'nothing', {})).toBe(true);
    expect(wallet.spend(1, 'nothing', 0)).toBe(false);
    expect(wallet.balance(1)).toEqual({ coins: 70, xp: 5 });
  });
  it('sổ chỉ ghi thêm và luôn khớp số dư qua một chuỗi thao tác xen kẽ', async () => {
    give(50);
    let expected = 50;
    for (let n = 0; n < 40; n++) {
      server.now += 10_000;
      if (n % 3 === 0) { if (wallet.grant(1, `quest:${n % 9}`, { coins: 35, xp: 5 })) expected += 35; }
      const id = ['v1', 'g1', 'ao', 'quan', 'old'][n % 5], answers = await Promise.all([buy(id, uuid(n)), buy(id, uuid(n)), buy(id, uuid(100 + n))]);
      const paid = new Set(answers.filter(a => a.status === 200).map(a => a.body.purchase.ticket));
      expect(paid.size).toBeLessThanOrEqual(1);
      if (paid.size) expected -= answers.find(a => a.status === 200)!.body.purchase.price;
      const { coins, owned } = await state(), sum = rows(server.store).reduce((total, row) => total + row.coins, 0);
      expect([coins, sum]).toEqual([expected, expected]);
      expect(coins).toBeGreaterThanOrEqual(0);
      expect(rows(server.store).filter(row => row.source.startsWith('purchase:'))).toHaveLength(owned.length);
      if (n === 20) wallet.grant(1, 'mail:gift', { coins: 700 }), expected += 700;
    }
    expect(() => server.store.sql('UPDATE ledger SET coins = 9').run()).toThrow('append-only');
    expect(() => server.store.sql('DELETE FROM ledger').run()).toThrow('append-only');
  });
  it('cấp độ tăng theo XP bằng một công thức', () => {
    expect([0, 99, 100, 299, 300, 599, 600, 4500].map(levelOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 10]);
  });
});

describe('F04-05 thưởng trận', () => {
  it('F04-05 cộng 50 XP và 20 xu một lần, kể cả sau khi khởi động lại; trận hủy không có dòng thưởng', () => onFile(open => {
    const m = singles({ match: 'M' }), people = [USERS.a, USERS.b];
    let s = open();
    s.store.seen(USERS.a); s.wallet.grant(1, 'test:start', { coins: 10, xp: 100 });
    s.store.finish(m, people);
    s = open();
    s.store.finish(m, people); s.store.catchUp([{ result: m, players: people }]);
    expect(s.wallet.balance(1)).toEqual({ coins: 30, xp: 150 });
    expect(s.wallet.balance(2)).toEqual({ coins: 20, xp: 50 });
    s.store.finish(singles({ match: 'H', end: 'service', won: null, winner: null }), people);
    expect(s.wallet.balance(1)).toEqual({ coins: 30, xp: 150 });
    expect(rows(s.store)).toEqual([{ source: 'test:start', coins: 10, xp: 100 }, { source: 'match:M', coins: 20, xp: 50 }]);
  }));
  it('mỗi người trong trận đôi đều nhận, bot thì không', () => {
    server.store.finish(doubles(), [USERS.a, USERS.b, USERS.c]);
    expect([1, 2, 3].map(id => wallet.balance(id))).toEqual(Array(3).fill({ coins: 20, xp: 50 }));
    expect(server.store.sql('SELECT count(*) AS n FROM ledger').get()).toEqual({ n: 3 });
  });
  it('trận quá ngắn không có thưởng; phòng riêng có giới hạn riêng mỗi ngày UTC', () => {
    const { minPoints, chosenPerDay } = walletConfig, people = [USERS.a, USERS.b], [one, two] = singles().players;
    const play = (match: string, kind: 'private' | 'quick', points: number, endedAt = START) => server.store.finish(singles({ match, kind, end: 'left', gone: 2,
      players: [{ ...one, score: points }, { ...two, score: 0 }], endedAt: new Date(endedAt).toISOString() }), people);
    play('short', 'quick', minPoints - 1);
    expect(wallet.balance(1).coins).toBe(0);
    for (let n = 0; n < chosenPerDay + 3; n++) play('p' + n, 'private', minPoints);
    expect(wallet.balance(1)).toEqual({ coins: 20 * chosenPerDay, xp: 50 * chosenPerDay });
    play('q', 'quick', minPoints);
    expect(wallet.balance(1).coins).toBe(20 * (chosenPerDay + 1));
    play('late', 'private', minPoints, Date.UTC(2026, 11, 24, 23, 59, 59, 999));
    expect(wallet.balance(1).coins).toBe(20 * (chosenPerDay + 1));
    play('next', 'private', minPoints, Date.UTC(2026, 11, 25));
    expect(wallet.balance(1).coins).toBe(20 * (chosenPerDay + 2));
  });
});

describe('F04-05 chống cày thưởng', () => {
  const people = [USERS.a, USERS.b, USERS.c], paid = { coins: 20, xp: 50 }, none = { coins: 0, xp: 0 };
  const got = () => people.map(p => wallet.balance(p.id));
  /** A doubles match of these accounts, 0 for a bot, by seat. */
  const four = (ids: number[], near: number, far: number, change: Partial<MatchResult> = {}) => {
    const m = doubles(change);
    server.store.finish({ ...m, players: m.players.map(({ bot: _, ...p }, n) => ({ ...p, id: ids[n], score: n < 2 ? near : far, ...(!ids[n] && { bot: true as const }) })) }, people.filter(p => ids.includes(p.id)));
  };
  beforeEach(() => people.forEach(p => server.store.seen(p)));

  it('ai bỏ trận hoặc không quay lại thì không có thưởng, mọi người còn lại vẫn có', () => {
    server.store.finish(singles({ match: 'l', end: 'left', gone: 2 }), people.slice(0, 2));
    expect(got()).toEqual([paid, none, none]);
    server.store.finish(singles({ match: 't', end: 'timeout', won: 'far', winner: 2, gone: 1 }), people.slice(0, 2));
    expect(got()).toEqual([paid, paid, none]);
    four([1, 2, 3, 0], 11, 8, { match: 'd', end: 'left', gone: 1, won: 'far' });
    expect(got()).toEqual([paid, { coins: 40, xp: 100 }, paid]);
  });
  it('mọi loại trận cộng lại có giới hạn mỗi tài khoản và ngày UTC', () => {
    const { perDay, chosenPerDay } = walletConfig;
    const play = (match: string, kind: MatchResult['kind'], endedAt = START) => server.store.finish(singles({ match, kind, endedAt: new Date(endedAt).toISOString() }), people.slice(0, 2));
    for (let n = 0; n < chosenPerDay + 2; n++) play('p' + n, 'private');
    for (let n = 0; n < perDay; n++) play('q' + n, n % 2 ? 'quick' : 'ranked');
    expect(got()).toEqual([{ coins: 20 * perDay, xp: 50 * perDay }, { coins: 20 * perDay, xp: 50 * perDay }, none]);
    play('last', 'tournament', Date.UTC(2026, 11, 24, 23, 59, 59, 999));
    expect(wallet.balance(1).coins).toBe(20 * perDay);
    play('next', 'quick', Date.UTC(2026, 11, 25));
    expect(wallet.balance(1).coins).toBe(20 * (perDay + 1));
    server.store.finish(singles({ match: 'other', winner: 3, players: singles().players.map((p, n) => ({ ...p, id: n ? 1 : 3 })) }), [USERS.c, USERS.a]);
    expect([wallet.balance(1).coins, wallet.balance(3).coins]).toEqual([20 * (perDay + 1), 20]);
  });
  it('chỉ có thưởng khi mỗi bên có ít nhất một người thật', () => {
    four([1, 0, 0, 0], 11, 8, { match: 'solo' });
    four([1, 2, 0, 0], 11, 8, { match: 'pair' });
    expect(got()).toEqual([none, none, none]);
    four([1, 0, 0, 3], 11, 8, { match: 'both' });
    expect(got()).toEqual([paid, none, paid]);
  });
  it('trận đôi tính điểm tối thiểu theo bên, không cộng hai lần', () => {
    expect(walletConfig.minPoints).toBe(5);
    four([1, 2, 3, 0], 3, 1, { match: 'short' });
    expect(got()).toEqual([none, none, none]);
    four([1, 2, 3, 0], 3, 2, { match: 'enough' });
    expect(got()).toEqual([paid, paid, paid]);
  });
});

describe('F04 bộ đồ', () => {
  const guest = { ...catalog.defaults, racket: 'v1-free', shirt: 'a1', shoes: 'g1', pants: 'q1' };
  it('F04-03 nhập đồ khách từng ô theo danh mục, không cấp gì; lặp lại không đổi gì', async () => {
    expect(await state()).toMatchObject({ chosen: false, outfit: catalog.defaults, catalog: 7 });
    const wanted = { ...catalog.defaults, racket: 'v1-free', pants: 'q1' };
    const first = await server.call('a', 'POST', '/wallet/adopt', { outfit: guest });
    expect(first.body).toEqual({ catalog: 7, coins: 0, xp: 0, owned: [], outfit: wanted, chosen: true, presets: [] });
    const both = await Promise.all([server.call('a', 'POST', '/wallet/adopt', { outfit: guest }), server.call('a', 'POST', '/wallet/adopt', { outfit: catalog.defaults })]);
    for (const { body } of both) expect(body).toEqual(first.body);
    expect(rows(server.store)).toEqual([]);
    expect(wallet.outfit(1)).toEqual(wanted);
  });
  it('F04-03 món tài khoản đã sở hữu được giữ, kể cả món đã ngừng bán', async () => {
    give(300); await buy('g1', M1);
    server.store.sql('INSERT INTO purchases (ticket, account, item, price, at) VALUES (?, 1, ?, 0, 0)').run(uuid(5), 'a1');
    expect((await server.call('a', 'POST', '/wallet/adopt', { outfit: guest })).body.outfit).toEqual({ ...guest });
  });
  it('dữ liệu khách hỏng thành bộ mặc định, không phải lỗi máy chủ', async () => {
    expect((await server.call('a', 'POST', '/wallet/adopt', { outfit: { racket: 5, shirt: ['a1'], shoes: { id: 'g1' }, constructor: 'x' } })).body.outfit).toEqual(catalog.defaults);
    expect((await server.call('b', 'POST', '/wallet/adopt', {})).status).toBe(400);
    expect((await state('b')).chosen).toBe(false);
  });
  it('F04-04 lưu bộ đang mặc và bộ mặc sẵn; chỉ nhận món được mặc; người khác không thấy', async () => {
    const save = (outfit: unknown) => server.call('a', 'PUT', '/wallet/outfit', { outfit });
    const y = { ...catalog.defaults, racket: 'v1-free', pants: 'q1' };
    expect((await save({ ...y, shoes: 'g1' })).body).toEqual({ error: 'not-owned' });
    expect((await save({ ...y, shoes: 'racket-0' })).body).toEqual({ error: 'not-owned' });
    expect((await save({ ...y, shirt: 'a1' })).body).toEqual({ error: 'not-owned' });
    for (const bad of [null, 'x', [], { racket: 'v1-free' }, { ...y, shirt: 5 }]) expect(await save(bad)).toEqual({ status: 400, body: { error: 'bad-request' } });
    expect((await state()).chosen).toBe(false);
    expect((await save({ ...y, extra: 'x' })).body.outfit).toEqual(y);
    const preset = (label: unknown, outfit: unknown = y) => server.call('a', 'POST', '/wallet/presets', { label, outfit });
    expect((await preset('  Bộ Y ')).body.presets).toEqual([{ id: 'preset-1', label: 'Bộ Y', outfit: y }]);
    expect((await preset('BỘ y')).body).toEqual({ error: 'preset-name' });
    for (const bad of ['', '   ', 'x'.repeat(41), 5]) expect((await preset(bad)).body).toEqual({ error: 'preset-name' });
    expect((await preset('G', { ...y, shoes: 'g1' })).body).toEqual({ error: 'not-owned' });
    for (let n = 2; n <= 8; n++) expect((await preset('Bộ ' + n)).status).toBe(200);
    expect((await preset('Bộ 9')).body).toEqual({ error: 'presets-full' });
    expect((await state()).presets).toHaveLength(8);
    expect(await state('b')).toMatchObject({ outfit: catalog.defaults, chosen: false, presets: [] });
    expect((await server.call(null, 'GET', '/wallet')).status).toBe(401);
  });
  it('lưu bộ mặc sẵn trước khi chọn đồ không chặn việc nhập đồ khách', async () => {
    await server.call('a', 'POST', '/wallet/presets', { label: 'Mặc định', outfit: catalog.defaults });
    expect((await state()).chosen).toBe(false);
    const { body } = await server.call('a', 'POST', '/wallet/adopt', { outfit: guest });
    expect([body.outfit.racket, body.presets.length]).toEqual(['v1-free', 1]);
  });
  it('trang mở từ trước khi có phụ kiện lưu bốn ô: phụ kiện đang mặc còn nguyên, cả trong bộ mặc sẵn', async () => {
    const { racket, shoes, pants, shirt } = catalog.defaults, old = { racket, shoes, shirt, pants: 'q1' };
    server.store.seen(USERS.a); wallet.giveItem(1, 'test:gift', 'band');
    await server.call('a', 'PUT', '/wallet/outfit', { outfit: { ...catalog.defaults, wristband: 'band' } });
    expect((await server.call('a', 'PUT', '/wallet/outfit', { outfit: old })).body.outfit).toEqual({ ...catalog.defaults, pants: 'q1', wristband: 'band' });
    expect((await server.call('a', 'POST', '/wallet/presets', { label: 'Cũ', outfit: { racket, shoes, pants, shirt } })).body.presets[0].outfit).toEqual({ ...catalog.defaults, wristband: 'band' });
    expect(await server.call('a', 'PUT', '/wallet/outfit', { outfit: { ...old, wristband: 5 } })).toEqual({ status: 400, body: { error: 'bad-request' } });
    expect((await server.call('b', 'PUT', '/wallet/outfit', { outfit: { ...old, wristband: 'band' } })).body).toEqual({ error: 'not-owned' });
  });
  it('tặng món: một lần, không trừ xu; món đã có hoặc miễn phí thì không thêm gì; món ngừng bán vẫn tặng được', async () => {
    server.store.seen(USERS.a); server.store.seen(USERS.b);
    expect(wallet.giveItem(1, 'mail:1', 'old')).toBe(true);
    expect(wallet.giveItem(1, 'mail:1', 'old')).toBe(false);
    expect(wallet.giveItem(1, 'mail:2', 'old')).toBe(false);
    expect(wallet.giveItem(1, 'mail:3', 'shirt-0')).toBe(false);
    expect(wallet.giveItem(2, 'mail:1', 'old')).toBe(true);
    expect(await state()).toMatchObject({ coins: 0, owned: ['old'] });
    expect((await buy('old', M1)).body).toEqual({ error: 'owned' });
    expect(() => wallet.giveItem(1, 'mail:4', 'nothing')).toThrow('nothing');
  });
  it('một giải thưởng nhiều món: các món khác nhau cùng một nguồn đều vào kho, gửi lại không thêm', async () => {
    server.store.seen(USERS.a);
    const prize = () => ['old', 'band'].map(id => wallet.giveItem(1, 'season:S1', id));
    expect([prize(), prize()]).toEqual([[true, true], [false, false]]);
    expect((await state()).owned).toEqual(['old', 'band']);
    expect([wallet.hadItem(1, 'season:S1', 'old'), wallet.hadItem(1, 'mail:1', 'old'), wallet.hadItem(1, 'mail:1', 'shirt-0'), wallet.hadItem(1, 'mail:1', 'v1')]).toEqual([false, true, true, false]);
  });
  it('món bị ngừng trong danh mục mới về mặc định khi đọc, bộ mặc sẵn cũng vậy', () => onFile(open => {
    let s = open();
    s.store.seen(USERS.a);
    s.wallet.wear(1, { ...catalog.defaults, pants: 'q1' }); s.wallet.savePreset(1, 'Q', { ...catalog.defaults, pants: 'q1' });
    s = open({ ...catalog, version: 8, items: catalog.items.map(i => i.id === 'q1' ? { ...i, retired: true } : i) });
    expect(s.wallet.outfit(1)).toEqual(catalog.defaults);
    expect(s.wallet.state(1).presets[0].outfit).toEqual(catalog.defaults);
  }));
});

it('danh mục thật: đổi món, giá hoặc món ngừng bán thì phải tăng version và sửa dòng này', () => {
  const { version, items } = wardrobeCatalog;
  expect([version, items.map(i => [i.id, i.owned ? 'free' : i.price, ...(i.retired ? ['retired'] : [])].join(' '))]).toEqual([2, [
    'racket-a free', 'racket-b free', 'shoes-a free', 'shoes-b free', 'pants-a free', 'pants-b free', 'shirt-a free', 'shirt-b free',
    'shirt-preview 850', 'racket-c 1200', 'shoes-c 900', 'pants-c 600', 'shirt-c 850', 'racket-d 1400',
    'wristband-a free', 'wristband-b 300', 'wristband-c 350', 'headband-a free', 'headband-b 400', 'headband-c 450', 'socks-a free', 'socks-b 300', 'socks-c 350',
    'trail-a free', 'trail-b 700', 'trail-c 900', 'smash-a free', 'smash-b 800', 'smash-c 1000', 'celebration-a free', 'celebration-b 700', 'celebration-c 900']]);
  expect(new Set(items.map(i => i.id)).size).toBe(items.length);
  expect(items.every(i => i.owned !== Boolean(i.price))).toBe(true);
  expect(Object.values(defaultOutfit()).every(id => items.some(i => i.id === id && i.owned && !i.retired))).toBe(true);
});

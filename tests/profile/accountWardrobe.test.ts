import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Wallet } from '../../server/game/Wallet';
import { gameApi, gameDown, gameErrorCode } from '../../src/online/gameApi';
import { JbamClient } from '../../src/social/JbamClient';
import { createSocial } from '../../src/social';
import type { JbamUser } from '../../src/social/JbamSession';
import type { LocalProgress } from '../../src/social/ProgressSync';
import { isDefaultOutfit } from '../../src/social/mergeProgress';
import { SessionVault, TOKEN_KEY } from '../../src/social/SessionVault';
import { AccountWardrobe } from '../../src/wardrobe/AccountWardrobe';
import { defaultOutfit, repairOutfit, type Outfit } from '../../src/wardrobe/WardrobeCatalog';
import { balanceFor } from '../../src/wardrobe/WardrobeStore';
import { GameServer, USERS } from '../online/gameServer';
import { deferred, jwt, MemoryStorage } from '../social/fakes';

const X = defaultOutfit(), Y: Outfit = { ...X, racket: 'racket-b', shoes: 'shoes-b', pants: 'pants-b', shirt: 'shirt-c' };
let server: GameServer, wallet: Wallet;
beforeEach(async () => {
  server = new GameServer(); wallet = new Wallet(server.store, server.api, { now: () => server.now });
  await server.start({ authenticate: async token => { const user = Object.values(USERS).find(u => token === jwt(u.id)); return user ? { user } : { error: 'auth' }; } });
  server.store.seen(USERS.a); wallet.grant(1, 'test:start', { coins: 1000 });
});
afterEach(() => server.close());

/** One browser signed in to the real match server. `net` may hold, lose or refuse calls. */
function device(user = 1, storage = new MemoryStorage()) {
  storage.setItem(TOKEN_KEY, jwt(user));
  const sent: { method: string; path: string; body: any }[] = [], d = {
    storage, sent, user: user as number | null, earlier: null as Outfit | null, net: (go: () => Promise<Response>): Promise<Response> => go(), changed: vi.fn(),
    wardrobe: null as unknown as AccountWardrobe,
  };
  const fetch = ((path: string, init: RequestInit) => {
    sent.push({ method: init.method!, path, body: init.body && JSON.parse(String(init.body)) });
    return d.net(() => globalThis.fetch(`http://127.0.0.1:${server.server.port}${path}`, init));
  }) as typeof globalThis.fetch;
  const client = new JbamClient({ vault: new SessionVault(() => storage), base: '/badminton', fetch });
  client.shown = () => d.user;
  d.wardrobe = new AccountWardrobe({ api: gameApi(client), user: () => d.user, earlier: () => d.earlier,
    before: () => X, storage: () => storage, changed: d.changed });
  return d;
}
const offline = () => Promise.reject(new TypeError('offline'));

describe('kho đồ của thành viên', () => {
  it('F04-04 thử đồ không gửi gì; lưu Y rồi máy kia đồng bộ thấy Y; mở lại vẫn là Y', async () => {
    const pc = device(), phone = device();
    await pc.wardrobe.refresh(); await phone.wardrobe.refresh();
    expect([pc, phone].map(d => d.wardrobe.open('jbam-1').equipped)).toEqual([X, X]);
    await pc.wardrobe.buy('jbam-1', 'shirt-c');
    expect((await pc.wardrobe.apply('jbam-1', Y)).equipped).toEqual(Y);
    expect((await pc.wardrobe.savePreset('jbam-1', 'Bộ Y')).presets.map(p => p.label)).toEqual(['Bộ A · Mặc định', 'Bộ Y']);
    expect(phone.wardrobe.open('jbam-1').equipped).toEqual(X);
    phone.changed.mockClear();
    await phone.wardrobe.refresh();
    expect(phone.changed).toHaveBeenCalledTimes(1);
    expect(phone.wardrobe.open('jbam-1')).toMatchObject({ equipped: Y, purchased: ['shirt-c'], coins: 150, presets: [{ id: 'starter-a' }, { label: 'Bộ Y', outfit: Y }] });
    await phone.wardrobe.refresh();
    expect(phone.changed).toHaveBeenCalledTimes(1);
    expect((await phone.wardrobe.restore('jbam-1', 'starter-a')).equipped).toEqual(X);
    expect((await phone.wardrobe.restore('jbam-1', 'preset-1')).equipped).toEqual(Y);
    expect(device(1, phone.storage).wardrobe.open('jbam-1').equipped).toEqual(Y);
  });
  it('F04-01 mất phản hồi: bấm mua lại gửi cùng phiếu, trừ một lần', async () => {
    const d = device();
    await d.wardrobe.refresh();
    d.net = async go => { await go(); return offline(); };
    expect(gameDown(await d.wardrobe.buy('jbam-1', 'shirt-c').catch((e: unknown) => e))).toBe(true);
    // Not known here yet, so nothing is shown as bought or paid.
    expect(d.wardrobe.open('jbam-1')).toMatchObject({ coins: 1000, purchased: [] });
    d.net = go => go();
    expect(await d.wardrobe.buy('jbam-1', 'shirt-c')).toMatchObject({ coins: 150, purchased: ['shirt-c'] });
    const tickets = () => d.sent.filter(c => c.path.endsWith('/purchases')).map(c => c.body.ticket);
    expect([tickets().length, new Set(tickets()).size]).toEqual([2, 1]);
    // An answered ticket is over: the next confirmation has its own.
    expect(gameErrorCode(await d.wardrobe.buy('jbam-1', 'shirt-c').catch((e: unknown) => e))).toBe('owned');
    expect([tickets().length, new Set(tickets()).size]).toEqual([3, 2]);
  });
  it('không tới được máy chủ: vẫn thấy bộ đồ gần nhất, không mua hay đổi gì trên máy', async () => {
    const first = device();
    await first.wardrobe.refresh(); await first.wardrobe.apply('jbam-1', { ...X, racket: 'racket-b' });
    const d = device(1, first.storage);
    d.net = offline;
    await d.wardrobe.refresh();
    expect(d.wardrobe.open('jbam-1')).toMatchObject({ warning: 'offline', coins: 1000, equipped: { racket: 'racket-b' } });
    await expect(d.wardrobe.buy('jbam-1', 'shirt-c')).rejects.toThrow();
    await expect(d.wardrobe.apply('jbam-1', X)).rejects.toThrow();
    expect(d.wardrobe.open('jbam-1')).toMatchObject({ coins: 1000, purchased: [], equipped: { racket: 'racket-b' } });
    d.net = go => go();
    await d.wardrobe.refresh();
    expect(d.wardrobe.open('jbam-1').warning).toBeUndefined();
  });
  it('chưa từng nghe máy chủ: mặc bộ cũ của máy, chưa biết số dư', () => {
    const d = device();
    expect(d.wardrobe.open('jbam-1')).toMatchObject({ equipped: X, purchased: [], coins: null });
    expect(balanceFor(d.wardrobe.open('jbam-1'))).toBeNull();
    d.storage.setItem('badminton.wallet.jbam-1', '{"coins":"9"');
    expect(d.wardrobe.open('jbam-1').coins).toBeNull();
    d.storage.setItem('badminton.wallet.jbam-1', '{"coins":"9","owned":[]}');
    expect(d.wardrobe.open('jbam-1').coins).toBeNull();
  });
  it('F04-03 lần đầu nhập bộ đồ cũ từng ô; máy thứ hai có bộ khác không đổi được gì', async () => {
    const pc = device(), phone = device();
    pc.earlier = { ...Y, racket: 'racket-d' }; phone.earlier = { ...X, shoes: 'shoes-b' };
    await pc.wardrobe.refresh(); await phone.wardrobe.refresh();
    const kept = { ...X, shoes: 'shoes-b', pants: 'pants-b' };
    expect(pc.wardrobe.open('jbam-1')).toMatchObject({ equipped: kept, repaired: ['racket', 'shirt'], purchased: [], coins: 1000 });
    expect(phone.wardrobe.open('jbam-1')).toMatchObject({ equipped: kept, repaired: [] });
    expect(phone.sent.map(c => c.method)).toEqual(['GET']);
    expect((await pc.wardrobe.apply('jbam-1', X)).repaired).toEqual([]);
  });
  it('bộ đồ lưu từ trước khi có phụ kiện: phụ kiện là mặc định, không bị kể là món đã mất', async () => {
    const { racket, shoes, pants, shirt } = Y, old = { racket, shoes, pants, shirt } as Outfit, d = device();
    d.earlier = { ...old, shirt: 'shirt-b' };
    await d.wardrobe.refresh();
    expect(d.wardrobe.open('jbam-1')).toMatchObject({ equipped: { ...Y, shirt: 'shirt-b' }, repaired: [] });
    expect(repairOutfit(old, ['shirt-c'])).toEqual({ outfit: Y, repaired: [] });
    expect(repairOutfit({ ...old, headband: 'gone' }, ['shirt-c'])).toEqual({ outfit: Y, repaired: ['headband'] });
    expect(isDefaultOutfit({ racket: 'racket-a', shoes: 'shoes-a', pants: 'pants-a', shirt: 'shirt-a' } as Outfit)).toBe(true);
  });
  it('F04-03 ghi chú ô về mặc định còn sau khi tải lại, tới khi thành viên đã xem; mỗi tài khoản một ghi chú', async () => {
    const d = device();
    d.earlier = { ...X, shirt: 'shirt-c' };
    await d.wardrobe.refresh();
    const again = device(1, d.storage);
    await again.wardrobe.refresh();
    expect(again.wardrobe.open('jbam-1').repaired).toEqual(['shirt']);
    expect(again.wardrobe.open('jbam-2').repaired).toEqual([]);
    again.wardrobe.told('jbam-1');
    expect(again.wardrobe.open('jbam-1').repaired).toEqual([]);
    expect(device(1, d.storage).wardrobe.open('jbam-1').repaired).toEqual([]);
    d.storage.setItem('badminton.wallet-note.jbam-1', '["shirt","hat",5]');
    expect(device(1, d.storage).wardrobe.open('jbam-1').repaired).toEqual(['shirt']);
    d.storage.setItem('badminton.wallet-note.jbam-1', '{');
    expect(device(1, d.storage).wardrobe.open('jbam-1').repaired).toEqual([]);
  });
  it('hai lần mua chồng nhau, câu trả lời đầu đến sau cùng: vẫn thấy đủ hai món và đúng số dư', async () => {
    wallet.grant(1, 'test:more', { coins: 1000 });
    const d = device(), late = deferred<void>();
    await d.wardrobe.refresh();
    d.net = async go => { const response = await go(); await late.promise; return response; };
    const one = d.wardrobe.buy('jbam-1', 'shirt-c');
    await vi.waitFor(() => expect(wallet.balance(1).coins).toBe(1150));
    d.net = go => go();
    await d.wardrobe.buy('jbam-1', 'pants-c');
    late.resolve(); await one;
    await vi.waitFor(() => expect(d.wardrobe.open('jbam-1')).toMatchObject({ coins: 550, purchased: ['shirt-c', 'pants-c'] }));
  });
  it('mất kết nối của một tài khoản, kể cả báo muộn, không hiện ở tài khoản khác', async () => {
    const d = device(), late = deferred<Response>();
    d.net = () => late.promise;
    const old = d.wardrobe.refresh();
    d.storage.setItem(TOKEN_KEY, jwt(2)); d.user = 2; d.net = go => go();
    await d.wardrobe.refresh();
    late.reject(new TypeError('offline')); await old;
    expect(d.wardrobe.open('jbam-2').warning).toBeUndefined();
    d.net = offline; await d.wardrobe.refresh();
    expect(d.wardrobe.open('jbam-2').warning).toBe('offline');
    d.storage.setItem(TOKEN_KEY, jwt(1)); d.user = 1;
    expect(d.wardrobe.open('jbam-1').warning).toBeUndefined();
  });
  it('câu trả lời không đúng dạng bị bỏ qua: giữ điều đã biết, phiếu mua được gửi lại', async () => {
    const d = device(), json = (body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }));
    await d.wardrobe.refresh();
    const good = { catalog: 1, coins: 5, xp: 0, owned: [], outfit: X, chosen: true, presets: [] };
    for (const bad of [null, [], {}, { ...good, coins: '9' }, { ...good, owned: 5 }, { ...good, presets: [null] }, { ...good, outfit: null }]) {
      d.net = json(bad); await d.wardrobe.refresh();
      expect(d.wardrobe.open('jbam-1')).toMatchObject({ coins: 1000, equipped: X });
      d.net = json(bad && { wallet: bad });
      await expect(d.wardrobe.buy('jbam-1', 'shirt-c')).rejects.toThrow();
      expect(d.wardrobe.open('jbam-1').coins).toBe(1000);
    }
    d.net = go => go();
    expect(await d.wardrobe.buy('jbam-1', 'shirt-c')).toMatchObject({ coins: 150, purchased: ['shirt-c'] });
    expect(new Set(d.sent.filter(c => c.path.endsWith('/purchases')).map(c => c.body.ticket)).size).toBe(1);
  });
  it('F04-03 bộ đồ cũ đến sau câu trả lời của máy chủ vẫn được nhập', async () => {
    const d = device();
    await d.wardrobe.adopt();
    expect(d.sent).toHaveLength(0);
    await d.wardrobe.refresh();
    d.earlier = { ...X, racket: 'racket-b' };
    await d.wardrobe.adopt();
    expect(d.wardrobe.open('jbam-1').equipped.racket).toBe('racket-b');
    const calls = d.sent.length;
    await d.wardrobe.adopt();
    expect(d.sent).toHaveLength(calls);
  });
  it('câu trả lời cũ đến sau một lần lưu không ghi đè lần lưu', async () => {
    const d = device(), late = deferred<void>();
    await d.wardrobe.refresh();
    d.net = async go => { const response = await go(); await late.promise; return response; };
    const slow = d.wardrobe.refresh();
    await new Promise(done => setTimeout(done, 30));
    d.net = go => go();
    await d.wardrobe.apply('jbam-1', { ...X, racket: 'racket-b' });
    const shown: string[] = [];
    d.changed.mockImplementation(() => { shown.push(d.wardrobe.open('jbam-1').equipped.racket); });
    late.resolve(); await slow;
    expect(shown).not.toContain('racket-a');
    expect(d.wardrobe.open('jbam-1').equipped.racket).toBe('racket-b');
  });
  it('F04-01 máy kia đã mua hoặc tiêu hết xu: bị từ chối rồi thấy ngay số dư và kho đúng, cả khi một lượt hỏi cũ còn dở', async () => {
    const pc = device(), phone = device(), late = deferred<void>();
    await pc.wardrobe.refresh(); await phone.wardrobe.refresh();
    await pc.wardrobe.buy('jbam-1', 'shirt-c');
    expect(gameErrorCode(await phone.wardrobe.buy('jbam-1', 'shirt-c').catch((e: unknown) => e))).toBe('owned');
    await phone.wardrobe.refresh();
    expect(phone.wardrobe.open('jbam-1')).toMatchObject({ coins: 150, purchased: ['shirt-c'] });
    wallet.spend(1, 'test:gone', 100);
    phone.net = async go => { const response = await go(); await late.promise; return response; };
    const slow = phone.wardrobe.refresh();
    await new Promise(done => setTimeout(done, 30));
    phone.net = go => go();
    wallet.spend(1, 'test:gone-too', 50);
    expect(gameErrorCode(await phone.wardrobe.buy('jbam-1', 'pants-c').catch((e: unknown) => e))).toBe('not-enough-coins');
    late.resolve(); await slow;
    expect(phone.wardrobe.open('jbam-1').coins).toBe(0);
  });
  it('thẻ khác vừa đăng nhập B, trang này còn hiện A: bấm mua không trừ của ai', async () => {
    const d = device();
    server.store.seen(USERS.b); wallet.grant(2, 'test:start', { coins: 1000 });
    await d.wardrobe.refresh();
    const calls = d.sent.length;
    // Before the `storage` event the page still believes in A.
    d.storage.setItem(TOKEN_KEY, jwt(2));
    await expect(d.wardrobe.buy('jbam-1', 'shirt-c')).rejects.toMatchObject({ kind: 'stale' });
    await expect(d.wardrobe.apply('jbam-1', { ...X, racket: 'racket-b' })).rejects.toThrow();
    expect([wallet.balance(1).coins, wallet.balance(2).coins, wallet.state(2).chosen, d.sent.length]).toEqual([1000, 1000, false, calls]);
    d.user = 2;
    expect(await d.wardrobe.buy('jbam-2', 'shirt-c')).toMatchObject({ coins: 150 });
  });
  it('lần mua cũ mất kết nối muộn sau khi lần mới đã xong: hỏi lại máy chủ, không báo mất kết nối', async () => {
    const d = device(), late = deferred<Response>();
    await d.wardrobe.refresh();
    d.net = () => late.promise;
    const old = d.wardrobe.buy('jbam-1', 'shirt-c').catch((e: unknown) => e);
    d.net = go => go();
    await d.wardrobe.buy('jbam-1', 'pants-c');
    const calls = d.sent.length;
    late.reject(new TypeError('offline'));
    expect(gameDown(await old)).toBe(true);
    expect(d.wardrobe.open('jbam-1').warning).toBeUndefined();
    await vi.waitFor(() => expect(d.sent.length).toBe(calls + 1));
    expect(d.wardrobe.open('jbam-1')).toMatchObject({ coins: 400, purchased: ['pants-c'] });
  });
  it('mỗi tài khoản một kho; không ghi thay tài khoản khác hay khi đã đăng xuất', async () => {
    const d = device();
    await d.wardrobe.refresh();
    expect(d.wardrobe.open('jbam-2').coins).toBeNull();
    const calls = d.sent.length;
    await expect(d.wardrobe.buy('jbam-2', 'shirt-c')).rejects.toThrow();
    d.user = null;
    await expect(d.wardrobe.buy('jbam-1', 'shirt-c')).rejects.toThrow();
    await d.wardrobe.refresh();
    expect(d.sent).toHaveLength(calls);
  });
});

it('trang nối máy chủ trận với người đang hiện: thẻ khác đổi tài khoản thì không gửi gì', async () => {
  const storage = new MemoryStorage(), page = Object.assign(new EventTarget(), { location: { protocol: 'http:', hostname: 'localhost' } }), sent: string[] = [];
  vi.stubGlobal('localStorage', storage); vi.stubGlobal('window', page);
  vi.stubGlobal('fetch', async (path: string) => { sent.push(path); return Response.json({ success: true, message: '', data: null }); });
  const social = createSocial({} as LocalProgress);
  try {
    vi.spyOn(social.session, 'user', 'get').mockReturnValue({ id: 1, name: 'A' } as JbamUser);
    storage.setItem(TOKEN_KEY, jwt(1)); await social.matches.get('/api/wallet').catch(() => {});
    expect(sent).toEqual(['/badminton/api/wallet']);
    storage.setItem(TOKEN_KEY, jwt(2));
    await expect(social.matches.post('/api/wallet/purchases', {})).rejects.toMatchObject({ kind: 'stale' });
    expect(sent.length).toBe(1);
  } finally { social.dispose(); vi.unstubAllGlobals(); vi.restoreAllMocks(); }
});

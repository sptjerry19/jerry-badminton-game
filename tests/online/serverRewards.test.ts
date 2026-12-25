import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Events } from '../../server/game/Events';
import { Mail, mailConfig, type Letter } from '../../server/game/Mail';
import { questConfig, Quests } from '../../server/game/Quests';
import { Wallet, walletConfig } from '../../server/game/Wallet';
import type { MatchResult } from '../../src/net/MatchResult';
import type { EventList, MailPage, QuestList } from '../../src/rewards/RewardApi';
import { wardrobeCatalog, wardrobeSlots, type WardrobeCatalog, type WardrobeSlot } from '../../src/wardrobe/WardrobeCatalog';
import { GameServer, singles, USERS } from './gameServer';

const DAY = 86_400_000, uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** Saturday, one minute before midnight UTC. */
const SATURDAY = Date.UTC(2026, 11, 26, 23, 59), SUNDAY = Date.UTC(2026, 11, 27), MONDAY = Date.UTC(2026, 11, 28);
const people = [USERS.a, USERS.b];
let server: GameServer, wallet: Wallet, mail: Mail, events: Events, played = 0;
beforeEach(async () => {
  // `b` is an operator.
  server = new GameServer([2]);
  const now = () => server.now;
  wallet = new Wallet(server.store, server.api, { now }); new Quests(server.store, server.api, wallet);
  mail = new Mail(server.store, server.api, wallet, { now }); events = new Events(server.store, server.api, wallet);
  await server.start(); people.forEach(p => server.store.seen(p)); server.now = SATURDAY;
});
afterEach(() => server.close());

/** 1 beats 2 now, unless `change` says otherwise. */
const play = (change: Partial<MatchResult> = {}) => server.store.finish(singles({ match: 'g' + ++played, endedAt: new Date(server.now).toISOString(), ...change }), people);
const quests = async (token = 'a') => (await server.call(token, 'GET', '/quests')).body as QuestList;
const now = (list: QuestList, id: string) => list.quests.find(q => q.id === id && q.ends > list.now)!;
const count = async (...ids: string[]) => { const list = await quests(); return ids.map(id => `${now(list, id).count}/${now(list, id).target}`); };
const claim = (id: string, period: unknown, token = 'a') => server.call(token, 'POST', `/quests/${id}/claims`, { period } as object);
const inbox = async (token = 'a', before?: number) => (await server.call(token, 'GET', '/mail' + (before ? '?before=' + before : ''))).body as MailPage;
const rows = () => server.store.sql<{ source: string; coins: number }>('SELECT source, coins FROM ledger WHERE account = 1 AND kind IS NULL ORDER BY source').all().map(r => `${r.source} ${r.coins}`);
const letter = (more: Partial<Letter> = {}): Letter => ({ title: 'Thưởng mùa S1', text: 'Bạn đứng đầu mùa S1.', until: server.now + 30 * DAY, ...more });

describe('F05-01 cửa hàng có phụ kiện', () => {
  it('F05-01 100 xu mua đủ băng tay 10, băng đầu 20, tất 30, vệt cầu 40: ví còn 0, mỗi món một giao dịch, mặc được cả bốn', async () => {
    const prices: Partial<Record<WardrobeSlot, number>> = { wristband: 10, headband: 20, socks: 30, trail: 40 }, slots = Object.keys(prices) as WardrobeSlot[];
    const catalog: WardrobeCatalog = { ...wardrobeCatalog, version: 90, items: [...wardrobeCatalog.items.filter(i => i.owned), ...slots.map(slot => ({ id: 't-' + slot, slot, name: slot, description: '', swatch: '#fff', owned: false, price: prices[slot] }))] };
    const shop = new GameServer(), own = new Wallet(shop.store, shop.api, { catalog, now: () => shop.now });
    try {
      await shop.start(); shop.store.seen(USERS.a); own.grant(1, 'test:start', { coins: 100 });
      expect((await shop.call('a', 'GET', '/wallet')).body).toMatchObject({ coins: 100, owned: [] });
      for (const [n, slot] of slots.entries()) expect((await shop.call('a', 'POST', '/wallet/purchases', { ticket: uuid(n), item: 't-' + slot, catalog: 90 })).body.purchase.price).toBe(prices[slot]);
      const outfit = { ...catalog.defaults, ...Object.fromEntries(slots.map(slot => [slot, 't-' + slot])) };
      expect((await shop.call('a', 'PUT', '/wallet/outfit', { outfit })).body).toMatchObject({ coins: 0, outfit });
      expect(shop.store.sql("SELECT coins FROM ledger WHERE source LIKE 'purchase:%' ORDER BY id").all().map(r => r.coins)).toEqual([-10, -20, -30, -40]);
    } finally { await shop.close(); }
  });
  it('danh mục có đủ mọi ô, mỗi ô phụ kiện có món để mua', () => {
    for (const slot of wardrobeSlots) expect(wardrobeCatalog.items.some(i => i.slot === slot && i.price)).toBe(true);
  });
});

describe('F05-02 nhiệm vụ theo đồng hồ máy chủ', () => {
  it('F05-02 thắng lúc thứ Bảy 23:59: ngày 1/1, tuần 1/3; Chủ nhật ngày về 0/1; thứ Hai cả hai về 0', async () => {
    play();
    expect(await count('day-win', 'week-win')).toEqual(['1/1', '1/3']);
    const list = await quests();
    expect([list.now, now(list, 'day-win').ends, now(list, 'week-win').ends]).toEqual([SATURDAY, SUNDAY, MONDAY]);
    server.now = SUNDAY - 1; expect(await count('day-win', 'week-win')).toEqual(['1/1', '1/3']);
    server.now = SUNDAY; expect(await count('day-win', 'week-win')).toEqual(['0/1', '1/3']);
    expect(now(await quests(), 'day-win').ends).toBe(MONDAY);
    server.now = MONDAY - 1; expect(await count('day-win', 'week-win')).toEqual(['0/1', '1/3']);
    server.now = MONDAY; expect(await count('day-win', 'week-win')).toEqual(['0/1', '0/3']);
    expect(now(await quests(), 'week-win').ends).toBe(MONDAY + 7 * DAY);
  });
  it('trận tính vào kỳ mà nó kết thúc, kể cả khi được ghi muộn; gửi lại không tính thêm', async () => {
    server.now = SUNDAY + 1000;
    const late = singles({ match: 'late', endedAt: new Date(SUNDAY - 1).toISOString() });
    server.store.finish(late, people); server.store.finish(late, people);
    expect(await count('day-win', 'week-win')).toEqual(['0/1', '1/3']);
    expect((await quests()).quests.find(q => q.id === 'day-win' && q.ends === SUNDAY)).toMatchObject({ state: 'ready', count: 1 });
  });
  it('dùng đúng luật trận hợp lệ của ví: trận hủy, quá ngắn, chỉ có bot, người bỏ trận và quá giới hạn ngày đều không tính', async () => {
    const [one, two] = singles().players;
    play({ end: 'service', won: null, winner: null });
    play({ players: [{ ...one, score: walletConfig.minPoints - 1 }, { ...two, score: 0 }] });
    play({ players: [one, { ...two, id: 0, bot: true }] });
    expect(await count('day-win', 'day-play')).toEqual(['0/1', '0/3']);
    play({ end: 'left', won: 'far', winner: 2, gone: 1 });
    expect(await count('day-win', 'day-play')).toEqual(['0/1', '0/3']);
    expect(now(await quests('b'), 'day-win').count).toBe(1);
    for (let n = 0; n < walletConfig.chosenPerDay; n++) play({ kind: 'private' });
    const plays = () => server.store.sql<{ count: number }>("SELECT count FROM quest_counts WHERE account = 1 AND every = 'week' AND goal = 'play'").get()!.count;
    expect(plays()).toBe(walletConfig.chosenPerDay);
    play({ kind: 'private' });
    expect(plays()).toBe(walletConfig.chosenPerDay);
  });
  it('thua vẫn tính trận đã chơi, không tính trận thắng', async () => {
    play();
    const list = await quests('b');
    expect([now(list, 'day-win').count, now(list, 'day-play').count]).toEqual([0, 1]);
  });
  it('nhận thưởng: cần đủ, một lần; kỳ trước nhận được tới hết kỳ sau, sau đó thì không', async () => {
    const day = '2026-12-26', week = '2026-12-21';
    expect((await claim('day-win', day)).body).toEqual({ error: 'not-finished' });
    play();
    expect((await claim('week-win', week)).body).toEqual({ error: 'not-finished' });
    server.now = MONDAY - 1;
    const ready = (await quests()).quests.find(q => q.id === 'day-win' && q.period === day)!;
    expect(ready).toMatchObject({ state: 'ready', claimUntil: MONDAY });
    server.now = MONDAY;
    expect((await quests()).quests.some(q => q.period === day)).toBe(false);
    expect((await claim('day-win', day)).body).toEqual({ error: 'quest-over' });
    for (const period of [undefined, 5, '', '2027-01-01', '2026-12-29', week]) expect((await claim('day-win', period)).body).toEqual({ error: 'quest-over' });
    expect((await claim('nothing', day)).status).toBe(404);
    play(); expect((await claim('day-win', '2026-12-28')).status).toBe(200);
    expect((await claim('day-win', '2026-12-28')).body).toEqual({ error: 'claimed' });
    expect(rows()).toEqual(['quest:day-win:2026-12-28 10']);
  });
  it('đổi mức thưởng sau khi đã nhận: vẫn là đã nhận, và trận sau vẫn được tính cho mọi tính năng', async () => {
    play(); await claim('day-win', '2026-12-26');
    const quest = questConfig.quests.find(q => q.id === 'day-win')! as { coins: number }, { coins } = quest, before = wallet.balance(1).coins;
    quest.coins = coins + 5;
    try {
      expect((await claim('day-win', '2026-12-26')).body).toEqual({ error: 'claimed' });
      expect(play()).toBe(true);
      expect(server.logged.filter(([event]) => event !== 'api-failed')).toEqual([]);
      expect(wallet.balance(1).coins).toBe(before + walletConfig.match.coins);
      expect(await count('week-win')).toEqual(['2/3']);
    } finally { quest.coins = coins; }
  });
});

describe('F05-03 nhận thưởng đồng thời', () => {
  it('F05-03 hai máy cùng nhận 10, 30 và 100: ví thêm 140 xu, ba nguồn; vào lại vẫn là đã nhận', async () => {
    for (let n = 0; n < 3; n++) play();
    const start = wallet.balance(1).coins;
    expect(mail.send(1, 'season:S1', letter({ coins: 100 }))).toBe(true);
    const [{ id }] = (await inbox()).mails, both = (go: () => Promise<{ status: number; body: any }>) => Promise.all([go(), go()]);
    for (const answers of await Promise.all([both(() => claim('day-win', '2026-12-26')), both(() => claim('week-win', '2026-12-21')), both(() => server.call('a', 'POST', `/mail/${id}/claim`))])) {
      expect(answers.map(a => a.status).sort()).toEqual([200, 409]);
      expect(answers.find(a => a.status === 409)!.body).toEqual({ error: 'claimed' });
    }
    const after = async () => {
      expect(wallet.balance(1).coins).toBe(start + 140);
      expect(rows()).toEqual([`mail:${id} 100`, 'quest:day-win:2026-12-26 10', 'quest:week-win:2026-12-21 30']);
      const list = await quests();
      expect([now(list, 'day-win').state, now(list, 'week-win').state, (await inbox()).mails[0].claimed]).toEqual(['claimed', 'claimed', true]);
    };
    await after();
    // The same account with a new token: the server knows the account, not the sign-in.
    expect((await server.call('a', 'POST', `/mail/${id}/claim`)).body).toEqual({ error: 'claimed' });
    expect((await claim('week-win', '2026-12-21')).body).toEqual({ error: 'claimed' });
    await after();
  });
});

describe('F05 hộp thư', () => {
  it('gửi lại cùng khóa không thêm thư, kể cả sau khi đã nhận và hết hạn; người khác không thấy và không nhận được', async () => {
    expect(mail.send(1, 'season:S1', letter({ coins: 100, xp: 20, item: 'headband-b' }))).toBe(true);
    expect(mail.send(1, 'season:S1', letter({ coins: 999 }))).toBe(false);
    expect(mail.send(2, 'season:S1', letter())).toBe(true);
    const { mails: [own], unread } = await inbox();
    expect(own).toMatchObject({ title: 'Thưởng mùa S1', coins: 100, xp: 20, item: 'headband-b', read: false, claimed: false });
    expect(unread).toBe(1);
    for (const [method, what] of [['POST', 'claim'], ['PUT', 'read']]) for (const id of [own.id, 999, 'x', '1e0', '-1'])
      expect((await server.call('b', method, `/mail/${id}/${what}`)).body).toEqual({ error: 'not-found' });
    expect((await server.call('a', 'PUT', `/mail/${own.id}/read`)).body).toMatchObject({ unread: 0, mails: [{ read: true, claimed: false }] });
    expect((await server.call('a', 'POST', `/mail/${own.id}/claim`)).body.mails[0]).toMatchObject({ read: true, claimed: true });
    expect(wallet.state(1)).toMatchObject({ coins: 100, xp: 20, owned: ['headband-b'] });
    server.now += 40 * DAY;
    expect((await inbox()).mails).toEqual([]);
    expect(mail.send(1, 'season:S1', letter({ coins: 100 }))).toBe(false);
  });
  it('hết hạn đúng thời điểm: trước đó nhận được, từ đó thì không; thư không có quà thì không có gì để nhận', async () => {
    const until = server.now + 1000;
    mail.send(1, 'one', letter({ coins: 5, until })); mail.send(1, 'two', letter({ coins: 7, until })); mail.send(1, 'news', letter());
    const [news, two, one] = (await inbox()).mails;
    expect((await server.call('a', 'POST', `/mail/${news.id}/claim`)).body).toEqual({ error: 'nothing-to-claim' });
    server.now = until - 1; expect((await server.call('a', 'POST', `/mail/${one.id}/claim`)).status).toBe(200);
    server.now = until; expect((await server.call('a', 'POST', `/mail/${two.id}/claim`)).body).toEqual({ error: 'mail-over' });
    expect(wallet.balance(1).coins).toBe(5);
    expect((await inbox()).mails.map(m => m.id)).toEqual([news.id]);
  });
  it('nhận quà và dấu đã nhận đi cùng nhau: hỏng giữa chừng thì không có cái nào', async () => {
    mail.send(1, 'one', letter({ coins: 5 }));
    const [{ id }] = (await inbox()).mails;
    // The same source with another amount makes the ledger refuse.
    wallet.grant(1, 'mail:' + id, { coins: 6 });
    expect((await server.call('a', 'POST', `/mail/${id}/claim`)).status).toBe(500);
    expect((await inbox()).mails[0].claimed).toBe(false);
  });
  it('chia trang; hộp thư đầy thì thư cũ nhất không còn quà đi trước', async () => {
    const { page, max } = mailConfig;
    mail.send(1, 'gift', letter({ coins: 5 }));
    for (let n = 0; n < max + 5; n++) mail.send(1, 'n' + n, letter({ title: 'Tin ' + n }));
    const seen: number[] = [];
    let before: number | undefined, titles: string[] = [];
    do {
      const { mails, more, unread } = await inbox('a', before);
      expect(mails.length).toBeLessThanOrEqual(page); expect(unread).toBe(max);
      seen.push(...mails.map(m => m.id)); titles.push(...mails.map(m => m.title)); before = more ? mails.at(-1)!.id : undefined;
    } while (before);
    expect([seen.length, new Set(seen).size, titles[0], titles.at(-2), titles.at(-1)]).toEqual([max, max, 'Tin ' + (max + 4), 'Tin 6', 'Thưởng mùa S1']);
    for (const bad of ['x', '-1', '1.5', '']) expect((await server.call('a', 'GET', '/mail?before=' + bad)).status).toBe(bad ? 400 : 200);
  });
  it('quà chưa nhận không bao giờ bị đẩy đi: hộp đầy quà vẫn nhận thêm thư, và thư vừa gửi luôn có trong hộp', async () => {
    const { max } = mailConfig, titles = async () => {
      const all: string[] = [];
      for (let before: number | undefined, more = true; more;) { const answer = await inbox('a', before); all.push(...answer.mails.map(m => m.title)); more = answer.more; before = answer.mails.at(-1)?.id; }
      return all;
    };
    for (let n = 0; n < max + 2; n++) expect(mail.send(1, 'gift' + n, letter({ title: 'Quà ' + n, coins: 1 }))).toBe(true);
    expect((await titles()).length).toBe(max + 2);
    for (const news of ['Tin 1', 'Tin 2']) {
      expect(mail.send(1, news, letter({ title: news }))).toBe(true);
      const now = await titles();
      // The older news makes room, no gift does.
      expect([now[0], now.length, now.at(-1)]).toEqual([news, max + 3, 'Quà 0']);
    }
  });
  it('khóa đã gửi trả về false trước mọi kiểm tra khác, cả khi hạn của thư đã qua', () => {
    const sent = letter({ coins: 5 });
    expect(mail.send(1, 'season:S1', sent)).toBe(true);
    server.now = sent.until + 1;
    expect(mail.send(1, 'season:S1', sent)).toBe(false);
    expect(mail.send(1, 'season:S1', { ...sent, title: '' })).toBe(false);
    expect(() => mail.send(2, 'season:S1', sent)).toThrow('Bad mail');
  });
  it('quà là món đã có: thư nói rõ trước và sau khi nhận; xu vẫn vào ví, món không thành hai', async () => {
    mail.send(1, 'own', letter({ coins: 5, item: 'headband-b' })); mail.send(1, 'again', letter({ item: 'headband-b' }));
    const had = async () => (await inbox()).mails.map(m => m.had), [again, own] = (await inbox()).mails;
    expect(await had()).toEqual([false, false]);
    // The answer begins with the claimed mail, wherever it is in the inbox.
    expect((await server.call('a', 'POST', `/mail/${own.id}/claim`)).body.mails).toMatchObject([{ id: own.id, claimed: true, had: false }]);
    expect(await had()).toEqual([true, false]);
    expect((await server.call('a', 'POST', `/mail/${again.id}/claim`)).body.mails[0]).toMatchObject({ id: again.id, claimed: true, had: true });
    expect(await had()).toEqual([true, false]);
    expect(wallet.state(1)).toMatchObject({ coins: 5, owned: ['headband-b'] });
  });
  it('thư sai bị từ chối ngay khi gửi, không phải khi người chơi nhận', () => {
    for (const bad of [{ title: '' }, { title: 'x'.repeat(81) }, { text: 'x'.repeat(1001) }, { coins: -1 }, { xp: 1.5 }, { item: 'nothing' }, { until: server.now }, { until: NaN }, { until: server.now + 400 * DAY }])
      expect(() => mail.send(1, 'bad', letter(bad))).toThrow();
    expect(() => mail.send(1, '', letter())).toThrow();
    expect(server.store.sql('SELECT * FROM mails').all()).toEqual([]);
  });
});

describe('F05-04 sự kiện', () => {
  const start = Date.UTC(2026, 11, 30, 9), end = Date.UTC(2026, 11, 30, 10), cup = { title: 'Giờ vàng', text: 'Vào chơi nhận quà.', starts: start, ends: end, coins: 20 };
  const list = async (token = 'a') => (await server.call(token, 'GET', '/events')).body as EventList;
  const join = (token: string, id = 'gio-vang') => server.call(token, 'POST', `/events/${id}/entry`);

  it('F05-04 mở đúng 09:00, đóng đúng 10:00; mỗi tài khoản một lần ghi danh', async () => {
    server.now = start - 1000; events.schedule('gio-vang', cup);
    expect(await list()).toEqual({ now: start - 1000, events: [{ id: 'gio-vang', ...cup, joined: false }] });
    expect((await join('a')).body).toEqual({ error: 'event-not-open' });
    server.now = start;
    expect((await join('a')).body.events[0].joined).toBe(true);
    server.now = end - 1000;
    expect((await join('c')).status).toBe(200);
    expect((await Promise.all([join('a'), join('a')])).map(a => a.status)).toEqual([200, 200]);
    server.now = end;
    expect((await join('d')).body).toEqual({ error: 'event-over' });
    expect((await list('d')).events[0].joined).toBe(false);
    expect(server.store.sql('SELECT account FROM event_entries ORDER BY account').all().map(r => r.account)).toEqual([1, 3]);
    expect([1, 3, 4].map(id => wallet.balance(id).coins)).toEqual([20, 20, 0]);
    expect((await join('a', 'nothing')).status).toBe(404);
  });
  it('chỉ người vận hành đặt lịch; sửa lịch không trả quà lần hai và không đụng người đã ghi danh', async () => {
    server.now = start;
    const put = (token: string, change: object = {}, id = 'gio-vang') => server.call(token, 'PUT', '/events/' + id, { ...cup, ...change });
    expect((await put('a')).body).toEqual({ error: 'not-found' });
    expect((await put('b')).status).toBe(200);
    await join('a'); await put('b', { coins: 50 }); await join('a'); await join('c');
    expect([wallet.balance(1).coins, wallet.balance(3).coins]).toEqual([20, 50]);
    for (const bad of [{ title: '' }, { title: 5 }, { text: 'x'.repeat(501) }, { starts: 'x' }, { ends: start }, { ends: start + 400 * DAY }, { coins: -1 }, { coins: 1e6 }]) expect((await put('b', bad)).body).toEqual({ error: 'bad-request' });
    expect((await put('b', {}, 'Bad_ID')).body).toEqual({ error: 'bad-request' });
  });
  it('lịch có số dòng giới hạn: sắp tới, đang mở và mới kết thúc', async () => {
    for (let n = 0; n < 30; n++) events.schedule('e' + n, { ...cup, starts: start + n * DAY, ends: end + n * DAY });
    server.now = end + 10 * DAY;
    const { events: shown } = await list();
    // e10 has just ended, so e11 is next; those that are over come last.
    expect([shown[0].id, shown[18].id, shown[19].id, shown.length]).toEqual(['e11', 'e29', 'e4', 20]);
  });
  it('sự kiện đang mở luôn có trong lịch, dù nhiều sự kiện vừa kết thúc', async () => {
    for (let n = 0; n < 25; n++) events.schedule('cu' + n, { ...cup, starts: start - DAY + n, ends: end - DAY });
    events.schedule('gio-vang', cup); server.now = start;
    expect((await list()).events[0].id).toBe('gio-vang');
  });
});

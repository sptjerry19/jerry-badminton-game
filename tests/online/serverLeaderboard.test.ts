import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../server/game/GameApi';
import { leaderboardConfig } from '../../server/game/Leaderboard';
import { friendsConfig, jbamFriends } from '../../server/JbamFriends';
import type { RankingPage } from '../../src/ranking/RankingApi';
import { START } from './gameServer';
import { match, rankedServer, rate, type RankedServer } from './rankedServer';

let t: RankedServer;
afterEach(() => t.close());
const page = async (token: number, query = ''): Promise<RankingPage> => (await t.game.call(String(token), 'GET', '/ranking?' + query)).body;
const ids = ({ rows }: RankingPage) => rows.map(row => row.id);

describe('F03 bảng xếp hạng', () => {
  it('F03-01 25 người, bằng điểm ở 10–11, tải lại không đổi, Kai hạng 25 ở dòng riêng', async () => {
    t = await rankedServer();
    expect([leaderboardConfig.page, leaderboardConfig.top]).toEqual([10, 20]);
    // Account 25 is first and Kai, account 1, last. Accounts 16 and 15 share a rating; 16 was there first, though its id is the higher one.
    for (let place = 1; place <= 25; place++) rate(t.store, 26 - place, 'singles', 2000 - (place === 11 ? 10 : place) * 11, { reached: START + place * 1000 });
    const first = await page(1), second = await page(1, 'page=2'), all = [...first.rows, ...second.rows];
    expect([first.pages, all.length, new Set(all.map(r => r.id)).size]).toEqual([2, 20, 20]);
    expect(all.map(r => r.place)).toEqual(Array.from({ length: 20 }, (_, n) => n + 1));
    expect(first.rows[9]).toMatchObject({ id: 16, value: 1890, place: 10 }); expect(second.rows[0]).toMatchObject({ id: 15, value: 1890, place: 11 });
    expect([await page(1), await page(1, 'page=2')]).toEqual([first, second]);
    for (const { me } of [first, second]) expect(me).toMatchObject({ place: 25, id: 1, name: 'Người 1', value: 1725, tier: 'Bạch Kim' });
    expect(second.rows.at(-1)!.place).toBe(20);
    // Somebody comes back to a page that is gone, such as after others hid their speed.
    expect(await page(1, 'page=3')).toEqual(second);
  });
  it('F03-01 cùng điểm cùng lúc thì theo mã tài khoản; điểm không đổi thì giữ lúc đã đạt', async () => {
    t = await rankedServer();
    rate(t.store, 7, 'singles', 1500); rate(t.store, 3, 'singles', 1500);
    expect(ids(await page(1))).toEqual([3, 7]);
    rate(t.store, 1, 'singles', 2500, { reached: START }); rate(t.store, 9, 'singles', 2500, { reached: START + 1 });
    // Too far apart to change anything.
    t.play(match('r1', [1], [3]));
    expect(ids(await page(1))).toEqual([1, 9, 3, 7]);
  });
  it('chưa đủ trận phân hạng thì không có trên bảng và điểm không rời máy chủ', async () => {
    t = await rankedServer();
    rate(t.store, 1, 'singles', 1537, { played: 3 }); rate(t.store, 2, 'singles', 1400);
    const own = await page(1);
    expect([ids(own), own.me, own.placement]).toEqual([[2], null, { played: 3, of: 5 }]);
    const raw = await Promise.all([['1', '/ranking'], ['2', '/ranking'], ['1', '/profiles/1'], ['2', '/profiles/1']].map(async ([token, path]) => (await t.game.fetch(token, path)).text()));
    for (const text of raw) expect(text).not.toContain('1537');
    // Others are not even told that somebody is being placed.
    expect(JSON.parse(raw[3])).toMatchObject({ ranks: { singles: null } }); expect(raw[3]).not.toMatch(/placement|own/);
    t.play(match('r1', [1], [2])); t.play(match('r2', [1], [2]));
    expect((await page(1)).me).toMatchObject({ place: 1 });
  });
  it('F03-02 đổi mùa và thể thức; chỉ người chơi của máy chủ này', async () => {
    t = await rankedServer();
    t.store.sql("UPDATE seasons SET state = 'closed', ends = ?").run(START);
    t.store.sql("INSERT INTO seasons (label, starts, state) VALUES ('Mùa 2', ?, 'open')").run(START);
    const [a, b, c] = [2, 3, 4];
    rate(t.store, a, 'singles', 1900); rate(t.store, b, 'singles', 1600);
    rate(t.store, a, 'singles', 1500, { season: 2 }); rate(t.store, b, 'singles', 1800, { season: 2 });
    rate(t.store, c, 'doubles', 1850, { season: 2 }); rate(t.store, b, 'doubles', 1500, { season: 2 });
    const tops = [];
    for (const query of ['season=1&format=singles', 'season=2&format=singles', 'season=2&format=doubles']) { const seen = await page(1, query); tops.push(seen.rows[0].id); expect(seen.server).toBe('Máy chủ X'); }
    expect(tops).toEqual([a, b, c]);
    const { season, seasons } = await page(1);
    expect([season, seasons]).toEqual([2, [{ id: 2, label: 'Mùa 2', open: true }, { id: 1, label: 'Mùa 1', open: false }]]);
  });
  it('F03-02 bạn bè: chưa có bạn, rồi kết bạn C thì chỉ có C và mình; Jbam không trả lời thì nói rõ', async () => {
    const friends: number[] = [];
    let down = false;
    t = await rankedServer({ friends: async () => { if (down) throw new ApiError(503, 'friends-unavailable'); return { ids: friends, more: false }; } });
    for (const [id, rating] of [[1, 1500], [2, 1900], [3, 1800], [4, 1700]]) rate(t.store, id, 'singles', rating);
    const none = await page(1, 'who=friends');
    expect([none.friends, ids(none), none.me?.place]).toEqual([{ count: 0, more: false }, [1], 1]);
    // 99 is a friend who never played here.
    friends.push(4, 99);
    const one = await page(1, 'who=friends');
    expect([one.friends!.count, ids(one), one.rows.map(r => r.place), one.me?.place]).toEqual([2, [4, 1], [1, 2], 2]);
    down = true;
    expect(await t.game.call('1', 'GET', '/ranking?who=friends')).toEqual({ status: 503, body: { error: 'friends-unavailable' } });
    expect((await page(1)).rows).toHaveLength(4);
  });
  it('F03-03 mỗi người một kỷ lục đập theo tài khoản dù trùng nhân vật; lần đạt trước đứng trên', async () => {
    t = await rankedServer();
    t.play(match('d1', [1, 2], [3, 4], { kind: 'private', smash: [170.2, 200, 230, 214.8] }));
    t.play(match('d2', [1, 2], [3, 4], { kind: 'quick', smash: [160, 215, 215, 200], minute: 2 }));
    const speeds = async (query = 'by=smash&format=doubles') => (await page(1, query)).rows.map(r => [r.id, r.value]);
    expect(await speeds()).toEqual([[3, 230], [4, 215], [2, 215], [1, 170]]);
    expect(await speeds('by=smash&format=singles')).toEqual([]);
    // With a bot, and cancelled: no record.
    t.play(match('d3', [1, 2], [3, 0], { kind: 'private', smash: [300, 300, 300, 300], minute: 3 }));
    t.play(match('d4', [1, 2], [3, 4], { end: 'service', won: null, smash: [300, 300, 300, 300], minute: 4 }));
    expect(await speeds()).toEqual([[3, 230], [4, 215], [2, 215], [1, 170]]);
  });
  it('ai giấu thống kê thì không ai thấy tốc độ của họ trên bảng, vị trí của người khác vẫn liền nhau', async () => {
    t = await rankedServer();
    t.play(match('d1', [1, 2], [3, 4], { smash: [170, 215, 230, 100] }));
    await t.game.call('3', 'PUT', '/profile/privacy', { history: 'public', achievements: 'public', statistics: 'private' });
    const seen = await page(1, 'by=smash&format=doubles'), own = await page(3, 'by=smash&format=doubles');
    expect(seen.rows.map(r => [r.place, r.id])).toEqual([[1, 2], [2, 1], [3, 4]]);
    expect(own.rows).toEqual(seen.rows); expect([own.me, own.hidden]).toEqual([null, true]);
  });
  it('từ chối bộ lọc lạ', async () => {
    t = await rankedServer();
    for (const query of ['by=coins', 'format=triples', 'who=everyone', 'page=0', 'page=1.5', 'page=x', 'season=x', 'season=1%20OR%201', 'by=lesson&lesson=1']) expect([query, (await t.game.call('1', 'GET', '/ranking?' + query)).body]).toEqual([query, { error: 'bad-request' }]);
    expect(await t.game.call('1', 'GET', '/ranking?season=9')).toEqual({ status: 404, body: { error: 'not-found' } });
    expect((await t.game.call(null, 'GET', '/ranking')).status).toBe(401);
  });
});

describe('F03-04 bài học', () => {
  const start = async (token = '1', lesson = 6) => (await t.game.call(token, 'POST', '/academy/sessions', { lesson })).body.id as string;
  const send = (id: string, correct: unknown, token = '1') => t.game.call(token, 'PUT', '/academy/sessions/' + id, { correct });

  it('tắt sẵn: không có đường dẫn nào, bảng nói không có bài học', async () => {
    t = await rankedServer();
    expect((await t.game.call('1', 'POST', '/academy/sessions', { lesson: 1 })).status).toBe(404);
    expect((await page(1)).lessons).toBe(false);
  });
  it('một phiên một kết quả, gửi lại hai lần vẫn vậy; kết quả không qua phiên không vào bảng', async () => {
    t = await rankedServer({ lessons: true });
    expect((await page(1, 'by=lesson&lesson=6')).rows).toEqual([]);
    const id = await start();
    t.game.now += 5 * 60_000;
    // The second and third answer are the first one, whatever they claim.
    expect((await Promise.all([send(id, 8), send(id, 8)])).concat(await send(id, 10)).map(a => [a.status, a.body])).toEqual(Array(3).fill([200, { lesson: 6, correct: 8 }]));
    const board = await page(1, 'by=lesson&lesson=6');
    expect(board.rows.map(r => [r.id, r.value])).toEqual([[1, 8]]);
    expect((await page(1, 'by=lesson&lesson=5')).rows).toEqual([]);
    const worse = await start(); t.game.now += 5 * 60_000; await send(worse, 3);
    expect((await page(1, 'by=lesson&lesson=6')).rows.map(r => [r.id, r.value])).toEqual([[1, 8]]);
  });
  it('từ chối số ngoài 0–10, thời gian không thể có, phiên của người khác và bài không tồn tại', async () => {
    t = await rankedServer({ lessons: true });
    const id = await start();
    for (const correct of [-1, 11, 7.5, '8', null]) expect([correct, (await send(id, correct)).status]).toEqual([correct, 400]);
    expect((await send(id, 8)).body).toEqual({ error: 'too-fast' });
    t.game.now += 5 * 60_000;
    expect((await send(id, 8, '2')).status).toBe(404); expect((await send('nope', 8)).status).toBe(404);
    t.game.now += 24 * 3600_000;
    expect((await send(id, 8)).body).toEqual({ error: 'session-expired' });
    for (const lesson of [0, 13, 1.5, '1']) expect((await t.game.call('1', 'POST', '/academy/sessions', { lesson })).status).toBe(400);
    expect((await page(1, 'by=lesson&lesson=6')).rows).toEqual([]);
  });
});

describe('bạn bè hỏi từ Jbam', () => {
  let clock = 0;
  const asked: { url: string; token: string | null }[] = [];
  const jbam = (answer: (page: number) => Response | Promise<Response>) => {
    clock = 0; asked.length = 0;
    return jbamFriends('http://jbam.test/api/', { clock: () => clock, request: (async (url: string, init: RequestInit) => { asked.push({ url, token: new Headers(init.headers).get('authorization') }); return answer(Number(new URL(url).searchParams.get('page'))); }) as typeof fetch });
  };
  const some = (ids: number[], more = false) => Response.json({ success: true, data: { data: ids.map(id => ({ id, name: 'x' })), has_more: more } });
  // These cases need no server.
  const none = async () => { t = await rankedServer(); };

  it('hỏi bằng token của người gọi, đủ trang, giữ ngắn hạn theo tài khoản', async () => {
    await none();
    const friends = jbam(page => some([page * 10, page * 10 + 1], page < 3));
    expect(await Promise.all([friends(1, 'tok'), friends(1, 'tok')])).toEqual(Array(2).fill({ ids: [10, 11, 20, 21, 30, 31], more: false }));
    expect(asked).toEqual([1, 2, 3].map(page => ({ url: 'http://jbam.test/api/profiles/1/people/friends?page=' + page, token: 'Bearer tok' })));
    await friends(2, 'other'); expect(asked).toHaveLength(6); expect(asked[5]).toMatchObject({ token: 'Bearer other' });
    await friends(1, 'tok'); expect(asked).toHaveLength(6);
    clock += friendsConfig.cacheMs; await friends(1, 'tok'); expect(asked).toHaveLength(9);
  });
  it('mã dạng chữ số vẫn là mã, như máy khách của game đọc', async () => {
    await none();
    const list = (...ids: unknown[]) => () => Response.json({ data: { data: ids.map(id => ({ id })), has_more: false } });
    expect((await jbam(list('4', 5, null, 'x', 0))(1, 'tok')).ids).toEqual([4, 5]);
    await expect(jbam(list(null, 'x', -1))(1, 'tok')).rejects.toMatchObject({ status: 503, code: 'friends-unavailable' });
  });
  it('dừng ở số trang tối đa và nói là còn nữa', async () => {
    await none();
    expect(await jbam(page => some([page], true))(1, 'tok')).toEqual({ ids: Array.from({ length: friendsConfig.maxPages }, (_, n) => n + 1), more: true });
    expect(asked).toHaveLength(friendsConfig.maxPages);
  });
  it('không nhớ danh sách trống hay lần hỏng', async () => {
    await none();
    let answer = () => some([]);
    const friends = jbam(() => answer());
    expect((await friends(1, 'tok')).ids).toEqual([]);
    answer = () => some([4]); expect((await friends(1, 'tok')).ids).toEqual([4]);
    clock += friendsConfig.cacheMs;
    for (const [broken, status, code] of [[() => new Response('<html>', { status: 200 }), 503, 'friends-unavailable'], [() => Response.json({ data: {} }), 503, 'friends-unavailable'], [() => new Response('', { status: 500 }), 503, 'friends-unavailable'],
      [() => { throw new TypeError('offline'); }, 503, 'friends-unavailable'], [() => new Response('', { status: 401 }), 401, 'auth']] as const) {
      answer = broken;
      await expect(friends(1, 'tok')).rejects.toMatchObject({ status, code });
    }
    answer = () => some([5]); expect((await friends(1, 'tok')).ids).toEqual([5]);
  });
});

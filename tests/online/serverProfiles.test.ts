import { afterEach, describe, expect, it } from 'vitest';
import { MatchHistory } from '../../server/MatchHistory';
import type { OnlineProfilePage, Privacy } from '../../src/ranking/RankingApi';
import { match, member, rankedServer, rate, type RankedServer } from './rankedServer';

let t: RankedServer;
afterEach(() => t.close());
const profile = async (viewer: number, id = viewer) => (await t.game.call(String(viewer), 'GET', '/profiles/' + id)).body as OnlineProfilePage;
const hide = (token: number, privacy: Partial<Privacy>) => t.game.call(String(token), 'PUT', '/profile/privacy', { history: 'public', achievements: 'public', statistics: 'public', ...privacy });

describe('F03 hồ sơ', () => {
  it('F03-03 thắng, thắng, thua, thắng: 3/4 trận, chuỗi hiện tại 1, tốt nhất 2, đủ bốn dòng', async () => {
    t = await rankedServer();
    for (const [n, won] of (['near', 'near', 'far', 'near'] as const).entries()) t.play(match('m' + n, [1, 2], [3, 4], { kind: n % 2 ? 'private' : 'quick', won, smash: [170, 215, 230, 0], minute: n + 1 }));
    const a = await profile(1);
    expect(a.statistics).toEqual({ played: 4, won: 3, streak: 1, bestStreak: 2, smashKmh: 170 });
    expect(a.history!.matches.map(m => [m.match, m.outcome])).toEqual([['m3', 'won'], ['m2', 'lost'], ['m1', 'won'], ['m0', 'won']]);
    expect((await profile(3)).statistics).toEqual({ played: 4, won: 1, streak: 0, bestStreak: 1, smashKmh: 230 });
  });
  it('trận có máy và trận hủy có trong lịch sử nhưng không vào thống kê; trận đến muộn vẫn đúng thứ tự', async () => {
    t = await rankedServer();
    t.play(match('m1', [1], [2], { kind: 'quick', minute: 1 }));
    t.play(match('bot', [1, 0], [2, 0], { kind: 'private', won: 'far', smash: [300], minute: 2 }));
    t.play(match('cancel', [1], [2], { kind: 'quick', end: 'service', won: null, minute: 3 }));
    t.play(match('m4', [1], [2], { kind: 'quick', minute: 5 }));
    t.play(match('m3', [1], [2], { kind: 'quick', won: 'far', minute: 4 }));
    const { statistics, history } = await profile(1);
    expect(statistics).toEqual({ played: 3, won: 2, streak: 1, bestStreak: 1, smashKmh: 0 });
    expect(history!.matches).toHaveLength(5);
  });
  it('lịch sử theo trang, không lặp, không sót', async () => {
    t = await rankedServer();
    for (let n = 0; n < 25; n++) t.play(match('m' + n, [1], [2], { kind: 'quick', minute: n + 1 }));
    const seen: string[] = [];
    let { matches, more } = (await profile(1)).history!;
    for (;;) { seen.push(...matches.map(m => m.match)); if (!more) break; ({ matches, more } = (await t.game.call('1', 'GET', '/profiles/1/matches?before=' + seen.at(-1))).body); }
    expect(seen).toEqual(Array.from({ length: 25 }, (_, n) => 'm' + (24 - n)));
  });
  it('trận từ trước khi có hồ sơ vẫn được đếm, một lần, không vào bảng của mùa', async () => {
    const history = new MatchHistory(null);
    history.add(match('old', [1], [2], { kind: 'quick', smash: [180, 0], minute: -60 }), [member(1), member(2)]);
    t = await rankedServer({ history });
    expect((await profile(1)).statistics).toMatchObject({ played: 1, won: 1, smashKmh: 180 });
    expect((await profile(1)).history!.matches).toHaveLength(1);
    expect((await t.game.call('1', 'GET', '/ranking?by=smash')).body.rows).toEqual([]);
  });
  it('F03-05 chủ hồ sơ thấy đủ; người lạ không nhận được gì đã ẩn trong phản hồi', async () => {
    t = await rankedServer();
    // Level 9 starts at 3,600 XP.
    t.store.seen(member(1)); t.wallet.grant(1, 'test:xp', { xp: 3600 });
    rate(t.store, 1, 'singles', 2100);
    t.play(match('bi-mat-712', [1], [2], { kind: 'quick', smash: [233, 0] }));
    expect((await hide(1, { history: 'private', achievements: 'private' })).status).toBe(200);
    const own = await profile(1);
    expect(own).toMatchObject({ id: 1, name: 'Người 1', avatar: 'https://jbam.test/a/1.png', level: 9, season: 'Mùa 1', hidden: [], achievements: ['first-win', 'smash-200'], ranks: { singles: { rating: 2100, tier: 'Bạch Kim' }, doubles: null },
      own: { privacy: { history: 'private', achievements: 'private', statistics: 'public' }, placement: { singles: null, doubles: { played: 0, of: 5 } } } });
    expect(own.history!.matches.map(m => m.match)).toEqual(['bi-mat-712']);
    const raw = await (await t.game.fetch('3', '/profiles/1')).text();
    expect(JSON.parse(raw)).toEqual({ id: 1, name: 'Người 1', avatar: 'https://jbam.test/a/1.png', level: 9, season: 'Mùa 1', ranks: { singles: { rating: 2100, tier: 'Bạch Kim' }, doubles: null },
      hidden: ['history', 'achievements'], statistics: { played: 1, won: 1, streak: 1, bestStreak: 1, smashKmh: 233 } });
    expect(await t.game.call('3', 'GET', '/profiles/1/matches')).toEqual({ status: 404, body: { error: 'not-found' } });
    await hide(1, { statistics: 'private' });
    const less = await (await t.game.fetch('3', '/profiles/1')).text();
    expect(less).not.toContain('233'); expect(JSON.parse(less)).toMatchObject({ hidden: ['statistics'], achievements: ['first-win'] });
    expect((await profile(1)).achievements).toEqual(['first-win', 'smash-200']);
    expect((await t.game.call('3', 'GET', '/profiles/1/matches')).body.matches).toMatchObject([{ match: 'bi-mat-712', smashKmh: 0 }]);
    expect((await profile(1)).history!.matches[0].smashKmh).toBe(233);
  });
  it('mặc định lịch sử là riêng tư; chỉ chủ tài khoản đổi được, từ chối giá trị lạ', async () => {
    t = await rankedServer();
    t.play(match('m1', [1], [2]));
    expect((await profile(1)).own!.privacy).toEqual({ history: 'private', achievements: 'public', statistics: 'public' });
    expect((await profile(2, 1)).hidden).toEqual(['history']);
    for (const bad of [{}, { avatar: 'public' }, { history: 'x' }, { history: null }, { history: 'public', statistics: 1 }]) expect((await t.game.call('1', 'PUT', '/profile/privacy', bad)).status).toBe(400);
    await t.game.call('2', 'PUT', '/profile/privacy', { history: 'public', achievements: 'public', statistics: 'public', account: 1, id: 1 });
    expect((await profile(2, 1)).hidden).toEqual(['history']);
  });
  it('F03-05 hai máy: máy mở từ trước đổi một mục thì không đụng mục máy kia vừa ẩn', async () => {
    t = await rankedServer();
    await hide(1, {});
    // Both devices have loaded "everything public" by now.
    const put = async (body: Partial<Privacy>) => (await t.game.call('1', 'PUT', '/profile/privacy', body)).body;
    expect(await put({ history: 'private' })).toEqual({ history: 'private', achievements: 'public', statistics: 'public' });
    expect(await put({ achievements: 'private' })).toEqual({ history: 'private', achievements: 'private', statistics: 'public' });
    expect((await profile(2, 1)).hidden).toEqual(['history', 'achievements']);
    // Nothing was chosen before: the other parts keep following the default.
    expect((await t.game.call('5', 'PUT', '/profile/privacy', { statistics: 'private' })).body).toEqual({ history: 'private', achievements: 'public', statistics: 'private' });
    expect({ ...t.store.sql('SELECT history, achievements, statistics FROM profiles WHERE account = 5').get() }).toEqual({ history: null, achievements: null, statistics: 'private' });
  });
  it('lịch sử công khai của người này không lộ người đang ẩn lịch sử, cả đơn lẫn đôi; người xem vẫn thấy tên mình', async () => {
    t = await rankedServer();
    t.play(match('don', [2], [1], { kind: 'quick' }));
    t.play(match('doi', [2, 1], [3, 4], { kind: 'quick', minute: 2 }));
    t.play(match('may', [2, 0], [1, 0], { kind: 'private', minute: 3 }));
    await hide(2, {}); await hide(4, {});
    const secret = { name: 'Người chơi ẩn tên' }, named = (id: number) => ({ id, name: 'Người ' + id }), bot = { id: 0, name: 'Máy' };
    const seen = async (viewer: number) => (await profile(viewer, 2)).history!.matches.map(({ opponent, partner, opponents }) => opponent ?? [partner, ...opponents!]);
    expect(await seen(9)).toEqual([[bot, secret, bot], [secret, secret, named(4)], secret]);
    for (const path of ['/profiles/2', '/profiles/2/matches']) expect(await (await t.game.fetch('9', path)).text()).not.toMatch(/Người [13]"|"id":[13]\b/);
    expect(await seen(1)).toEqual([[bot, named(1), bot], [named(1), secret, named(4)], named(1)]);
    expect(await seen(2)).toEqual([[bot, named(1), bot], [named(1), named(3), named(4)], named(1)]);
  });
  it('tài khoản không có ở máy chủ này và mã sai trả lời như nhau', async () => {
    t = await rankedServer();
    for (const id of ['77', '0', '-1', '1e1', 'x', '99999999999999999999']) expect([id, await t.game.call('1', 'GET', '/profiles/' + id)]).toEqual([id, { status: 404, body: { error: 'not-found' } }]);
  });
  it('ảnh đại diện theo Jbam, bỏ địa chỉ không phải web', async () => {
    t = await rankedServer();
    t.play(match('m1', [1], [2]));
    for (const [sent, kept] of [['/storage/a.png', '/storage/a.png'], ['javascript:alert(1)', null], ['https://x.test/' + 'a'.repeat(2048), null], [null, null]]) {
      t.profiles.remember({ ...member(1), avatar: sent });
      expect((await profile(2, 1)).avatar).toBe(kept);
    }
    // Somebody the store has not seen yet leaves nothing behind.
    t.profiles.remember(member(50)); expect(t.store.member(50)).toBeNull();
  });
});

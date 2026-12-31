import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MatchResult } from '../../src/net/MatchResult';
import type { MetricPage } from '../../src/operator/OperatorApi';
import { rateMatch, type FormatRank, type PlayerRank } from '../../src/ranking/Ranking';
import type { OnlineProfilePage, RankingPage } from '../../src/ranking/RankingApi';
import { changes, match, rate } from './rankedServer';
import { OPERATOR, seasonServer, type SeasonServer } from './seasonServer';

const A = 1, B = 2, WEAK = 101, STRONG = 102, PARTNER = 103, OTHER = 104;
const BOTS = { [WEAK]: 1500, [STRONG]: 1600, [PARTNER]: 1480, [OTHER]: 1700 }, isBot = (id: unknown) => Number(id) > 100;
let t: SeasonServer;
beforeEach(async () => { t = await seasonServer({ bots: BOTS }); });
afterEach(() => t.stop());
const rank = (rating: number, played = 5): PlayerRank => { const r: FormatRank = { rating, played }; return { singles: r, doubles: r }; };
const get = async <T>(path: string, id = A): Promise<T> => (await t.call(id, 'GET', path)).body;

describe('D09-04 · điểm hạng khi gặp bot', () => {
  it('thắng bot 1500 rồi thua bot 1600: đổi đúng công thức Elo, mỗi trận một lần', () => {
    rate(t.store, A, 'singles', 1540);
    t.play('w', [A], [WEAK]); t.play('w', [A], [WEAK]); t.play('l', [A], [STRONG], { won: 'far' });
    const win = rateMatch('singles', { near: [rank(1540)], far: [rank(1500)] }, { end: 'score', winner: 'near' }), after = win.ranks.near[0].singles.rating;
    const loss = rateMatch('singles', { near: [rank(after)], far: [rank(1600)] }, { end: 'score', winner: 'far' });
    expect(changes(t.store)).toMatchObject([{ match: 'w', account: A, before: 1540, change: win.change.near[0], won: 1 }, { match: 'l', account: A, before: after, change: loss.change.near[0], won: 0 }]);
    expect(changes(t.store)).toHaveLength(2);
    expect(t.ranked.rating(A, 'singles')).toEqual({ rating: 1540 + win.change.near[0] + loss.change.near[0], played: 7 });
  });
  it('trận sau tính theo điểm mới của bot, và tính trễ sau khi khởi động lại vẫn ra cùng số', async () => {
    for (let n = 0; n < 6; n++) { t.play('m' + n, [A], [WEAK], { won: 'far' }); t.game.now += 60_000; }
    const all = changes(t.store);
    expect(t.history.strength(WEAK, 'singles')).toBeGreaterThan(1515);
    // Losing again and again to one that has risen costs less than its first rating would have.
    const again = await seasonServer({ bots: BOTS });
    try {
      for (const { result, players } of t.history.finished()) again.history.add(result, players);
      again.store.catchUp(t.history.finished());
      expect(changes(again.store).map(({ change, after }) => [change, after])).toEqual(all.map(({ change, after }) => [change, after]));
    } finally { await again.stop(); }
  });
  it('đôi: điểm trung bình của đội có bot, chỉ người thật được ghi', () => {
    rate(t.store, A, 'doubles', 1540); rate(t.store, B, 'doubles', 1450);
    t.play('d1', [A, PARTNER], [STRONG, OTHER]); t.play('d2', [A, B], [WEAK, STRONG], { won: 'far' });
    const first = rateMatch('doubles', { near: [rank(1540), rank(1480)], far: [rank(1600), rank(1700)] }, { end: 'score', winner: 'near' });
    expect(changes(t.store).map(c => [c.match, c.account])).toEqual([['d1', A], ['d2', A], ['d2', B]]); expect(changes(t.store)[0].change).toBe(first.change.near[0]);
  });
  it('bỏ trận thua, trận bị hủy không đổi gì', () => {
    rate(t.store, A, 'singles', 1540);
    t.play('q', [A], [WEAK], { won: 'far', end: 'left', gone: A }); t.play('s', [A], [WEAK], { won: null, winner: null, end: 'service' });
    expect(changes(t.store)).toMatchObject([{ match: 'q', won: 0, reason: 'left' }]); expect(t.history.strength(WEAK, 'singles')).toBeGreaterThan(1500);
  });

  it('bot không có trong bảng nào, không chiếm hạng, không nhận thưởng mùa và không gây cảnh báo', async () => {
    // Bots win most of the time and smash faster than anybody.
    for (let n = 0; n < 8; n++) {
      t.play('a' + n, [A], [STRONG], { won: n % 4 ? 'far' : 'near', smash: [210, 390] } as Partial<MatchResult>);
      t.play('b' + n, [B, PARTNER], [WEAK, OTHER], { won: 'far', smash: [190, 380, 385, 388] } as Partial<MatchResult>);
      t.play('c' + n, [B], [WEAK], { smash: [205, 380] } as Partial<MatchResult>);
    }
    for (const table of ['ratings', 'rating_changes', 'smashes']) expect(t.rows(`SELECT DISTINCT account FROM ${table}`).filter(r => isBot(r.account)), table).toEqual([]);
    for (const by of ['rating', 'smash']) for (const format of ['singles', 'doubles']) {
      const { rows, me } = await get<RankingPage>(`/ranking?by=${by}&format=${format}`);
      expect(rows.length, by + format).toBeGreaterThan(0); expect(rows.filter(r => isBot(r.id))).toEqual([]); expect(rows[0].place).toBe(1);
      if (format === 'singles') expect(me).not.toBeNull();
    }
    await t.close(1, 'Mùa 2');
    const gifts = JSON.stringify(t.rows('SELECT * FROM gifts'));
    expect(gifts).toContain(`${A}`); for (const id of Object.keys(BOTS)) expect(gifts).not.toContain(id);
    const page = await get<MetricPage>('/operator/metrics', OPERATOR), count = (kind: string) => page.rows.find(r => r.kind === kind)!;
    expect(count('suspicious').count).toBe(0);
    expect(count('queue-match')).toMatchObject({ count: 24, label: expect.any(String) }); expect(count('bot-match')).toMatchObject({ count: 24, label: expect.any(String) });
  });
});

describe('D09-05 · hồ sơ và lịch sử không cho biết đối thủ là bot', () => {
  it('hồ sơ bot giống người ẩn thống kê; lịch sử của người chơi giống hệt khi gặp người thật', async () => {
    t.play('p', [A], [B], { kind: 'quick', smash: [180, 170] } as Partial<MatchResult>); t.play('x', [A], [WEAK], { kind: 'quick', smash: [180, 170] } as Partial<MatchResult>);
    await t.call(B, 'PUT', '/profile/privacy', { statistics: 'private' });
    const [person, bot] = [await get<OnlineProfilePage>('/profiles/' + B), await get<OnlineProfilePage>('/profiles/' + WEAK)];
    expect({ ...bot, id: B, name: person.name }).toEqual(person); expect(Object.keys(bot)).toEqual(Object.keys(person)); expect(bot.hidden).toEqual(['history', 'statistics']);
    const { matches } = await get<{ matches: Record<string, unknown>[] }>(`/profiles/${A}/matches`);
    expect(matches).toHaveLength(2); const [x, p] = matches; expect(Object.keys(x)).toEqual(Object.keys(p)); expect({ ...x, match: 'p', at: p.at, opponent: p.opponent }).toEqual(p);
    expect(x.opponent).toEqual({ id: WEAK, name: 'Người ' + WEAK });
    expect((await t.call(A, 'GET', `/profiles/${WEAK}/matches`)).status).toBe(404);
    expect((await get<OnlineProfilePage>('/profiles/' + A)).statistics).toMatchObject({ played: 2, won: 2, streak: 2 });
  });
  it('số liệu về bot chỉ người vận hành đọc được, và không có khi máy chủ không có bot', async () => {
    expect((await t.call(A, 'GET', '/operator/metrics')).status).toBe(404);
    t.play('p', [A], [B], { kind: 'quick' }); t.play('x', [A], [WEAK], { kind: 'quick' }); t.play('r', [A], [B], { kind: 'private' });
    const { rows } = await get<MetricPage>('/operator/metrics', OPERATOR);
    expect(rows.filter(r => r.label).map(r => [r.kind, r.count])).toEqual([['queue-match', 2], ['bot-match', 1]]);
    const without = await seasonServer();
    try { expect(((await without.call(OPERATOR, 'GET', '/operator/metrics')).body as MetricPage).rows.map(r => r.kind)).not.toContain('bot-match'); } finally { await without.stop(); }
  });
});

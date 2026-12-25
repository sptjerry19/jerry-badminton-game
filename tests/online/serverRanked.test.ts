import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameStore } from '../../server/game/GameStore';
import { Ranked } from '../../server/game/Ranked';
import type { MatchResult } from '../../src/net/MatchResult';
import { START } from './gameServer';
import { changes, match, member, rankedServer, rate, type RankedServer } from './rankedServer';

let t: RankedServer;
beforeEach(async () => { t = await rankedServer(); });
afterEach(() => t.close());
/** Both have finished placement, so a match between them counts once. */
const placed = (...ids: number[]) => { for (const id of ids) rate(t.store, id, 'singles', 1500); };
const both = (format: 'singles' | 'doubles', ...ids: number[]) => ids.map(id => t.ranked.rating(id, format).rating);

describe('F02 ghi điểm', () => {
  it('F02-05 lỗi ở hook phía sau: không có kết quả công khai hay biến động dở dang; gửi lại ba lần, hai lần đồng thời, chỉ tính một lần', async () => {
    let broken = true;
    t.store.onMatch('later', () => { if (broken) throw new Error('disk'); });
    const r1 = match('r1', [1], [2]);
    placed(1, 2);
    expect(t.play(r1)).toBe(false);
    expect(changes(t.store)).toEqual([]);
    expect(both('singles', 1, 2)).toEqual([1500, 1500]);
    const seen = (await t.game.call('1', 'GET', '/profiles/1')).body;
    expect([seen.history, seen.statistics.played, seen.ranks.singles.rating]).toEqual([{ matches: [], more: false }, 0, 1500]);
    broken = false;
    const answers = [await Promise.all([1, 2].map(async () => t.play(structuredClone(r1)))), t.play(r1)].flat();
    // The first call retries the waiting match, so none of them is the one that counted it.
    expect(answers).toEqual([false, false, false]);
    const at = Date.parse(r1.endedAt), row = { match: 'r1', season: 1, format: 'singles', before: 1500, reason: 'score', at };
    expect(changes(t.store)).toEqual([{ ...row, account: 1, change: 16, after: 1516, won: 1 }, { ...row, account: 2, change: -16, after: 1484, won: 0 }]);
    expect([t.ranked.rating(1, 'singles'), t.ranked.rating(2, 'singles')]).toEqual([{ rating: 1516, played: 6 }, { rating: 1484, played: 6 }]);
    expect((await t.game.call('1', 'GET', '/profiles/1')).body.history.matches.map((m: { match: string }) => m.match)).toEqual(['r1']);
  });
  it('F02-05 sau khi khởi động lại, hoặc từ hai kết nối tới cùng tệp, trận đã tính không tính lại', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jb-ranked-')), now = () => START, open = () => { const store = new GameStore(join(dir, 'game.db'), { now }); return { store, ranked: new Ranked(store, { now }) }; };
    const one = open(), players = [member(1), member(2)];
    let two: ReturnType<typeof open> | undefined;
    try {
      two = open();
      for (const id of [1, 2]) rate(one.store, id, 'singles', 1500);
      expect([one.store.finish(match('r1', [1], [2]), players), two.store.finish(match('r1', [1], [2]), players)]).toEqual([true, false]);
      expect(two.ranked.rating(1, 'singles')).toEqual({ rating: 1516, played: 6 });
      expect(two.store.sql('SELECT id, label, state FROM seasons').all()).toEqual([{ id: 1, label: 'Mùa 1', state: 'open' }]);
      expect(changes(two.store)).toHaveLength(2);
    } finally { one.store.close(); two?.store.close(); rmSync(dir, { recursive: true }); }
  });
  it('F02-05 bỏ trận và quá hạn ghi đúng lý do; đôi trừ cả đội và chỉ đụng điểm đôi; ai còn phân hạng thì tính gấp đôi, đồng đội thì không', () => {
    placed(1, 2); for (const id of [2, 3]) rate(t.store, id, 'doubles', 1500);
    t.play(match('r1', [1], [2], { end: 'left', gone: 2 }));
    t.play(match('r2', [1, 3], [2, 4], { end: 'timeout', won: 'far', gone: 3 }));
    expect(changes(t.store).map(c => [c.match, c.account, c.format, c.change, c.won, c.reason])).toEqual([
      ['r1', 1, 'singles', 16, 1, 'left'], ['r1', 2, 'singles', -16, 0, 'left'],
      ['r2', 1, 'doubles', -32, 0, 'timeout'], ['r2', 3, 'doubles', -16, 0, 'timeout'], ['r2', 2, 'doubles', 16, 1, 'timeout'], ['r2', 4, 'doubles', 32, 1, 'timeout']]);
    expect([both('singles', 1, 2), both('doubles', 1, 3, 2, 4)]).toEqual([[1516, 1484], [1468, 1484, 1516, 1532]]);
  });
  it('F02-06 bot, phòng riêng, đấu thường, câu lạc bộ, giải đấu và trận rank bị hủy không đổi điểm hay sổ', () => {
    rate(t.store, 1, 'singles', 1540); rate(t.store, 1, 'doubles', 1420);
    const other = { kind: 'private' } as Partial<MatchResult>, before = () => [t.ranked.rating(1, 'singles'), t.ranked.rating(1, 'doubles'), changes(t.store).length];
    const start = before();
    expect(start).toEqual([{ rating: 1540, played: 5 }, { rating: 1420, played: 5 }, 0]);
    let n = 0;
    for (const kind of ['private', 'quick', 'club', 'tournament'] as const) { t.play(match('s' + n++, [1], [2], { kind })); t.play(match('d' + n++, [1, 3], [2, 4], { kind })); }
    t.play(match('bot1', [1], [0], other)); t.play(match('bot2', [1, 0], [0, 0], other));
    t.play(match('cancel1', [1], [2], { end: 'service', won: null })); t.play(match('cancel2', [1, 3], [2, 4], { end: 'service', won: null }));
    // Must not happen; a bot never earns anybody a rating.
    t.play(match('bot3', [1], [0]));
    expect(before()).toEqual(start);
    expect(t.store.sql('SELECT count(*) AS n FROM matches').get()!.n).toBe(13);
  });
  it('sổ biến động không sửa hay xóa được, nhưng thêm được dòng bù cho cùng trận (F06)', () => {
    t.play(match('r1', [1], [2]));
    expect(() => t.store.sql('UPDATE rating_changes SET change = 1').run()).toThrow(/append-only/);
    expect(() => t.store.sql('DELETE FROM rating_changes').run()).toThrow(/append-only/);
    const add = (reason: string) => t.store.sql("INSERT INTO rating_changes (match, account, season, format, before, change, after, won, reason, at) VALUES ('r1', 1, 1, 'singles', 1516, -16, 1500, NULL, ?, 0)").run(reason);
    expect(() => add('score')).toThrow(/UNIQUE/);
    expect(add('undo').changes).toBe(1);
  });
  it('trận thuộc mùa đang mở vào lúc nó kết thúc; mùa đã khóa không đổi', () => {
    const cut = START + 60 * 60_000;
    t.play(match('r1', [1], [2]));
    t.store.sql("UPDATE seasons SET state = 'closed', ends = ?").run(cut);
    t.store.sql("INSERT INTO seasons (label, starts, state) VALUES ('Mùa 2', ?, 'open')").run(cut);
    expect(() => t.store.sql("INSERT INTO seasons (label, starts, state) VALUES ('Mùa 3', ?, 'open')").run(cut)).toThrow(/UNIQUE/);
    t.play(match('late', [1], [2], { minute: 59 }));
    t.play(match('r2', [1], [2], { minute: 60 }));
    expect(changes(t.store).map(c => [c.match, c.season])).toEqual([['r1', 1], ['r1', 1], ['r2', 2], ['r2', 2]]);
    expect(t.ranked.rating(1, 'singles')).toEqual({ rating: 1532, played: 1 });
  });
});

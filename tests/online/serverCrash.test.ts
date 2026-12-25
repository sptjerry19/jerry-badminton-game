import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MatchHistory } from '../../server/MatchHistory';
import { RunningMatches } from '../../server/RunningMatches';
import { OnlineTable, privateMatch } from './onlineTable';

let dir: string, file: string, logged: [string, Record<string, unknown>][];
const log = (event: string, detail: Record<string, unknown>) => { logged.push([event, detail]); };
/** What `main.ts` does when it starts. */
const start = () => {
  const history = new MatchHistory(file, log), running = new RunningMatches(file, log);
  for (const { result, players } of running.left()) history.add(result, players);
  return { history, running };
};
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'jb-crash-')); file = join(dir, 'matches.jsonl'); logged = []; });
afterEach(() => rmSync(dir, { recursive: true }));

describe('D06-05 · máy chủ chết đột ngột giữa trận', () => {
  it('khởi động lại: trận đang dở được ghi là hủy do dịch vụ với tỷ số cuối, không đổi chuỗi thắng, chỉ một lần', async () => {
    const table = new OnlineTable(), { match } = await privateMatch(table), { running } = start();
    running.save(table.lobby.running);
    await table.until(() => match.score.near + match.score.far >= 3, 120);
    running.save(table.lobby.running);
    // Killed: nothing else runs, neither `shutdown()` nor `flush()`.
    const { score } = match;
    expect(table.records).toEqual([]);
    for (let restart = 0; restart < 2; restart++) {
      const { history, running: next } = start();
      expect(history.page(1)).toMatchObject({ summary: { played: 0, won: 0, streak: 0 }, matches: [{ match: match.id, outcome: 'cancelled', end: 'service', score: [score.near, score.far] }] });
      expect(history.page(2).matches).toHaveLength(1);
      expect(history.skill(1)).toBeNull();
      next.save([]);
    }
    expect(logged).toEqual([]);
  });

  it('trận đã có kết quả trước lúc chết: giữ kết quả đó', async () => {
    const table = new OnlineTable(), { a, match } = await privateMatch(table), { history, running } = start();
    running.save(table.lobby.running);
    a.session.leave(); await table.run(.2);
    expect(table.lobby.running).toEqual([]);
    history.add(table.records[0], [{ id: 1, name: 'A' }, { id: 2, name: 'B' }]);
    expect(start().history.page(2)).toMatchObject({ summary: { played: 1, won: 1 }, matches: [{ match: match.id, outcome: 'won', end: 'left' }] });
  });

  it('chỉ ghi đĩa khi có điểm mới; tệp hỏng, thiếu hoặc không có tệp lịch sử vẫn chạy', async () => {
    const table = new OnlineTable(), side = file + '.running', { running } = start();
    running.save([]); expect(existsSync(side)).toBe(false);
    await privateMatch(table); running.save(table.lobby.running);
    const first = readFileSync(side, 'utf8');
    await table.run(.5); running.save(table.lobby.running);
    expect(readFileSync(side, 'utf8')).toBe(first);
    writeFileSync(side, first.slice(0, 40));
    expect(start().history.size).toBe(0); expect(logged).toEqual([['running-damaged', {}]]);
    const none = new RunningMatches(null, log); none.save(table.lobby.running); expect(none.left()).toEqual([]);
  });
});

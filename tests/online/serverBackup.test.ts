import { copyFileSync, mkdtempSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { backup, checkCopy, tool } from '../../server/game/Backup';
import { GameStore } from '../../server/game/GameStore';
import { Ranked } from '../../server/game/Ranked';
import { GiftReporter } from '../../server/GiftReporter';
import { rate } from './rankedServer';
import { OPERATOR, seasonServer, type SeasonServer } from './seasonServer';

const dir = mkdtempSync(join(tmpdir(), 'jb-backup-'));
const open: SeasonServer[] = [];
const start = async (file: string) => { const t = await seasonServer({ file }); open.push(t); return t; };
afterEach(async () => { for (const t of open.splice(0)) await t.stop(); });

/** Everybody, the operator included. */
const PEOPLE = [1, 2, 3, 4, 5, OPERATOR];
const numbers = (t: SeasonServer) => ({
  members: t.rows('SELECT * FROM members ORDER BY id'), matches: t.rows('SELECT * FROM matches ORDER BY id'), changes: t.rows('SELECT * FROM rating_changes ORDER BY id'),
  ratings: t.rows('SELECT * FROM ratings ORDER BY season, format, account'), results: t.rows('SELECT * FROM season_results ORDER BY season, format, place'),
  gifts: t.rows('SELECT account, key, title, text, coins, until FROM gifts ORDER BY account, key'),
});
/** Start the sender against a stand-in Jbam and return the gifts it got. */
async function pay(t: SeasonServer): Promise<{ id: string; coins: number }[]> {
  const got: { id: string; coins: number }[] = [];
  const sender = new GiftReporter({ apiUrl: 'http://jbam.test/api', key: 'k', gifts: t.gifts, request: async (_, init) => { got.push(JSON.parse(String(init!.body))); return new Response('{}'); } });
  for (let n = 0; n < 100 && t.gifts.counts().waiting; n++) await new Promise(resolve => setImmediate(resolve));
  sender.close();
  return got.map(({ id, coins }) => ({ id, coins }));
}

describe('F06-03 sao lưu và khôi phục dữ liệu mùa', () => {
  it('F06-03 6 người, 8 trận, 16 biến động, 6 phần thưởng: bản khôi phục giữ đúng số và bảng mùa cũ, chốt và phát lại không nhân đôi', async () => {
    const file = join(dir, 'game.db'), copy = join(dir, 'copies', 'copy.db'), restored = join(dir, 'restored.db');
    const t = await start(file);
    for (const id of PEOPLE) rate(t.store, id, 'singles', 1500);
    for (let n = 0; n < 8; n++) t.play('m' + n, [PEOPLE[n % 6]], [PEOPLE[(n + 1) % 6]]);
    await t.close(1, 'S2');
    const before = numbers(t), board = (await t.call(1, 'GET', '/ranking?season=1&format=singles')).body;
    const coins = before.gifts.reduce((sum, g) => sum + Number(g.coins), 0);
    // While the server runs.
    const report = backup(file, copy);
    expect(report).toEqual({ ok: true, problems: [], members: 6, matches: 8, changes: 16, rewards: 6, coins, seasons: ['S2', 'Mùa 1 (đã chốt)'] });
    expect(() => backup(file, copy)).toThrow();

    copyFileSync(copy, restored);
    const r = await start(restored);
    expect(checkCopy(restored)).toEqual(report);
    expect(numbers(r)).toEqual(before);
    expect((await r.call(1, 'GET', '/ranking?season=1&format=singles')).body).toEqual(board);
    expect((await r.close(1, 'S3')).done).toBe(false);
    expect(numbers(r)).toEqual(before);
    // The sender of the restored copy names each reward as the original did, so Jbam pays it once.
    const paid = await pay(r);
    expect(paid).toHaveLength(6);
    expect(new Set(paid.map(g => g.id)).size).toBe(6);
    expect(await pay(t)).toEqual(paid);
    expect(await pay(r)).toEqual([]);
  });

  it('F06-03 tệp hỏng được báo; lệnh backup và check nói được gì không nằm trong tệp', async () => {
    const file = join(dir, 'tool.db'), said: string[] = [], say = (line: string) => { said.push(line); };
    const t = await start(file);
    t.play('m1', [1], [2]);
    expect(tool(['backup', join(dir, 'tool-copy.db')], { GAME_DB_FILE: file }, say)).toBe(0);
    expect(said.join('\n')).toContain('1 trận, 2 biến động điểm');
    expect(said.join('\n')).toContain('ví xu');
    const bad = join(dir, 'bad.db'), cut = join(dir, 'cut.db');
    writeFileSync(bad, 'không phải cơ sở dữ liệu');
    copyFileSync(join(dir, 'tool-copy.db'), cut); truncateSync(cut, 5000);
    for (const path of [bad, cut, join(dir, 'none.db')]) {
      expect(tool(['check', path], {}, say), path).toBe(1);
      expect(checkCopy(path).ok).toBe(false);
    }
    expect([tool(['backup'], {}, say), tool(['check'], {}, say), tool(['serve'], {}, say)]).toEqual([2, 2, 2]);
  });

  it('cơ sở dữ liệu chưa có bảng quà vẫn sao lưu được', () => {
    const file = join(dir, 'old.db'), store = new GameStore(file);
    new Ranked(store); store.close();
    expect(backup(file, join(dir, 'old-copy.db'))).toMatchObject({ ok: true, rewards: 0, coins: 0, seasons: ['Mùa 1'] });
  });
});

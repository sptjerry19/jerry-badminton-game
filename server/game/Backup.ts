import { closeSync, existsSync, fsyncSync, mkdirSync, openSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { GameStore } from './GameStore';

/** What a copy holds. `problems` is empty when it can be used. */
export interface CopyReport {
  ok: boolean; problems: string[];
  members: number; matches: number;
  /** Rows of the rating ledger, corrections included. */
  changes: number;
  /** Season rewards recorded for Jbam. */
  rewards: number;
  /** Coins of all gifts recorded for Jbam, sent or not. Wallets are Jbam's and are in no copy. */
  coins: number;
  /** Newest first. */
  seasons: string[];
}

/** Read a copy without changing it: SQLite's own check, lost links, and what is in it. Never throws. */
export function checkCopy(path: string): CopyReport {
  const report: CopyReport = { ok: false, problems: [], members: 0, matches: 0, changes: 0, rewards: 0, coins: 0, seasons: [] };
  let db: DatabaseSync | undefined;
  try {
    if (!existsSync(path)) throw new Error('không có tệp này');
    db = new DatabaseSync(path, { readOnly: true });
    const all = (text: string) => db!.prepare(text).all() as Record<string, unknown>[], number = (text: string) => Number(Object.values(all(text)[0])[0]);
    for (const { integrity_check: line } of all('PRAGMA integrity_check(20)')) if (line !== 'ok') report.problems.push(String(line));
    const lost = all('PRAGMA foreign_key_check').length;
    if (lost) report.problems.push(`${lost} dòng chỉ tới dữ liệu không còn`);
    // A table that its feature never made, such as `gifts` in a database from before it, counts nothing.
    const made = new Set(all("SELECT name FROM sqlite_master WHERE type = 'table'").map(t => t.name)), from = (table: string, sql: string) => made.has(table) ? number(sql) : 0;
    Object.assign(report, {
      members: number('SELECT count(*) FROM members'), matches: number('SELECT count(*) FROM matches'), changes: from('rating_changes', 'SELECT count(*) FROM rating_changes'),
      rewards: from('gifts', "SELECT count(*) FROM gifts WHERE key LIKE 'season:%'"), coins: from('gifts', 'SELECT coalesce(sum(coins), 0) FROM gifts'),
      seasons: made.has('seasons') ? all('SELECT label, state FROM seasons ORDER BY starts DESC, id DESC').map(s => s.label + (s.state === 'closed' ? ' (đã chốt)' : '')) : [],
    });
  } catch (error) { report.problems.push(error instanceof Error ? error.message : String(error)); } finally { db?.close(); }
  report.ok = !report.problems.length;
  return report;
}

/** Copy the game database to a new file, also while the server runs, and check the copy. Throws when `from` is not there or `to` is. */
export function backup(from: string, to: string): CopyReport {
  // Opening it would make an empty one.
  if (!existsSync(from)) throw new Error(`Không thấy cơ sở dữ liệu ${from}`);
  mkdirSync(dirname(to), { recursive: true });
  const store = new GameStore(from);
  try {
    // Names and purchases are in it. SQLite accepts a new file when it is empty.
    const made = openSync(to, 'wx', 0o600);
    store.backup(to);
    fsyncSync(made); closeSync(made);
  } finally { store.close(); }
  return checkCopy(to);
}

const USAGE = 'Cách dùng: node main.js backup [tệp mới] · node main.js check <tệp>';
/** The command line: `backup [file]` and `check <file>`. Returns the exit code: 0 good, 1 failed, 2 used wrongly. */
export function tool([command, path, ...more]: readonly string[], env: Readonly<Record<string, string | undefined>>, say: (line: string) => void, now = new Date()): number {
  const from = env.GAME_DB_FILE;
  if (more.length || command !== 'backup' && command !== 'check' || command === 'check' && !path) { say(USAGE); return 2; }
  if (command === 'backup' && !from) { say('GAME_DB_FILE chưa được đặt nên không biết phải sao lưu tệp nào.'); return 2; }
  const to = path ?? join(dirname(from!), 'backups', `game-${now.toISOString().slice(0, 19).replaceAll(':', '-')}.db`);
  let report: CopyReport;
  try { report = command === 'backup' ? backup(from!, to) : checkCopy(to); } catch (error) { say('Không sao lưu được: ' + (error instanceof Error ? error.message : String(error))); return 1; }
  say(command === 'backup' ? 'Đã tạo bản sao: ' + to : 'Bản sao: ' + to);
  if (!report.ok) { say('KHÔNG DÙNG ĐƯỢC:'); report.problems.forEach(problem => say('- ' + problem)); return 1; }
  say(`Dùng được. ${report.members} tài khoản, ${report.matches} trận, ${report.changes} biến động điểm, ${report.rewards} phần thưởng mùa, ${report.coins} xu đã ghi để chuyển cho Jbam. Mùa: ${report.seasons.join(', ') || 'chưa có'}.`);
  say('Không có trong tệp này: tài khoản, ví xu, XP và hộp thư (của Jbam); lịch sử trận (MATCH_HISTORY_FILE) và bản ghi xem lại (MATCH_REPLAY_DIR) là tệp riêng.');
  return 0;
}

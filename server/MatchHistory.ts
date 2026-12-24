import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { MatchResult } from '../src/net/MatchResult';
import type { HistoryMatch, HistoryPage } from '../src/online/history';

/** History tunables. */
export const historyConfig = {
  /** Matches per page: when the caller names no number, and at most. */
  pageSize: 20,
  maxPageSize: 50,
  /** Elo: the estimate before the first match, the most one match can move it, and the lead that means ten to one odds. */
  startSkill: 1500,
  skillStep: 32,
  skillScale: 400,
  /** Unsaved matches named in one warning. The newest are, so that each is named at least in the warning of its own match. */
  loggedIds: 20,
};
/** One line of the file. Names are as they were when the match ended. */
interface Entry { result: MatchResult; players: { id: number; name: string }[] }
type Log = (event: string, detail: Record<string, unknown>) => void;

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
/** What was read back is only used when everything shown or counted from it is there. */
function isEntry(value: any): value is Entry {
  const r = value?.result, ids = Array.isArray(r?.players) ? r.players.map((p: any) => p?.id) : [];
  return typeof r?.match === 'string' && ids.length === 2 && ids.every(Number.isSafeInteger) && ids[0] !== ids[1]
    && ['score', 'left', 'timeout', 'service'].includes(r.end) && (r.end === 'service' ? r.winner === null : ids.includes(r.winner))
    && r.players.every((p: any) => isCount(p.score) && isCount(p.smashKmh)) && isCount(r.longestRally) && isCount(r.seconds) && !Number.isNaN(Date.parse(r.endedAt))
    && Array.isArray(value.players) && value.players.every((p: any) => Number.isSafeInteger(p?.id) && typeof p.name === 'string');
}

/**
 * Finished online matches, kept in one append-only JSON Lines file. `match` is the unique key.
 * shortcut: every match is held in memory and the file has one writer, move to a database at some 100 000 matches or a second match server.
 */
export class MatchHistory {
  private readonly entries = new Map<string, Entry>();
  /** Matches of each account, oldest first. */
  private readonly byPlayer = new Map<number, Entry[]>();
  private readonly skills = new Map<number, number>();
  /** Matches the disk refused; they go out with the next match or `flush()`. */
  private unsaved: Entry[] = [];

  /** Read what is stored. Throws when an existing file cannot be read. Without a `file`, matches are kept in memory only. */
  constructor(private readonly file: string | null, private readonly log: Log = () => {}) {
    if (!file) return;
    let text = '', damaged = 0;
    try { text = readFileSync(file, 'utf8'); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      let entry: unknown;
      try { entry = JSON.parse(line); } catch { /* Counted below. */ }
      if (isEntry(entry)) this.keep(entry); else damaged++;
    }
    if (damaged) log('history-damaged', { lines: damaged });
  }
  get size(): number { return this.entries.size; }

  /** Store a finished match. The same record again changes nothing; other content under a known id is refused. Never throws for a full or failing disk. */
  add(result: MatchResult, players: readonly { id: number; name: string }[]): void {
    const entry: Entry = { result, players: players.map(({ id, name }) => ({ id, name })) };
    if (!this.keep(entry) || !this.file) return;
    this.unsaved.push(entry);
    this.flush();
  }
  /** Write what is not on disk yet. Call it before the process ends. Never throws. */
  flush(): void {
    if (!this.file || !this.unsaved.length) return;
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      // Each line brings its own line break in front, so it never continues one that a crash cut short.
      appendFileSync(this.file, this.unsaved.map(entry => '\n' + JSON.stringify(entry)).join(''), { mode: 0o600 });
      this.unsaved = [];
    } catch (error) { this.log('history-write-failed', { unsaved: this.unsaved.length, matches: this.unsaved.slice(-historyConfig.loggedIds).map(e => e.result.match), error: String(error) }); }
  }
  /** Matches of one account, newest first, and its totals. `before`: only older ones than this match. */
  page(userId: number, { before, limit = historyConfig.pageSize }: { before?: string; limit?: number } = {}): HistoryPage {
    const all = this.byPlayer.get(userId) ?? [], summary = { played: 0, won: 0, streak: 0, smashKmh: 0 };
    for (const { result } of all) {
      if (result.end === 'service') continue;
      const won = result.winner === userId;
      summary.played++; summary.won += Number(won); summary.streak = won ? summary.streak + 1 : 0;
      summary.smashKmh = Math.max(summary.smashKmh, result.players.find(p => p.id === userId)!.smashKmh);
    }
    // An id this account does not have gives nothing.
    const end = before === undefined ? all.length : Math.max(0, all.findIndex(e => e.result.match === before));
    const start = Math.max(0, end - Math.min(Math.max(Math.trunc(limit), 1), historyConfig.maxPageSize));
    return { summary, matches: all.slice(start, end).reverse().map(e => view(e, userId)), more: start > 0 };
  }
  /** When a match of this account ended; null for any other match, known or not. */
  endedAt(match: string, userId: number): string | null {
    const result = this.entries.get(match)?.result;
    return result?.players.some(p => p.id === userId) ? result.endedAt : null;
  }
  /** Hidden Elo estimate, for pairing strangers only: never show or send it. Null without a counted match. */
  skill(userId: number): number | null { return this.skills.get(userId) ?? null; }

  /** False when the match is known already. */
  private keep(entry: Entry): boolean {
    const { result } = entry, known = this.entries.get(result.match);
    if (known) {
      if (!isDeepStrictEqual(known.result, result)) this.log('history-conflict', { match: result.match });
      return false;
    }
    this.entries.set(result.match, entry);
    for (const { id } of result.players) {
      const list = this.byPlayer.get(id);
      if (list) list.push(entry); else this.byPlayer.set(id, [entry]);
    }
    if (result.end !== 'service') this.rate(result);
    return true;
  }
  private rate({ players: [a, b], winner }: MatchResult): void {
    const { startSkill, skillStep, skillScale } = historyConfig, of = (id: number) => this.skills.get(id) ?? startSkill;
    const change = skillStep * (Number(winner === a.id) - 1 / (1 + 10 ** ((of(b.id) - of(a.id)) / skillScale)));
    const next = [of(a.id) + change, of(b.id) - change];
    this.skills.set(a.id, next[0]); this.skills.set(b.id, next[1]);
  }
}

function view({ result, players }: Entry, userId: number): HistoryMatch {
  const own = result.players.find(p => p.id === userId)!, foe = result.players.find(p => p.id !== userId)!;
  return { match: result.match, outcome: result.end === 'service' ? 'cancelled' : result.winner === userId ? 'won' : 'lost', end: result.end,
    opponent: { id: foe.id, name: players.find(p => p.id === foe.id)?.name ?? `Người chơi ${foe.id}` }, score: [own.score, foe.score],
    longestRally: result.longestRally, smashKmh: own.smashKmh, seconds: result.seconds, endedAt: result.endedAt };
}

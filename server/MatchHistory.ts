import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { Side } from '../src/game/types';
import type { RoomFormat } from '../src/net/LobbyProtocol';
import type { MatchResult, MatchResultPlayer } from '../src/net/MatchResult';
import type { HistoryMatch, HistoryPage, HistoryPerson } from '../src/online/history';

/** History tunables. */
export const historyConfig = {
  /** Matches per page: when the caller names no number, and at most. */
  pageSize: 20,
  maxPageSize: 50,
  /** Elo: the estimate before the first match, the most one match can move it, and the lead that means ten to one odds. */
  startSkill: 1500,
  skillStep: 32,
  skillScale: 400,
  /** The most one match can move the strength of a bot account: it plays far more matches than a person. */
  botStep: 16,
  /** Unsaved matches named in one warning. The newest are, so that each is named at least in the warning of its own match. */
  loggedIds: 20,
};
/** One line of the file. Names are as they were when the match ended. */
interface Entry { result: MatchResult; players: { id: number; name: string }[] }
type Log = (event: string, detail: Record<string, unknown>) => void;
const formatOf = ({ players }: MatchResult): RoomFormat => players.length === 2 ? 'singles' : 'doubles';

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
/** What was read back, completed when it is from before `v: 2`; null unless everything shown or counted from it is there. */
function readEntry(value: any): Entry | null {
  const r = value?.result, seated: any[] = Array.isArray(r?.players) ? r.players : [];
  if (typeof r?.match !== 'string' || ![2, 4].includes(seated.length) || !['score', 'left', 'timeout', 'service'].includes(r.end)) return null;
  const players = seated.map(p => ({ ...p, seat: p?.seat ?? (p?.side === 'near' ? 's1' : 's2') })), accounts = players.filter(p => !p.bot).map(p => p.id);
  const won = r.won === undefined ? players.find(p => p.id === r.winner)?.side ?? null : r.won, distinct = (list: unknown[]) => new Set(list).size === list.length;
  const good = players.every(p => (p.bot ? p.id === 0 : Number.isSafeInteger(p.id) && p.id > 0) && ['s1', 's2', 's3', 's4'].includes(p.seat) && isCount(p.score) && isCount(p.smashKmh))
    && accounts.length > 0 && distinct(accounts) && distinct(players.map(p => p.seat)) && ['near', 'far'].every(side => players.filter(p => p.side === side).length === players.length / 2)
    && (r.end === 'service' ? won === null && r.winner === null : won === 'near' || won === 'far') && (players.length === 4 || r.end === 'service' || players.find(p => p.side === won).id === r.winner)
    && isCount(r.longestRally) && isCount(r.seconds) && !Number.isNaN(Date.parse(r.endedAt))
    && Array.isArray(value.players) && value.players.every((p: any) => Number.isSafeInteger(p?.id) && typeof p.name === 'string');
  return good ? { result: { ...r, won, players }, players: value.players } : null;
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
  /** Bot accounts only: strength now, and before each of their matches. */
  private readonly strengths: Record<RoomFormat, Map<number, number>> = { singles: new Map(), doubles: new Map() };
  private readonly earlier = new Map<string, ReadonlyMap<number, number>>();
  /** Matches the disk refused; they go out with the next match or `flush()`. */
  private unsaved: Entry[] = [];

  /**
   * Read what is stored. Throws when an existing file cannot be read. Without a `file`, matches are kept in memory only.
   * `startOf`: rating of a bot account before its first match, null for a person. In the matches bot accounts look like everybody else.
   */
  constructor(private readonly file: string | null, private readonly log: Log = () => {}, private readonly startOf: (id: number) => number | null = () => null) {
    if (!file) return;
    let text = '', damaged = 0;
    try { text = readFileSync(file, 'utf8'); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      let entry: Entry | null = null;
      try { entry = readEntry(JSON.parse(line)); } catch { /* Counted below. */ }
      if (entry) this.keep(entry); else damaged++;
    }
    if (damaged) log('history-damaged', { lines: damaged });
  }
  get size(): number { return this.entries.size; }
  /** Every match with the accounts that played it, in the order they were stored. */
  finished(): Iterable<Readonly<Entry>> { return this.entries.values(); }

  /** Store a finished match. The same record again changes nothing; other content under a known id is refused. Never throws for a full or failing disk. */
  add(result: MatchResult, players: readonly { id: number; name: string }[]): void {
    const entry: Entry = { result, players: players.filter(p => p.id > 0).map(({ id, name }) => ({ id, name })) };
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
      const own = result.players.find(p => p.id === userId)!, won = result.won === own.side;
      summary.played++; summary.won += Number(won); summary.streak = won ? summary.streak + 1 : 0;
      summary.smashKmh = Math.max(summary.smashKmh, own.smashKmh);
    }
    // An id this account does not have gives nothing.
    const end = before === undefined ? all.length : Math.max(0, all.findIndex(e => e.result.match === before));
    const start = Math.max(0, end - Math.min(Math.max(Math.trunc(limit), 1), historyConfig.maxPageSize));
    return { summary, matches: all.slice(start, end).reverse().map(e => view(e, userId)), more: start > 0 };
  }
  /** When a match of this account ended; null for any other match, known or not. */
  endedAt(match: string, userId: number): string | null {
    const result = this.entries.get(match)?.result;
    return result?.players.some(p => !p.bot && p.id === userId) ? result.endedAt : null;
  }
  /** Hidden Elo estimate, for pairing strangers only: never show or send it. Null without a counted match. */
  skill(userId: number): number | null { return this.skills.get(userId) ?? null; }
  /** How strong a bot account is in this format, or was before this match of its own. Like `skill`, never to be shown. */
  strength(bot: number, format: RoomFormat, before?: string): number {
    return (before === undefined ? undefined : this.earlier.get(before)?.get(bot)) ?? this.strengths[format].get(bot) ?? this.startOf(bot) ?? historyConfig.startSkill;
  }
  /** Matches won minus matches lost among the newest `count` that came of a queue. */
  form(userId: number, format: RoomFormat, count: number): number {
    return (this.byPlayer.get(userId) ?? []).filter(({ result: r }) => r.won !== null && (r.kind === 'quick' || r.kind === 'ranked') && formatOf(r) === format).slice(-count)
      .reduce((sum, { result }) => sum + (result.players.find(p => p.id === userId)!.side === result.won ? 1 : -1), 0);
  }
  /** The newest `count` of the accounts this one met, on either side, that `wanted` picks. */
  recent(userId: number, count: number, wanted: (id: number) => boolean): number[] {
    const met = new Set<number>(), all = this.byPlayer.get(userId) ?? [];
    for (let n = all.length - 1; n >= 0 && met.size < count; n--) for (const { id } of all[n].result.players) if (met.size < count && wanted(id)) met.add(id);
    return [...met];
  }

  /** False when the match is known already. */
  private keep(entry: Entry): boolean {
    const { result } = entry, known = this.entries.get(result.match);
    if (known) {
      if (!isDeepStrictEqual(known.result, result)) this.log('history-conflict', { match: result.match });
      return false;
    }
    this.entries.set(result.match, entry);
    for (const { id, bot } of result.players) {
      if (bot) continue;
      const list = this.byPlayer.get(id);
      if (list) list.push(entry); else this.byPlayer.set(id, [entry]);
    }
    if (result.end !== 'service') this.rate(result);
    return true;
  }
  /** A pair counts as the average of its two; a bot plays like a new account. */
  private rate(result: MatchResult): void {
    const { players, won } = result, { startSkill, skillStep, skillScale, botStep } = historyConfig, format = formatOf(result), isBot = (id: number) => this.startOf(id) !== null;
    const of = (id: number) => isBot(id) ? this.strength(id, format) : this.skills.get(id) ?? startSkill;
    const team = (side: Side) => { const own = players.filter(p => p.side === side); return own.reduce((sum, p) => sum + of(p.id), 0) / own.length; };
    const surprise = Number(won === 'near') - 1 / (1 + 10 ** ((team('far') - team('near')) / skillScale)), own = players.filter(p => !p.bot && isBot(p.id));
    if (own.length) this.earlier.set(result.match, new Map(own.map(p => [p.id, of(p.id)])));
    for (const { id, side, bot } of players) {
      if (bot) continue;
      const step = isBot(id) ? botStep : skillStep;
      (isBot(id) ? this.strengths[format] : this.skills).set(id, of(id) + (side === 'near' ? 1 : -1) * step * surprise);
    }
  }
}

function view({ result, players }: Entry, userId: number): HistoryMatch {
  const { won, gone } = result, own = result.players.find(p => p.id === userId)!, partner = result.players.find(p => p.side === own.side && p !== own), foes = result.players.filter(p => p.side !== own.side);
  const person = ({ id, bot }: MatchResultPlayer): HistoryPerson => ({ id, name: bot ? 'Máy' : players.find(p => p.id === id)?.name ?? `Người chơi ${id}` });
  return { match: result.match, outcome: won === null ? 'cancelled' : won === own.side ? 'won' : 'lost', end: result.end,
    ...(partner ? { partner: person(partner), opponents: foes.map(person), ...(partner.id === gone && { partnerLeft: true as const }) } : { opponent: person(foes[0]) }), score: [own.score, foes[0].score],
    longestRally: result.longestRally, smashKmh: own.smashKmh, seconds: result.seconds, endedAt: result.endedAt };
}

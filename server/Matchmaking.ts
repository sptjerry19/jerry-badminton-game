import type { RoomFormat } from '../src/net/LobbyProtocol';
import { rankingConfig, searchGap, teamRating } from '../src/ranking/Ranking';
import type { LobbyConfig } from './LobbyConfig';

/** What pairing needs to know of one person; null or absent is unknown. */
export interface Searcher {
  /** Estimated strength, or the rating in a ranked queue. */
  readonly skill: number | null;
  /** Null while the connection is lost. */
  readonly client: { readonly conn: { readonly pingMs?: number | null } } | null;
}
/** One person, or two who stay together, in one queue. */
export interface Entry {
  readonly members: readonly Searcher[];
  /** When the search began. */
  since: number;
}
/** What a queue asks of two sides. Their difference is `ping / pingUnit + skill / skillUnit`. */
export interface PairingRules {
  readonly pingUnit: number;
  readonly skillUnit: number;
  /** Nobody with a longer round trip, or without a known one, is paired; null when that does not matter. */
  readonly maxPingMs: number | null;
  /** Largest difference after the longest wait among them. */
  allowed(waitedMs: number): number;
  /** Strength of one side. */
  skill(skills: readonly (number | null)[]): number | null;
  /** Doubles: of the single people, and of the parties, only this many closest ones are combined. */
  readonly candidates: number;
}
/** How a ranked queue searches; replaced by tests only. */
export interface RankedSearch { readonly maxPingMs: number; /** Largest rating gap after this many seconds. */ gap(seconds: number): number }
export interface Pairing<T> { near: T[]; far: T[] }

const known = (n: number | null | undefined): n is number => n != null;

/** Casual play: ping and skill count alike, both may differ more the longer somebody waits, and in the end anybody fits. */
export function casualRules(limits: Pick<LobbyConfig, 'matchPingGapMs' | 'matchSkillGap' | 'matchAnyoneMs' | 'matchCandidates'>): PairingRules {
  return {
    pingUnit: limits.matchPingGapMs, skillUnit: limits.matchSkillGap, maxPingMs: null, candidates: limits.matchCandidates,
    allowed: waited => { const left = 1 - waited / limits.matchAnyoneMs; return left > 0 ? 1 / left : Infinity; },
    skill: skills => { const some = skills.filter(known); return some.length ? some.reduce((sum, n) => sum + n, 0) / some.length : null; },
  };
}

/**
 * Ranked play: ping comes first, as a limit that no wait lifts, and within it only the rating gap counts, up to its largest value.
 * So somebody above the limit, or further from everybody than the largest gap, is never paired; `slowest` finds the former, to tell them.
 */
export function rankedRules(format: RoomFormat, search: RankedSearch = { maxPingMs: rankingConfig.search.maxPingMs, gap: searchGap }, limits: Pick<LobbyConfig, 'matchCandidates'>): PairingRules {
  return {
    pingUnit: Infinity, skillUnit: 1, maxPingMs: search.maxPingMs, candidates: limits.matchCandidates, allowed: waited => search.gap(waited / 1000),
    skill: skills => skills.every(known) ? teamRating(format, skills.map(rating => { const rank = { rating, played: 0 }; return { singles: rank, doubles: rank }; })) : null,
  };
}

/** The member whose known ping keeps this entry from being paired; null when there is none. */
export function slowest<M extends Searcher>(members: readonly M[], maxPingMs: number): { member: M; pingMs: number } | null {
  let worst: { member: M; pingMs: number } | null = null;
  for (const member of members) {
    const pingMs = member.client?.conn.pingMs;
    if (known(pingMs) && pingMs > Math.max(maxPingMs, worst?.pingMs ?? 0)) worst = { member, pingMs };
  }
  return worst;
}

/** Whether everybody here is connected, and near enough for these rules. */
export function canPlay({ members }: Entry, { maxPingMs }: PairingRules): boolean {
  return members.every(({ client }) => client && (maxPingMs === null || known(client.conn.pingMs) && client.conn.pingMs <= maxPingMs));
}
/** Whether these two entries may be in one match by now, on whichever side, when it is not only for people. */
export function fits(a: Entry, b: Entry, now: number, rules: PairingRules): boolean {
  const [one, two] = [a, b].map(({ members }) => rules.skill(members.map(m => m.skill))), gap = known(one) && known(two) ? Math.abs(one - two) / rules.skillUnit : 0;
  return canPlay(a, rules) && canPlay(b, rules) && gap <= rules.allowed(now - Math.min(a.since, b.since));
}

/** One side of a possible match. Flat numbers, for with many waiting these are compared by the ten thousand: NaN and the empty range (min above max) are "unknown". */
interface Side<T> { readonly entries: readonly T[]; readonly skills: readonly (number | null)[]; readonly skill: number; readonly min: number; readonly max: number; /** Whether everybody's ping is known. */ readonly measured: boolean; gone: boolean }

/**
 * All matches that can be made now. `queue` is ordered by waiting time: the longest-waiting entry that fits somebody goes first and gets
 * the closest sides, so nobody is passed over for having waited. Doubles is any of 2+2, 2+1+1 and 1+1+1+1, never fewer than four people;
 * an entry is never split. The gap is the one between the two sides, not between the four people.
 */
export function pickMatches<T extends Entry>(queue: readonly T[], now: number, teamSize: 1 | 2, rules: PairingRules): Pairing<T>[] {
  const alone = (entry: T): Side<T> => {
    const pings = entry.members.map(m => m.client?.conn.pingMs).filter(known), skills = entry.members.map(m => m.skill);
    return { entries: [entry], skills, skill: rules.skill(skills) ?? NaN, min: Math.min(...pings), max: Math.max(...pings), measured: pings.length === skills.length, gone: false };
  };
  const together = (a: Side<T>, b: Side<T>): Side<T> => {
    const skills = [a.skills[0], b.skills[0]];
    return { entries: [a.entries[0], b.entries[0]], skills, skill: rules.skill(skills) ?? NaN, min: Math.min(a.min, b.min), max: Math.max(a.max, b.max), measured: a.measured && b.measured, gone: false };
  };
  const present = queue.filter(e => canPlay(e, rules)).map(alone);
  const found: Pairing<T>[] = [], size = (s: Side<T>) => s.skills.length;
  for (const [n, first] of present.entries()) {
    if (first.gone) continue;
    // Only the longest wait counts: if all had to widen, a player far from everybody would start over with every newcomer.
    const allowed = rules.allowed(now - first.entries[0].since);
    let own = [first], foes: Side<T>[];
    if (teamSize === 1) foes = closest(present, n + 1, 1, 1, s => distance(first, s, allowed, rules));
    else {
      // shortcut: only the closest entries are combined, so with many waiting a rare fit of far ones is missed for now; raise `matchCandidates` if waits show it.
      const near = (people: number) => closest(present, n + 1, people, rules.candidates, s => pingGap(first, s) / rules.pingUnit > allowed ? Infinity : distance(first, s, Infinity, rules));
      const singles = near(1);
      foes = near(2);
      for (let i = 0; i < singles.length; i++) for (let j = i + 1; j < singles.length; j++) foes.push(together(singles[i], singles[j]));
      if (size(first) < 2) own = foes.length ? singles.map(s => together(first, s)) : [];
    }
    let best: [Side<T>, Side<T>] | null = null, least = Infinity;
    for (const near of own) for (const far of foes) {
      const d = distance(near, far, allowed, rules);
      if (d < least && !far.entries.some(e => near.entries.includes(e))) { least = d; best = [near, far]; }
    }
    if (!best) continue;
    const [near, far] = best.map(s => [...s.entries]);
    found.push({ near, far });
    for (const s of present) if (near.includes(s.entries[0]) || far.includes(s.entries[0])) s.gone = true;
  }
  return found;
}

/** Spread of the known pings of both sides. */
const pingGap = <T>(a: Side<T>, b: Side<T>): number => Math.max(0, Math.max(a.max, b.max) - Math.min(a.min, b.min));

/** The smaller, the better; Infinity when it is more than allowed. What is unknown never blocks, but ranks like a whole gap, so somebody known to be close is preferred. */
function distance<T>(a: Side<T>, b: Side<T>, allowed: number, { pingUnit, skillUnit }: PairingRules): number {
  const ping = pingGap(a, b) / pingUnit, skill = Math.abs(a.skill - b.skill) / skillUnit, unknown = Number.isNaN(skill);
  return ping + (unknown ? 0 : skill) > allowed ? Infinity : (a.measured && b.measured ? ping : Math.max(1, ping)) + (unknown ? 1 : skill);
}

/** The `count` best entries of this many people from an index on, the longer wait first among equals; without those at Infinity. */
function closest<T>(list: readonly Side<T>[], from: number, people: number, count: number, rank: (s: Side<T>) => number): Side<T>[] {
  const best: Side<T>[] = [], ranks: number[] = [];
  for (let n = from; n < list.length; n++) {
    const s = list[n];
    if (s.gone || s.skills.length !== people) continue;
    const d = rank(s);
    if (d === Infinity || best.length === count && d >= ranks[count - 1]) continue;
    let at = best.length < count ? best.length : count - 1;
    for (; at && ranks[at - 1] > d; at--) { best[at] = best[at - 1]; ranks[at] = ranks[at - 1]; }
    best[at] = s; ranks[at] = d;
  }
  return best;
}

import type { RankedFormat } from '../ranking/Ranking';

/** Tournament tunables, shared by server and client. Prizes and times are trial values. */
export const tournamentConfig = {
  /** Entries of one tournament. Fewer than `min` cannot be locked. */
  places: { min: 4, max: 16 },
  name: { min: 3, max: 50 },
  /** Longest reason of a dispute, a decision or a cancellation. */
  reason: 200,
  /** Longest time registration can be open. */
  days: 60,
  /** How long both sides of a match have to check in; the organiser picks one. */
  checkInMinutes: [5, 10, 15, 30, 60, 1440] as readonly number[],
  /** After a match its sides may object so long. The next match and the prize wait for it. */
  disputeMinutes: 5,
  /** Most coins for each winner. Only operators can give any: a club could pay its own members otherwise. */
  maxPrize: 500,
  /** Tournaments of one club that are not over yet. */
  livePerClub: 2,
  /** Tournaments per page, and rows of the log that are sent. */
  page: 10, log: 200,
  /** How often the server looks for check-ins that ran out. */
  tickMs: 10_000,
  /** How long a mail about a tournament stays. */
  mailDays: 30,
};
/** `locked`: the entries are fixed, the first round opens when registration was to end. */
export type TournamentState = 'registration' | 'locked' | 'running' | 'finished' | 'cancelled';
/** Who can enter: single people (with a partner for doubles), clubs for their members, or both. */
export type Entrants = 'people' | 'clubs' | 'all';
export interface Person { id: number; name: string }
export interface ClubName { id: number; name: string }

export interface TournamentRow {
  id: number; name: string; format: RankedFormat; points: 11 | 21; places: number; entered: number;
  /** The club that holds it; null for one of the server's operators. */
  club: string | null;
  /** End of registration, milliseconds since 1970. */
  closes: number; prize: number; state: TournamentState;
  /** The caller is in it. */
  mine: boolean;
}
/** Answer of `GET /tournaments?page`. `host`: what the caller can create. */
export interface TournamentList { now: number; tournaments: TournamentRow[]; page: number; pages: number; host: { operator: boolean; club: ClubName | null } }

export interface TournamentEntry {
  id: number;
  /** From 1; null until the list is locked. */
  seed: number | null;
  people: Person[];
  /** The club that entered them. */
  club: string | null;
  /** Before the lock: somebody in it is not in that club any more. */
  left?: true;
}
/** One side of a match: who it is, whose winner it will be, or nobody because both sides of that match stayed away. */
export type Place = { seed: number } | { winnerOf: number } | { none: true };
/**
 * Why a match was decided. The first three are those of `MatchEnd`. `absent`: only the winner had checked in completely.
 * `both-absent`: nobody goes on. `no-rival`: nobody came out of the other side. `decision`: the organisers changed or set it.
 */
export type How = 'score' | 'left' | 'timeout' | 'absent' | 'both-absent' | 'no-rival' | 'decision';
export interface TournamentMatch {
  /** From 1; also its place in `matches`. */
  no: number;
  round: number;
  sides: [Place, Place];
  /** `waiting`: a side is not known yet. `check-in`: both are; they may check in. `playing`: all are there, the room is open. */
  state: 'waiting' | 'check-in' | 'playing' | 'done';
  /** Check-in ends just before this moment. Null until the time to object to the matches before is over. */
  deadline: number | null;
  /** Somebody objected to one of the matches before, so this one cannot begin. */
  held: boolean;
  /** Seed; null while undecided, and for `both-absent`. */
  winner: number | null;
  how: How | null;
  /** Points as played, in the order of `sides`; null without a played match. */
  score: [number, number] | null;
  dispute: 'open' | 'closed' | null;
  /** Only for its two sides and the organisers. */
  own?: {
    /** Accounts that checked in. */
    present: number[];
    /** The sides can object before this moment; null when they cannot. */
    disputeUntil: number | null;
    complaint: { by: string; reason: string; at: number } | null;
    /** Code of the room, only for who plays in it; null when the lobby has none free right now. */
    room?: string | null;
  };
}
export interface TournamentLog {
  at: number;
  /** Null for the server itself. */
  by: string | null;
  /** The match it is about. */
  no: number | null;
  what: 'created' | 'removed' | 'locked' | 'result' | 'absent' | 'both-absent' | 'no-rival' | 'late' | 'dispute' | 'decision' | 'finished' | 'cancelled';
  reason: string | null;
  /** Winning seed before and after. */
  before: number | null; after: number | null;
}
/** Answer of `GET /tournaments/:id` and of every change to one. */
export interface TournamentPage extends Omit<TournamentRow, 'entered' | 'mine'> {
  now: number; entrants: Entrants; checkInMinutes: number;
  entries: TournamentEntry[];
  /** Empty until the list is locked. In the order they can be played; the last one is the final. */
  matches: TournamentMatch[];
  /** Winning seed of a finished tournament; null when nobody came. */
  champion: number | null;
  me: { organiser: boolean; /** Entry id. */ entry: number | null; /** The club whose members the caller can enter here. */ club: ClubName | null };
  /** Newest last. All of it for the organisers, a side sees what is about its own matches. */
  log?: TournamentLog[];
}
/** Answer of `GET /tournaments/partners`: who the caller can enter doubles with. `friends`: false when Jbam could not be asked. */
export interface PartnerList { people: Person[]; friends: boolean }

import type { MatchEnd } from '../net/MatchResult';

/** Somebody in a match. A bot has id 0. */
export interface HistoryPerson { id: number; name: string }
/** One finished match as one of its players sees it. */
export interface HistoryMatch {
  /** UUID of the match, the same for all players. */
  match: string;
  /** `cancelled`: the server could not go on, so nobody won or lost. */
  outcome: 'won' | 'lost' | 'cancelled';
  end: MatchEnd;
  /** Singles only. */
  opponent?: HistoryPerson;
  /** Doubles only. */
  partner?: HistoryPerson; opponents?: HistoryPerson[];
  /** Doubles only: lost because the partner, not this player, left or timed out. */
  partnerLeft?: true;
  /** Own points first. */
  score: [own: number, opponent: number];
  longestRally: number;
  /** Own fastest smash in km/h; 0 without one. */
  smashKmh: number;
  seconds: number;
  /** ISO 8601. */
  endedAt: string;
  /** Until when the match can be watched again; absent when it cannot. */
  replay?: string;
}
/** Over all matches of an account; cancelled ones change nothing here. */
export interface HistorySummary { played: number; won: number; /** Matches won in a row up to now. */ streak: number; smashKmh: number }
/** Answer of `GET /badminton/matches`, newest match first. `more`: older ones follow, asked for with `before` = the last id. */
export interface HistoryPage { summary: HistorySummary; matches: HistoryMatch[]; more: boolean }
/** Answer of `GET /badminton/api/me`: the member as others see them, and their totals. */
export interface OnlineProfile { name: string; avatar: string | null; summary: HistorySummary }

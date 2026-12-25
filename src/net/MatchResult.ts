import type { CourtVisualId } from '../court/CourtRegistry';
import type { CharacterId, SeatId, Side } from '../game/types';

/**
 * How a match ended. `score`: somebody won the last point. `left`: a player chose to leave. `timeout`: a player
 * did not come back in time. `service`: the server could not go on, so nobody won or lost.
 */
export type MatchEnd = 'score' | 'left' | 'timeout' | 'service';
export interface MatchResultPlayer {
  /** Jbam account, as Jbam's own answer gave it; 0 for a bot. */
  id: number; seat: SeatId; side: Side; character: CharacterId;
  bot?: true;
  /** Points of this player's side. */
  score: number;
  /** Fastest smash in km/h; 0 without one. */
  smashKmh: number;
}
/** The one record a match leaves behind. Whoever stores it must treat `match` as unique, so sending it twice changes nothing. */
export interface MatchResult {
  /** 1: written before `won` and `seat` existed; the match history fills them in when it reads such a line. */
  v: 1 | 2;
  /** UUID of the match, the same for all players. */
  match: string;
  kind: 'private' | 'quick' | 'ranked' | 'club' | 'tournament';
  /** Matches of a reserved room only: the key it was reserved under. */
  event?: string;
  points: 11 | 21; court: CourtVisualId;
  end: MatchEnd;
  /** The side that won; null only for `service`. */
  won: Side | null;
  /** Account ids. `winner` is for singles only, see `matchOutcome`; `gone` names who left or timed out. */
  winner: number | null; gone: number | null;
  /** Two or four, half of them on each side. */
  players: MatchResultPlayer[];
  /** Hits of the longest finished rally, the service included. */
  longestRally: number;
  /** Seconds played; pauses for a lost connection do not count. */
  seconds: number;
  /** ISO 8601, by the match server's clock. */
  startedAt: string; endedAt: string;
}

/** What a result means for the accounts in it; bots are left out. After a cancelled match both lists are empty. */
export function matchOutcome({ won, players }: Pick<MatchResult, 'won' | 'players'>): { cancelled: boolean; won: number[]; lost: number[] } {
  const accounts = (winners: boolean) => won === null ? [] : players.filter(p => !p.bot && (p.side === won) === winners).map(p => p.id);
  return { cancelled: won === null, won: accounts(true), lost: accounts(false) };
}

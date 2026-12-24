import type { CourtVisualId } from '../court/CourtRegistry';
import type { CharacterId, Side } from '../game/types';

/**
 * How a match ended. `score`: somebody won the last point. `left`: a player chose to leave. `timeout`: a player
 * did not come back in time. `service`: the server could not go on, so nobody won or lost.
 */
export type MatchEnd = 'score' | 'left' | 'timeout' | 'service';
export interface MatchResultPlayer {
  /** Jbam account, as Jbam's own answer gave it. */
  id: number; side: Side; character: CharacterId;
  score: number;
  /** Fastest smash in km/h; 0 without one. */
  smashKmh: number;
}
/** The one record a match leaves behind. Whoever stores it must treat `match` as unique, so sending it twice changes nothing. */
export interface MatchResult {
  v: 1;
  /** UUID of the match, the same for both players. */
  match: string;
  kind: 'private' | 'quick';
  points: 11 | 21; court: CourtVisualId;
  end: MatchEnd;
  /** Account ids; `winner` is null only for `service`, `gone` names who left or timed out. */
  winner: number | null; gone: number | null;
  players: [MatchResultPlayer, MatchResultPlayer];
  /** Hits of the longest finished rally, the service included. */
  longestRally: number;
  /** Seconds played; pauses for a lost connection do not count. */
  seconds: number;
  /** ISO 8601, by the match server's clock. */
  startedAt: string; endedAt: string;
}

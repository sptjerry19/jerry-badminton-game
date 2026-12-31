import type { RankedFormat } from '../ranking/Ranking';

/** Longest name of a season. The longest note is `CHAT_MAX`. Times in this file are milliseconds since 1970 by the server's clock. */
export const SEASON_LABEL_MAX = 40;

/** Answer of `GET /operator/switches` and `PUT /operator/switches/ranked { open }`. */
export interface RankedSwitch {
  open: boolean;
  /** `RANKED=off` holds it closed, whatever an operator wants. */
  locked: boolean;
  /** The last change by an operator; null without one. */
  changed: { by: string; at: number } | null;
}

export interface SeasonRow {
  id: number; label: string; starts: number; ends: number | null; open: boolean;
  /** Places in each final table, or what they would be if the season were closed now. */
  places: Record<RankedFormat, number>;
  /** Rewards recorded for Jbam, and the coins in all of them together; for the open season as `places`. */
  rewards: number; coins: number;
}
/** Answer of `GET /operator/seasons`, newest first. `waiting`: finished matches not counted yet, which keep a season from closing. */
export interface SeasonList {
  seasons: SeasonRow[]; waiting: number;
  /** Mails and coins for Jbam that it has not taken: still waiting, and refused for good. `sending`: the sender is on. */
  gifts: { waiting: number; refused: number; sending: boolean };
}
/** Answer of `POST /operator/seasons/:id/close { next }`. `done`: false when the season had been closed before, and nothing was changed. */
export interface SeasonClosed extends SeasonList { done: boolean }

export interface RatedPlayer {
  id: number; name: string;
  /** What the match did to the rating. */
  before: number; change: number; after: number;
  /** The rating now. */
  rating: number;
  /** The compensating change. */
  undone: { before: number; change: number; after: number } | null;
}
/** Answer of `GET /operator/matches/:match`: a rated match with its correction, if there is one. */
export interface RatedMatch {
  match: string; format: RankedFormat; season: string; at: number;
  /** Its season is closed, so it stays as it is. */
  closed: boolean;
  players: RatedPlayer[];
  /** Matches of these players that were rated on top of this one, before it was undone. They keep their changes. */
  later: number;
  undone: { by: string; at: number; note: string } | null;
}
/** Answer of `POST /operator/matches/:match/undo { note }`. `done`: false when it had been undone before; `undone` tells who did. */
export interface MatchUndone extends RatedMatch { done: boolean }

/** `wait`: seconds in a queue. `fps`: median frame rate of one player in one online match. */
export const METRIC_KINDS = ['abandoned', 'complaint', 'suspicious', 'server-error', 'wait', 'fps'] as const;
export type MetricKind = (typeof METRIC_KINDS)[number];
/**
 * `id`: where it comes from. The match for `abandoned` and `suspicious`, match and account for `fps`, the number of the
 * report for `complaint`, `source` in the server's log for `server-error`.
 */
export interface MetricSource { id: string; at: number; value: number | null; detail: string | null }
/** `median`: only of what is measured, null without a sample. `sources`: the newest ones. */
export interface MetricRow { kind: string; /** Only of kinds that are not in `METRIC_KINDS`. */ label?: string; count: number; median: number | null; sources: MetricSource[] }
/** Answer of `GET /operator/metrics?season&minutes`; without them everything that is kept. */
export interface MetricPage { rows: MetricRow[]; /** Days a number is kept. */ days: number }

export const DEVICES = ['phone', 'tablet', 'desktop'] as const;
export type Device = (typeof DEVICES)[number];
/** Body of `POST /metrics/frames`, for every member: once for each online match they played. */
export interface FrameReport { match: string; fps: number; device: Device }

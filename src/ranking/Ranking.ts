import type { CourtVisualId } from '../court/CourtRegistry';
import type { Difficulty } from '../game/GameConfig';
import type { Side } from '../game/types';

/** Singles and doubles are rated apart: a match in one never touches the other. */
export type RankedFormat = 'singles' | 'doubles';

/** Every ranking tunable. The owner chose `tiers` and `placementFactor` on 2026-12-25; the rest are trial values until season one. */
export const rankingConfig = {
  /** Rating before the first match. */
  startRating: 1500,
  /** Elo: the most one match can move a rating (K), and the lead that means ten to one odds. */
  maxChange: 32,
  scale: 400,
  /** Valid matches of a season, per format, before the rating and tier are public. */
  placementMatches: 5,
  /** A player still in placement gains and loses this many times as much, so that five matches say more. The opponent does not. */
  placementFactor: 2,
  /** Highest first; a tier holds everybody from `from` up to the next one. The tier follows the rating at once, also downwards. */
  tiers: [
    { name: 'Huyền Thoại', from: 2000 },
    { name: 'Cao Thủ', from: 1875 },
    { name: 'Kim Cương', from: 1750 },
    { name: 'Bạch Kim', from: 1625 },
    { name: 'Vàng', from: 1475 },
    { name: 'Bạc', from: 1300 },
    { name: 'Đồng', from: -Infinity },
  ],
  /** Share of the distance from `startRating` that goes along into a new season. */
  seasonCarry: 0.5,
  /** Opponents may differ by `ratingGap`, and by as much again after every `widenSeconds` of waiting, up to `maxRatingGap`. */
  search: { ratingGap: 50, widenSeconds: 20, maxRatingGap: 400, maxPingMs: 100 },
  /** What all players of a queue share, whatever their own settings say. `aimAssist` is named after the difficulty that has it: 'normal' is without the extra help of 'easy'.
   * shortcut: only 'normal' works, as online clients predict their strokes without help and doubles gives people none; teach `OnlineMatch` and `HeadlessDoubles` before choosing another. */
  queues: {
    singles: { teamSize: 1, points: 21, aimAssist: 'normal', court: 'jerry-outdoor' },
    doubles: { teamSize: 2, points: 21, aimAssist: 'normal', court: 'jerry-outdoor' },
  } satisfies Record<RankedFormat, { teamSize: 1 | 2; points: 11 | 21; aimAssist: Difficulty; court: CourtVisualId }>,
};

/** One player in one format. Show `publicRank()`, never this rating: it counts for pairing before it is public. */
export interface FormatRank {
  rating: number;
  /** Valid matches this season. */
  played: number;
}
export type PlayerRank = Record<RankedFormat, FormatRank>;
export type RankedTeams = Record<Side, readonly PlayerRank[]>;
/** How a ranked match ended, by `MatchEnd`. `winner` won the last point; `gone` is the side of whoever left or timed out. */
export type RankedEnding = { end: 'score'; winner: Side } | { end: 'left' | 'timeout'; gone: Side } | { end: 'service' };
export interface RankedOutcome {
  /** Null when the match was cancelled. */
  winner: Side | null;
  /** What each member of the side gained or lost, in the order given. */
  change: Record<Side, number[]>;
  /** The players after the match, in the order given. */
  ranks: Record<Side, PlayerRank[]>;
}

const FORMATS = ['singles', 'doubles'] as const;
/** Nearest whole number; halves go away from zero, so gains and losses of the same size stay the same size. */
const roundAway = (value: number): number => Math.sign(value) * Math.round(Math.abs(value));

/** A player without a ranked match. */
export function newRank(): PlayerRank {
  const start = (): FormatRank => ({ rating: rankingConfig.startRating, played: 0 });
  return { singles: start(), doubles: start() };
}

/** Elo's chance, 0 to 1, that a side rated `lead` points above the other wins. */
export function winChance(lead: number): number { return 1 / (1 + 10 ** (-lead / rankingConfig.scale)); }

/** The rating a side is paired and scored by: the average of its members, also for a pair of friends. */
export function teamRating(format: RankedFormat, team: readonly PlayerRank[]): number {
  return team.reduce((sum, player) => sum + player[format].rating, 0) / team.length;
}

/**
 * Score one ranked match. Leaving and timing out lose it for the whole side; `service` cancels it and changes nothing.
 * The points of the match do not matter. The input is left as it was. Throws when a side is not complete.
 */
export function rateMatch(format: RankedFormat, teams: RankedTeams, ending: RankedEnding): RankedOutcome {
  const { teamSize } = rankingConfig.queues[format];
  if (teams.near.length !== teamSize || teams.far.length !== teamSize) throw new Error(`A ranked ${format} side has ${teamSize} player(s)`);
  if (ending.end === 'service') return { winner: null, change: { near: teams.near.map(() => 0), far: teams.far.map(() => 0) }, ranks: { near: [...teams.near], far: [...teams.far] } };
  const winner = ending.end === 'score' ? ending.winner : ending.gone === 'near' ? 'far' : 'near', loser = winner === 'near' ? 'far' : 'near';
  // Rounded once for both sides, so among placed players what one gains is exactly what the other loses.
  const gain = roundAway(rankingConfig.maxChange * (1 - winChance(teamRating(format, teams[winner]) - teamRating(format, teams[loser]))));
  const { placementMatches, placementFactor } = rankingConfig;
  const changes = (side: Side, base: number) => teams[side].map(player => base * (player[format].played < placementMatches ? placementFactor : 1));
  const change = { [winner]: changes(winner, gain), [loser]: changes(loser, 0 - gain) } as Record<Side, number[]>;
  const after = (side: Side) => teams[side].map((player, n) =>
    ({ ...player, [format]: { rating: player[format].rating + change[side][n], played: player[format].played + 1 } }));
  return { winner, change, ranks: { near: after('near'), far: after('far') } };
}

/** What others may see: null until placement is finished. */
export function publicRank({ rating, played }: FormatRank): { rating: number; tier: string } | null {
  return played < rankingConfig.placementMatches ? null : { rating, tier: rankingConfig.tiers.find(tier => rating >= tier.from)!.name };
}

/** A player's rank at the start of the next season: closer to the start rating, and placement begins again. Call it once per season. */
export function startSeason(rank: PlayerRank): PlayerRank {
  const { startRating, seasonCarry } = rankingConfig, next = newRank();
  for (const format of FORMATS) next[format].rating += roundAway((rank[format].rating - startRating) * seasonCarry);
  return next;
}

/** Largest difference in `teamRating` allowed after this many seconds in the queue. */
export function searchGap(waitedSeconds: number): number {
  const { ratingGap, widenSeconds, maxRatingGap } = rankingConfig.search;
  return Math.min(maxRatingGap, ratingGap * (1 + Math.floor(waitedSeconds / widenSeconds)));
}

import { mulberry32 } from '../core/rng';
import { newRank, rankingConfig, rateMatch, teamRating, winChance, type PlayerRank, type RankedFormat } from './Ranking';

/** A made-up player: `strength` decides who wins, on the rating's own scale, and is never shown to the ranking rules. */
export interface SimulatedPlayer { strength: number; rank: PlayerRank }

/**
 * Trial season on made-up data, not used by the game. Strengths are spread evenly from `weakest` to `strongest`.
 * Everybody plays once per round against people of about the same rating; `players` must fill whole matches.
 */
export function simulateSeason(format: RankedFormat, { seed, players, rounds, weakest, strongest }:
  { seed: number; players: number; rounds: number; weakest: number; strongest: number }): SimulatedPlayer[] {
  const rng = mulberry32(seed), size = rankingConfig.queues[format].teamSize;
  const all = Array.from({ length: players }, (_, n): SimulatedPlayer =>
    ({ strength: weakest + (strongest - weakest) * n / (players - 1), rank: newRank() }));
  const strength = (team: SimulatedPlayer[]) => team.reduce((sum, p) => sum + p.strength, 0) / team.length;
  for (let round = 0; round < rounds; round++) {
    const order = all.map(p => ({ p, at: teamRating(format, [p.rank]) + rng() * rankingConfig.search.ratingGap * 2 }))
      .sort((a, b) => a.at - b.at).map(({ p }) => p);
    for (let n = 0; n < order.length; n += size * 2) {
      // The best and the worst of four play together, so doubles teams are about even.
      const seats = order.slice(n, n + size * 2), near = size === 1 ? [seats[0]] : [seats[0], seats[3]], far = seats.filter(p => !near.includes(p));
      const winner = rng() < winChance(strength(near) - strength(far)) ? 'near' : 'far';
      const { ranks } = rateMatch(format, { near: near.map(p => p.rank), far: far.map(p => p.rank) }, { end: 'score', winner });
      near.forEach((p, i) => { p.rank = ranks.near[i]; });
      far.forEach((p, i) => { p.rank = ranks.far[i]; });
    }
  }
  return all;
}

/** Spearman's rank correlation of strength and rating: 1 is the true order, 0 is chance. Players come weakest first, as `simulateSeason` returns them. */
export function orderQuality(format: RankedFormat, players: readonly SimulatedPlayer[]): number {
  const byRating = [...players].sort((a, b) => a.rank[format].rating - b.rank[format].rating);
  const squares = players.reduce((sum, p, n) => sum + (byRating.indexOf(p) - n) ** 2, 0);
  return 1 - 6 * squares / (players.length * (players.length ** 2 - 1));
}

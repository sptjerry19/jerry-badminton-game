import type { BotLevel } from '../src/ai/Difficulty';

/** A way for bot accounts to play. `rating` is its strength before its first match, on the scale of the players' ratings. */
export interface RatedLevel extends BotLevel { readonly rating: number }

const level = (rating: number, style: RatedLevel['style'], reaction: number, speedMul: number, rallySigmaMs: number, smash: number, jumpSmash: number, dive: number, buildUp: number): RatedLevel =>
  ({ rating, style, rallySigmaMs, params: { reaction, speedMul, timingSigmaMs: rallySigmaMs * 1.8, scatterMul: 1, skills: { smash, jumpSmash, dive, buildUp } } });

/**
 * How the bot accounts of online matches play, the weakest first; an account names its level from 1. Level 2 plays about like Easy, 6 like Normal, and 10 beats Hard.
 * `scripts/measure-bots.mjs` proves the order: run it after a change here or in how bots play. The ratings are evenly spaced first guesses, for among
 * themselves the better bot wins nearly always and people are less regular; matches with people correct them, see `MatchHistory.strength`.
 * Kept out of `src/`, because what is there can be read in the page.
 */
export const botLevels: readonly RatedLevel[] = [
  level(900, 'easy', .27, .86, 36, .1, 0, 0, 2),
  level(1020, 'easy', .235, .90, 30, .25, 0, 0, 1),
  level(1140, 'easy', .225, .94, 26, .25, .1, .1, 1),
  level(1260, 'easy', .21, .98, 22, .25, .3, .2, 1),
  level(1380, 'normal', .24, .88, 26, .2, .2, .1, 1),
  level(1500, 'normal', .20, .96, 18, .3, .5, .35, 1),
  level(1620, 'normal', .18, 1, 15, .25, .65, .6, 1),
  // A later reaction suits this style: its first look at a shuttle is the least certain one.
  level(1740, 'hard', .12, .97, 13, .2, .5, .7, 0),
  level(1860, 'hard', .12, 1, 10, .15, .7, .9, 0),
  level(1980, 'hard', .09, 1, 6, .05, .95, 1, 0),
];

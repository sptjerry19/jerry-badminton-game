import { config, type Difficulty } from '../game/GameConfig';
/** Reaction, movement and shot tuning of a bot. */
export type BotParams = Readonly<{ reaction: number; speedMul: number; timingSigmaMs: number; scatterMul: number; patience?: number;
  skills: Readonly<{ smash: number; jumpSmash: number; dive: number; buildUp: number }> }>;
/** A bot between, below or above the three difficulties: it plays in the style of one of them with its own numbers. */
export interface BotLevel {
  readonly style: Difficulty;
  readonly params: BotParams;
  /** Spread of the timing error of a planned return, in milliseconds. */
  readonly rallySigmaMs: number;
}
/** How well a bot plays: one of the difficulties, or a level of its own. */
export type BotStrength = Difficulty | BotLevel;
/** The difficulty whose way of playing this bot has. */
export const botStyle = (s: BotStrength): Difficulty => typeof s === 'string' ? s : s.style;
/** The configured reaction, movement and shot tuning for a bot. */
export const difficultyParams = (s: BotStrength): BotParams => typeof s === 'string' ? config.bot[s] : s.params;
/** Seconds after which a bot of this strength may set off before it is sure of the shuttle; undefined when it waits. */
export const coarseReaction = (s: BotStrength): number | undefined => botStyle(s) === 'normal' ? config.bot.rallyAssist.coarseReaction : undefined;

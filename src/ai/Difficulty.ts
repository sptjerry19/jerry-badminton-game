import { config, type Difficulty } from '../game/GameConfig';
/** The configured reaction, movement and shot tuning for a bot. */
export const difficultyParams = (d: Difficulty) => config.bot[d];
export type BotParams = ReturnType<typeof difficultyParams>;

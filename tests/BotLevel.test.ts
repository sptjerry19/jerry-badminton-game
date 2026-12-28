import { describe, expect, it } from 'vitest';
import { botStyle, difficultyParams, type BotLevel, type BotStrength } from '../src/ai/Difficulty';
import { config } from '../src/game/GameConfig';
import { MatchRoster } from '../src/game/MatchRoster';
import type { Side } from '../src/game/types';
import { HeadlessSingles } from '../src/simulation/HeadlessSingles';
import { athlete } from './online/onlineTable';

/** The numbers of Normal as a level of its own. */
const LIKE_NORMAL: BotLevel = { style: 'normal', params: config.bot.normal, rallySigmaMs: config.bot.rallyAssist.settledTimingSigmaMs };
const SLOW: BotLevel = { style: 'easy', params: { ...config.bot.easy, speedMul: .3, reaction: .6 }, rallySigmaMs: 60 };
const TICKS = 120 * 40;

async function trace(bots?: Partial<Record<Side, BotStrength>>) {
  const match = await HeadlessSingles.create(await athlete(), { seed: 7, points: 11, difficulty: 'normal', autopilot: true, bots });
  match.start();
  const path: number[] = [];
  for (let n = 0; n < TICKS; n++) { match.step(1 / 120); if (n % 60 === 0) path.push(...match.shuttle.state.pos.toArray(), match.players.near.pos.x, match.players.far.pos.x); }
  return { path, score: { ...match.flow.rules.score } };
}

describe('bot levels', () => {
  it('names the style and the numbers of both kinds of strength', () => {
    expect(botStyle('hard')).toBe('hard'); expect(difficultyParams('hard')).toBe(config.bot.hard);
    expect(botStyle(SLOW)).toBe('easy'); expect(difficultyParams(SLOW).speedMul).toBe(.3);
  });
  it('plays exactly like Normal with the numbers of Normal', async () => {
    expect(await trace({ near: LIKE_NORMAL, far: LIKE_NORMAL })).toEqual(await trace());
  });
  it('sets each side apart', async () => {
    const weakNear = await trace({ near: SLOW }), weakFar = await trace({ far: SLOW });
    expect(weakNear.score.far).toBeGreaterThan(weakNear.score.near); expect(weakFar.score.near).toBeGreaterThan(weakFar.score.far);
  });
  it('does not give people the aim assist of Easy because their opponent is weak', async () => {
    const roster = new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: [
      { id: 's1', teamId: 'A', side: 'near', characterId: 'kai', displayName: 'A', inputSource: 'remote' },
      { id: 's2', teamId: 'B', side: 'far', characterId: 'mai', displayName: 'B', inputSource: 'bot' }] });
    const assisted = async (difficulty: 'easy' | 'normal') => {
      const match = await HeadlessSingles.create(await athlete(), { seed: 7, points: 11, difficulty, roster, bots: { far: SLOW } });
      const seen = new Set<boolean>(), { swing } = match.figures.near, update = swing.update as (...args: unknown[]) => unknown;
      (swing as { update: unknown }).update = (...args: unknown[]) => { for (const a of args) if (a && typeof a === 'object' && 'assist' in a) seen.add(Boolean(a.assist)); return update.apply(swing, args); };
      match.start(); for (let n = 0; n < 240; n++) match.step(1 / 120);
      return [...seen];
    };
    expect(await assisted('easy')).toEqual([true]); expect(await assisted('normal')).toEqual([false]);
  });
});

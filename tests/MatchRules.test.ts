import { describe, expect, it } from 'vitest';
import { MatchRules } from '../src/match/MatchRules';

describe('MatchRules', () => {
  it('uses diagonal boxes and gives the winner the serve', () => {
    const m = new MatchRules(21);
    expect(m.serviceCourt()).toBe('right');
    expect(m.receiverBox()).toEqual({ minX: -2.59, maxX: 0, minZ: -6.70, maxZ: -1.98 });
    expect(m.serverBox()).toEqual({ minX: 0, maxX: 2.59, minZ: 1.98, maxZ: 6.70 });
    m.awardRally('near');
    expect(m.serviceCourt()).toBe('left');
    m.awardRally('far');
    expect(m.server).toBe('far');
    expect(m.serviceCourt()).toBe('left');
    expect(m.receiverBox()).toEqual({ minX: -2.59, maxX: 0, minZ: 1.98, maxZ: 6.70 });
    expect(new MatchRules(11, 'far').server).toBe('far');
  });

  it.each([
    [21, 21, 19, 'near'], [21, 21, 20, null], [21, 22, 20, 'near'],
    [21, 29, 30, 'far'], [11, 11, 9, 'near'], [11, 14, 15, 'far'],
  ] as const)('adjudicates game to %d at %d:%d', (target, near, far, winner) => {
    const m = new MatchRules(target);
    Object.assign(m.score, { near, far });
    expect(m.winner()).toBe(winner);
  });

  it('announces the first game-to-21 interval once only', () => {
    const m = new MatchRules(21);
    const short = new MatchRules(11);
    for (let i = 0; i < 10; i++) { m.awardRally('far'); short.awardRally('far'); }
    expect(m.intervalDue()).toBe(false);
    m.awardRally('far'); short.awardRally('far');
    expect(m.intervalDue()).toBe(true);
    expect(m.intervalDue()).toBe(false);
    expect(short.intervalDue()).toBe(false);
    for (let i = 0; i < 11; i++) m.awardRally('near');
    expect(m.intervalDue()).toBe(false);
  });
});

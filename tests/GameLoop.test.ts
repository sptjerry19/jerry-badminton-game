import { describe, it, expect } from 'vitest';
import { GameLoop } from '../src/game/GameLoop';
const mk = (counter: { n: number }) => new GameLoop({
  fixedDt: () => 1 / 120, maxFrameDt: () => 0.25,
  step: () => { counter.n++; }, render: () => {},
});
describe('GameLoop', () => {
  it('runs 2 fixed steps for one 60 Hz frame', () => {
    const c = { n: 0 }; mk(c).advance(1 / 60); expect(c.n).toBe(2);
  });
  it('accumulates partial frames at 144 Hz', () => {
    const c = { n: 0 }; const l = mk(c);
    for (let i = 0; i < 10; i++) l.advance(1 / 144);
    expect(c.n).toBe(8);
    expect(l.alpha).toBeCloseTo(1 / 3, 2);
  });
  it('clamps a 2 s stall to maxFrameDt', () => {
    const c = { n: 0 }; mk(c).advance(2.0); expect(c.n).toBe(30);
  });
  it('alpha always in [0, 1)', () => {
    const c = { n: 0 }; const l = mk(c);
    for (const dt of [0.001, 0.016, 0.0333, 0.25]) { l.advance(dt); expect(l.alpha).toBeGreaterThanOrEqual(0); expect(l.alpha).toBeLessThan(1); }
  });
  it('timeScale 0.3 turns 0.1 s into 3 steps', () => {
    const c = { n: 0 }; const l = mk(c); l.timeScale = 0.3;
    expect(l.timeScale).toBe(0.3);
    expect(l.advance(0.1)).toBe(3);
    expect(c.n).toBe(3);
  });
  it('timeScale defaults to 1', () => { expect(mk({ n: 0 }).timeScale).toBe(1); });
});

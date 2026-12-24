import { describe, it, expect } from 'vitest';
import { config } from '../src/game/GameConfig';
import { Stamina } from '../src/player/Stamina';

describe('Stamina', () => {
  it('2 s of sprinting costs 36', () => {
    const s = new Stamina();
    for (let i = 0; i < 240; i++) s.drain(18, 1 / 120);
    expect(s.value).toBeCloseTo(64, 3);
  });
  it('regen starts after 1.2 s at 8/s', () => {
    const s = new Stamina();
    s.value = 50; s.drain(18, 1 / 120); const v0 = s.value;
    for (let i = 0; i < 132; i++) s.update(1 / 120); // 1.1 s: still waiting
    expect(s.value).toBeCloseTo(v0, 6);
    for (let i = 0; i < 12 + 120; i++) s.update(1 / 120); // 0.1 s more to clear delay, then 1 s regen
    expect(s.value - v0).toBeCloseTo(8 * 1.0, 0);
  });
  it('a full bar allows two dives in a row; the next one has to wait', () => {
    const s = new Stamina(), dive = config.stamina.dive;
    expect([s.spend(dive), s.spend(dive), s.spend(dive)]).toEqual([true, true, false]);
    s.value = 0;
    for (let i = 0; i < 480; i++) s.update(1 / 120); // 4 s from empty is still not enough
    expect(s.spend(dive)).toBe(false);
  });
  it('never exceeds max', () => {
    const s = new Stamina(); s.value = 99;
    for (let i = 0; i < 600; i++) s.update(1 / 120);
    expect(s.value).toBe(100);
  });
  it('spend fails with 30 left for a 35 cost and flashes', () => {
    const s = new Stamina(); s.value = 30;
    expect(s.spend(35)).toBe(false);
    expect(s.value).toBe(30);
    expect(s.flashT).toBeGreaterThan(0);
    expect(s.spend(15)).toBe(true);
    expect(s.value).toBe(15);
  });
  it('drain returns false when empty', () => {
    const s = new Stamina(); s.value = 0.1;
    expect(s.drain(18, 1 / 120)).toBe(true);
    expect(s.drain(18, 1 / 120)).toBe(false);
    expect(s.value).toBe(0);
  });
});

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { config } from '../src/game/GameConfig';
import { dragK, shuttleAccel, integrateShuttle, simulateUntil, predictLanding, type ShuttleState } from '../src/shuttle/ShuttlePhysics';

const p = config.shuttle;
const mk = (pos: number[], vel: number[]): ShuttleState => ({ pos: new THREE.Vector3(...pos), vel: new THREE.Vector3(...vel) });

describe('ShuttlePhysics', () => {
  it('dragK = g / vt²', () => { expect(dragK(p)).toBeCloseTo(9.81 / 6.8 ** 2, 8); });
  it('accel at rest is gravity only', () => {
    const a = shuttleAccel(mk([0, 1, 0], [0, 0, 0]), p, new THREE.Vector3());
    expect(a.y).toBeCloseTo(-9.81, 6); expect(a.x).toBeCloseTo(0, 9);
  });
  it('free fall from rest for 4 s reaches terminal velocity 6.8 ± 0.1', () => {
    const s = mk([0, 500, 0], [0, 0, 0]);
    for (let i = 0; i < 480; i++) integrateShuttle(s, p, 1 / 120);
    expect(Math.abs(s.vel.y)).toBeGreaterThan(6.7); expect(Math.abs(s.vel.y)).toBeLessThan(6.9);
  });
  it('horizontal 52 m/s drops below 15 m/s within 0.5 s', () => {
    const s = mk([0, 5, 0], [52, 0, 0]);
    for (let i = 0; i < 60; i++) integrateShuttle(s, p, 1 / 120);
    expect(s.vel.length()).toBeLessThan(15);
  });
  it('predictLanding matches simulateUntil within 1 cm', () => {
    const s = mk([0, 2.5, 4], [1, 9, -14]);
    const land = predictLanding(s, p)!;
    const sim = simulateUntil(s, p, (pos) => pos.y <= p.corkRadius)!;
    expect(land).not.toBeNull(); expect(sim).not.toBeNull();
    expect(land.pos.distanceTo(new THREE.Vector3(sim.pos.x, p.corkRadius, sim.pos.z))).toBeLessThan(0.01);
    expect(s.pos.y).toBe(2.5); // inputs untouched
  });
  it('predictLanding returns null when it never lands in time', () => {
    expect(predictLanding(mk([0, 5000, 0], [0, 0, 0]), p)).toBeNull();
  });
});

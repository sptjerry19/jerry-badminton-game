import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { config } from '../src/game/GameConfig';
import { integrateShuttle, predictLanding, type ShuttleState } from '../src/shuttle/ShuttlePhysics';
import { solveByApex, solveBySpeed, clampTargetDistance } from '../src/shots/ShotSolver';

const p = config.shuttle;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Simulates and returns landing point, apex height and height when crossing z = 0. */
function fly(from: THREE.Vector3, vel: THREE.Vector3) {
  const s: ShuttleState = { pos: from.clone(), vel: vel.clone() };
  const land = predictLanding(s, p)!;
  let apex = from.y, netY = NaN;
  for (let i = 0; i < 1200; i++) {
    const prev = s.pos.clone();
    integrateShuttle(s, p, 1 / 120);
    apex = Math.max(apex, s.pos.y);
    if (Number.isNaN(netY) && prev.z > 0 && s.pos.z <= 0) netY = prev.y + (s.pos.y - prev.y) * (prev.z / (prev.z - s.pos.z));
    if (s.pos.y <= p.corkRadius) break;
  }
  return { land, apex, netY };
}

describe('solveByApex', () => {
  it('lands on target and peaks at apexY', () => {
    const from = V(0, 1.6, 4), to = V(1, 0, -5.5);
    const v = solveByApex(from, to, 6.0, p, new THREE.Vector3());
    const r = fly(from, v);
    const err = Math.hypot(r.land.pos.x - to.x, r.land.pos.z - to.z);
    console.log('apex test: err', err.toFixed(3), 'apex', r.apex.toFixed(3));
    expect(err).toBeLessThan(0.3);
    expect(Math.abs(r.apex - 6.0)).toBeLessThan(0.15);
  });
  it('handles a short drop with low apex', () => {
    const from = V(0.5, 1.2, 1.5), to = V(0, 0, -1.2);
    const v = solveByApex(from, to, 1.9, p, new THREE.Vector3());
    const r = fly(from, v);
    expect(Math.hypot(r.land.pos.x - to.x, r.land.pos.z - to.z)).toBeLessThan(0.3);
  });
});

describe('solveBySpeed', () => {
  it('jump smash lands near target, descends, clears the net', () => {
    const from = V(0, 2.7, 3), to = V(0, 0, -3.5);
    const { vel } = solveBySpeed(from, to, 52, -45, -3, p, new THREE.Vector3());
    const r = fly(from, vel);
    const err = Math.hypot(r.land.pos.x - to.x, r.land.pos.z - to.z);
    console.log('smash: err', err.toFixed(3), 'vy', vel.y.toFixed(2), 'netY', r.netY.toFixed(3));
    expect(vel.y).toBeLessThan(0);
    expect(err).toBeLessThan(0.3);
    expect(r.netY).toBeGreaterThan(1.524);
  });
  it('out-of-range smash is clamped and never goes up', () => {
    const from = V(0, 2.7, 6), to = V(0, 0, -6.6);
    const res = solveBySpeed(from, to, 52, -45, -3, p, new THREE.Vector3());
    console.log('far smash: clamped', res.clamped, 'vy', res.vel.y.toFixed(2));
    expect(res.vel.y).toBeLessThanOrEqual(0);
  });
  it('half smash 30 m/s lands within 0.5 m of a reachable target', () => {
    // Brief's target (0,0,-6) is 10 m away; at 30 m/s drag caps range at ~9.06 m (θ=+8°), so use 8.5 m.
    const from = V(0, 1.62, 4), to = V(0, 0, -4.5);
    const { vel, clamped } = solveBySpeed(from, to, 30, -15, 8, p, new THREE.Vector3());
    const r = fly(from, vel);
    const err = Math.hypot(r.land.pos.x - to.x, r.land.pos.z - to.z);
    console.log('half smash: err', err.toFixed(3), 'clamped', clamped);
    expect(clamped).toBe(false);
    expect(err).toBeLessThan(0.5);
  });
  it('half smash toward the brief target (0,0,-6) is out of reach: clamped at +8°, lands short', () => {
    const from = V(0, 1.62, 4), to = V(0, 0, -6);
    const { vel, clamped } = solveBySpeed(from, to, 30, -15, 8, p, new THREE.Vector3());
    const r = fly(from, vel);
    console.log('half smash far: clamped', clamped, 'err', Math.hypot(r.land.pos.x, r.land.pos.z - to.z).toFixed(3));
    expect(clamped).toBe(true);
    expect(Math.atan2(vel.y, Math.hypot(vel.x, vel.z)) * 180 / Math.PI).toBeCloseTo(8, 3);
    expect(r.land.pos.z).toBeLessThan(0); // still crosses to the far side
  });
});

describe('clampTargetDistance', () => {
  it('clamps along aim direction', () => {
    const r = clampTargetDistance(V(0, 1, 3), V(0, 0, -5), 0, 2.6, new THREE.Vector3());
    expect(r.x).toBeCloseTo(0); expect(r.z).toBeCloseTo(-2.6);
  });
  it('leaves near targets alone and keeps direction', () => {
    const r = clampTargetDistance(V(1, 1, 3), V(-1, 0, -5), 0, 2.6, new THREE.Vector3());
    expect(r.z).toBeCloseTo(-2.6);
    expect(r.x).toBeCloseTo(1 + (-2) * (3 + 2.6) / 8);
    const s = clampTargetDistance(V(0, 1, 3), V(0.5, 0, -1), 0, 2.6, new THREE.Vector3());
    expect(s.z).toBeCloseTo(-1); expect(s.x).toBeCloseTo(0.5);
  });
});

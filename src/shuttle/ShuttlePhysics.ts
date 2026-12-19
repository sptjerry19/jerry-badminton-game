import * as THREE from 'three';
import type { GameConfig } from '../game/GameConfig';

export type ShuttleCfg = GameConfig['shuttle'];
export interface ShuttleState { pos: THREE.Vector3; vel: THREE.Vector3 }

/** Quadratic drag coefficient chosen so free fall tops out at terminalVelocity. */
export const dragK = (p: ShuttleCfg): number => p.gravity / (p.terminalVelocity * p.terminalVelocity);

/** out = (0, −g, 0) − k·|v|·v. Gravity is added exactly once, here. */
export function shuttleAccel(s: ShuttleState, p: ShuttleCfg, out: THREE.Vector3): THREE.Vector3 {
  const k = dragK(p) * s.vel.length();
  return out.set(-k * s.vel.x, -p.gravity - k * s.vel.y, -k * s.vel.z);
}

const _a = new THREE.Vector3(), _v1 = new THREE.Vector3();

/** Trapezoidal integration (exact for constant acceleration). */
export function integrateShuttle(s: ShuttleState, p: ShuttleCfg, dt: number): void {
  shuttleAccel(s, p, _a);
  _v1.copy(s.vel).addScaledVector(_a, dt);
  s.pos.addScaledVector(s.vel, dt * 0.5).addScaledVector(_v1, dt * 0.5);
  s.vel.copy(_v1);
}

/** Runs on a copy; returns the state when `stop` first returns true, or null if not within maxT. */
export function simulateUntil(
  s: ShuttleState, p: ShuttleCfg, stop: (pos: THREE.Vector3, vel: THREE.Vector3, t: number) => boolean,
  maxT = 6, dt = 1 / 120,
): { pos: THREE.Vector3; vel: THREE.Vector3; t: number } | null {
  const m: ShuttleState = { pos: s.pos.clone(), vel: s.vel.clone() };
  if (stop(m.pos, m.vel, 0)) return { pos: m.pos, vel: m.vel, t: 0 };
  const n = Math.ceil(maxT / dt - 1e-9);
  for (let i = 1; i <= n; i++) {
    integrateShuttle(m, p, dt);
    if (stop(m.pos, m.vel, i * dt)) return { pos: m.pos, vel: m.vel, t: i * dt };
  }
  return null;
}

/** Where the cork reaches the floor (pos.y ≤ corkRadius), interpolated inside the final step. */
export function predictLanding(s: ShuttleState, p: ShuttleCfg, maxT = 6): { pos: THREE.Vector3; t: number } | null {
  const m: ShuttleState = { pos: s.pos.clone(), vel: s.vel.clone() };
  const dt = 1 / 120, floor = p.corkRadius;
  if (m.pos.y <= floor) return { pos: m.pos, t: 0 };
  const n = Math.ceil(maxT / dt - 1e-9);
  for (let i = 0; i < n; i++) {
    const prev = m.pos.clone();
    integrateShuttle(m, p, dt);
    if (m.pos.y <= floor) {
      const f = (prev.y - floor) / (prev.y - m.pos.y);
      const pos = new THREE.Vector3().lerpVectors(prev, m.pos, f); pos.y = floor;
      return { pos, t: (i + f) * dt };
    }
  }
  return null;
}

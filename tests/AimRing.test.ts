import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { computeAimPoint } from '../src/camera/AimRing';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const aim = (pos: THREE.Vector3, dir: THREE.Vector3, side: 'near' | 'far' = 'near') =>
  computeAimPoint(pos, dir.clone().normalize(), side, new THREE.Vector3());

describe('computeAimPoint', () => {
  it('uses the floor intersection when it is in range and on the opponent side', () => {
    const p = aim(V(0, 6, 8), V(0, -0.5, -1)); // hits y=0 at z = 8 − 12 = −4
    expect(p.x).toBeCloseTo(0, 6); expect(p.y).toBe(0); expect(p.z).toBeCloseTo(-4, 6);
  });
  it('the (0,2,8)/(0,−0.5,−1) look is the exact intersection z=4, which is the far player\'s opponent side', () => {
    expect(aim(V(0, 2, 8), V(0, -0.5, -1), 'far').z).toBeCloseTo(4, 6);
    expect(aim(V(0, 2, 8), V(0, -0.5, -1), 'near').z).toBeCloseTo(-0.5, 6); // own side → pushed over the net
  });
  it('looking at the sky: point aimMaxDist ahead along the yaw', () => {
    const p = aim(V(0, 2, 8), V(0, 0.8, -0.6));
    expect(p.z).toBeCloseTo(8 - 22, 4); expect(p.y).toBe(0);
  });
  it('looking backwards → net margin', () => {
    expect(aim(V(0, 2, 8), V(0, -0.3, 1)).z).toBeCloseTo(-0.5, 6);
  });
  it('looking straight down → net margin; straight up finite', () => {
    expect(aim(V(0, 2, 8), V(0, -1, 0)).z).toBeCloseTo(-0.5, 6);
    const up = aim(V(0, 2, 8), V(0, 1, 0));
    expect(Number.isFinite(up.x) && Number.isFinite(up.z)).toBe(true);
    expect(up.z).toBeLessThanOrEqual(-0.5);
  });
  it('keeps x when pushing over the net; far side is mirrored', () => {
    expect(aim(V(2, 2, 8), V(0, -0.3, 1)).x).toBeCloseTo(2, 6);
    expect(aim(V(0, 2, -8), V(0, -0.3, -1), 'far').z).toBeCloseTo(0.5, 6);
    expect(aim(V(0, 2, -8), V(0, 0.8, 0.6), 'far').z).toBeCloseTo(-8 + 22, 4);
  });
  it('is never NaN, for a sweep of directions', () => {
    for (let yaw = -3; yaw <= 3; yaw += 0.5) for (let pitch = -1.57; pitch <= 1.57; pitch += 0.2) {
      const d = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      for (const side of ['near', 'far'] as const) {
        const p = aim(V(1, 2, side === 'near' ? 8 : -8), d, side);
        expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)).toBe(true);
        expect(Math.abs(p.z)).toBeGreaterThanOrEqual(0.5 - 1e-9);
      }
    }
  });
});

import * as THREE from 'three';
import { config } from '../game/GameConfig';
import { integrateShuttle, type ShuttleCfg, type ShuttleState } from '../shuttle/ShuttlePhysics';

const _sim: ShuttleState = { pos: new THREE.Vector3(), vel: new THREE.Vector3() };
let _apex = 0;
const DT = 1 / 120;

/**
 * Simulates from `from` with velocity `v` until the cork descends through height y.
 * Returns the horizontal distance travelled along (ux, uz), or NaN if it never lands. Sets _apex.
 */
function simulateRange(from: THREE.Vector3, v: THREE.Vector3, y: number, p: ShuttleCfg, ux: number, uz: number): number {
  _sim.pos.copy(from); _sim.vel.copy(v); _apex = from.y;
  for (let i = 0; i < 960; i++) {
    const prevY = _sim.pos.y, px = _sim.pos.x, pz = _sim.pos.z;
    integrateShuttle(_sim, p, DT);
    if (_sim.pos.y > _apex) _apex = _sim.pos.y;
    if (_sim.vel.y < 0 && prevY > y && _sim.pos.y <= y) {
      const f = (prevY - y) / (prevY - _sim.pos.y);
      return (px + (_sim.pos.x - px) * f - from.x) * ux + (pz + (_sim.pos.z - pz) * f - from.z) * uz;
    }
    if (_sim.pos.y < -2) break;
  }
  return NaN;
}

/**
 * Launch velocity from `from` that peaks at `apexY` and lands at `to`, with real shuttle drag.
 * Starts from the drag-free parabola, then a secant search on a horizontal-speed multiplier
 * hits the target while the vertical speed is rescaled so the arc really peaks at apexY.
 */
export function solveByApex(from: THREE.Vector3, to: THREE.Vector3, apexY: number, p: ShuttleCfg, out: THREE.Vector3,
  info?: { clamped: boolean }): THREE.Vector3 {
  if (info) info.clamped = false;
  const g = p.gravity, landY = Math.max(to.y, p.corkRadius);
  const wantApex = Math.max(apexY, from.y + 0.05, landY + 0.05);
  const vy0 = Math.sqrt(2 * g * (wantApex - from.y));
  const t0 = vy0 / g + Math.sqrt((2 * (wantApex - landY)) / g);
  const dx = to.x - from.x, dz = to.z - from.z, dist = Math.hypot(dx, dz);
  if (dist < 1e-4) return out.set(0, vy0, 0);
  const ux = dx / dist, uz = dz / dist, vx0 = dx / t0, vz0 = dz / t0;
  // Absolute cap on horizontal launch speed keeps the search where the drag model is physical and monotonic.
  const kMax = Math.max(1, config.shots.maxLaunchSpeed / Math.hypot(vx0, vz0));
  const v = new THREE.Vector3();
  let vy = vy0, k = 1;

  const solveK = (vyNow: number, kStart: number): number => {
    const err = (kk: number) => { v.set(vx0 * kk, vyNow, vz0 * kk); return simulateRange(from, v, landY, p, ux, uz) - dist; };
    let k0 = kStart, e0 = err(k0);
    if (Number.isNaN(e0)) return kStart;
    let k1 = Math.min(kMax, kStart * (1 + Math.min(0.5, Math.max(-0.5, -e0 / dist)))), e1 = err(k1);
    for (let i = 0; i < 10 && !Number.isNaN(e1) && Math.abs(e1) > 0.02; i++) {
      const denom = e1 - e0;
      if (Math.abs(denom) < 1e-9) break;
      const k2 = k1 - (e1 * (k1 - k0)) / denom;
      k0 = k1; e0 = e1; k1 = Math.min(kMax, Math.max(0.3, k2)); e1 = err(k1);
    }
    return Number.isNaN(e1) ? kStart : k1;
  };

  let solved = false;   // true when k was solved for the current vy and its apex is within tolerance
  for (let outer = 0; outer < 8; outer++) {
    k = solveK(vy, k);
    v.set(vx0 * k, vy, vz0 * k); simulateRange(from, v, landY, p, ux, uz);
    const rise = _apex - from.y;
    if (!(rise > 0.01)) { solved = true; break; }
    const f = Math.sqrt((wantApex - from.y) / rise);
    if (Math.abs(f - 1) < 0.008) { solved = true; break; }
    vy *= f;
  }
  if (!solved) k = solveK(vy, k);
  out.set(vx0 * k, vy, vz0 * k);
  if (info) {
    const r = simulateRange(from, out, landY, p, ux, uz);
    info.clamped = Number.isNaN(r) || Math.abs(r - dist) > 0.3;
  }
  return out;
}

/**
 * Fixed-speed launch: bisection on the elevation angle (range grows monotonically with θ inside the
 * allowed bands) so the cork lands as close to `to` as possible. Out of reach → boundary angle, clamped = true.
 */
export function solveBySpeed(
  from: THREE.Vector3, to: THREE.Vector3, speed: number, minDeg: number, maxDeg: number, p: ShuttleCfg, out: THREE.Vector3,
): { vel: THREE.Vector3; clamped: boolean } {
  const dx = to.x - from.x, dz = to.z - from.z, dist = Math.hypot(dx, dz);
  const ux = dist > 1e-6 ? dx / dist : 0, uz = dist > 1e-6 ? dz / dist : (from.z > 0 ? -1 : 1);
  const landY = Math.max(to.y, p.corkRadius), v = new THREE.Vector3();
  const velAt = (deg: number) => {
    const th = (deg * Math.PI) / 180, ch = Math.cos(th) * speed;
    return v.set(ux * ch, Math.sin(th) * speed, uz * ch);
  };
  // Range for an angle; a shot that never lands counts as unreachably long.
  const rangeAt = (deg: number) => { const r = simulateRange(from, velAt(deg), landY, p, ux, uz); return Number.isNaN(r) ? Infinity : r; };

  const rLo = rangeAt(minDeg), rHi = rangeAt(maxDeg);
  if (rLo >= dist) return { vel: out.copy(velAt(minDeg)), clamped: rLo - dist > 0.05 };
  if (rHi <= dist) return { vel: out.copy(velAt(maxDeg)), clamped: dist - rHi > 0.05 };
  let lo = minDeg, hi = maxDeg;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (rangeAt(mid) < dist) lo = mid; else hi = mid;
  }
  return { vel: out.copy(velAt((lo + hi) / 2)), clamped: false };
}

/**
 * Pulls `to` back along the from→to line so its distance past the net (measured in z on the target's
 * side of `netZ`) does not exceed maxDistPastNet. Targets already within the limit are returned unchanged.
 */
export function clampTargetDistance(from: THREE.Vector3, to: THREE.Vector3, netZ: number, maxDistPastNet: number, out: THREE.Vector3): THREE.Vector3 {
  const s = from.z > netZ ? -1 : 1;                 // direction of the target's side
  const past = s * (to.z - netZ);
  const dz = to.z - from.z;
  if (past <= maxDistPastNet || Math.abs(dz) < 1e-9) return out.copy(to);
  const t = (netZ + s * maxDistPastNet - from.z) / dz;
  return out.set(from.x + (to.x - from.x) * t, to.y, netZ + s * maxDistPastNet);
}

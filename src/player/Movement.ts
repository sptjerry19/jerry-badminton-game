import * as THREE from 'three';
import type { GameConfig } from '../game/GameConfig';
import { moveTowardsAngle } from '../core/math';

/** Camera-relative wish direction. yaw 0 looks toward -z. |out| <= 1 (diagonals normalized). */
export function computeWishDir(moveX: number, moveY: number, camYaw: number, out: THREE.Vector3): THREE.Vector3 {
  const s = Math.sin(camYaw), c = Math.cos(camYaw);
  // forward = (-s, 0, -c), right = (c, 0, -s)
  out.set(c * moveX - s * moveY, 0, -s * moveX - c * moveY);
  const len = out.length();
  if (len > 1) out.divideScalar(len);
  return out;
}

/**
 * Accelerate velocity (x,z) toward wishDir*targetSpeed. Braking or reversing uses the
 * deceleration rate so direction changes are crisp rather than slidey. Mid-air only airAccel applies.
 */
export function stepHorizontalVelocity(
  vel: THREE.Vector3, wishDir: THREE.Vector3, targetSpeed: number, grounded: boolean, dt: number, cfg: GameConfig['movement'],
): void {
  const tx = wishDir.x * targetSpeed, tz = wishDir.z * targetSpeed;
  const dx = tx - vel.x, dz = tz - vel.z;
  let rate: number;
  if (grounded) {
    const tLen = Math.hypot(tx, tz), vLen = Math.hypot(vel.x, vel.z);
    const braking = tLen < vLen - 1e-3 || vel.x * tx + vel.z * tz < 0;
    rate = braking ? cfg.groundDecel : cfg.groundAccel;
  } else rate = cfg.airAccel;
  const maxDv = rate * dt, dLen = Math.hypot(dx, dz);
  if (dLen <= maxDv) { vel.x = tx; vel.z = tz; }
  else { vel.x += (dx / dLen) * maxDv; vel.z += (dz / dLen) * maxDv; }
}

/** Turn `facing` toward `targetYaw` by at most rotationSpeedDeg*dt along the short arc. */
export function stepFacing(facing: number, targetYaw: number, dt: number, rotationSpeedDeg: number): number {
  return moveTowardsAngle(facing, targetYaw, THREE.MathUtils.degToRad(rotationSpeedDeg) * dt);
}

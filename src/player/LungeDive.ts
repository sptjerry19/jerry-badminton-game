import * as THREE from 'three';
import { config } from '../game/GameConfig';
import { athlete } from './Athlete';

export type LungeDiveState = 'none' | 'lunge' | 'lungeRecover' | 'dive' | 'down' | 'getUp';

// Model-space racket centre in the fully extended pose relative to the hips.
// Mirror the lateral offset in the dive heading for the racket side.
const reachRight = 0.3294;
const reachForward = 0.8132;
export const DIVE_PITCH = 1.42;

/** Shared by the visible body and the swept body capsules. */
export function diveExtension(state: LungeDiveState, elapsed: number, duration: number): number {
  if (state === 'dive') return THREE.MathUtils.smoothstep(elapsed / duration, 0, 0.85);
  if (state === 'down') return 1;
  if (state === 'getUp') return 1 - THREE.MathUtils.smoothstep(elapsed, 0, config.dive.getUpTime * (1 - config.dive.downShare));
  return 0;
}

export function diveHipHeight(extension: number, gettingUp: boolean): number {
  // Rise progressively from the braced knee into a bent ready stance.
  if (gettingUp) return THREE.MathUtils.lerp(athlete.hipY-.032, .114, THREE.MathUtils.smoothstep(extension, 0, 1));
  return THREE.MathUtils.lerp(athlete.hipY, .114, THREE.MathUtils.smoothstep(extension, .55, 1))
    + .035 * Math.sin(extension * Math.PI);
}

/** A planted lunge slows to a stop. A dive travels ballistically until impact. */
export class LungeDive {
  state: LungeDiveState = 'none';
  duration = 0;
  facingYaw = 0;
  /** Close saves use a planted lead foot and let the feet kick farther back. */
  setback = 0;
  private distance = 0;
  private t = 0;
  private dir = new THREE.Vector3(0, 0, -1);
  private out = new THREE.Vector3();

  get elapsed(): number { return this.t; }

  start(kind: 'lunge' | 'dive', dir: THREE.Vector3, targetTime?: number, hand: 1 | -1 = 1): void {
    this.state = kind; this.t = 0;
    const cfg = config[kind];
    this.duration = cfg.duration;
    this.distance = cfg.distance;
    this.setback = 0;
    this.dir.set(dir.x, 0, dir.z);
    if (kind === 'dive' && targetTime !== undefined) {
      // Aim to get the strings under the cork just before it reaches the floor.
      // A late press can shorten the flight but cannot exceed takeoff speed.
      this.duration = THREE.MathUtils.clamp(targetTime - 0.025, cfg.duration * 0.6, cfg.duration);
      const range = this.dir.length() / config.character.scale;
      const forward = Math.sqrt(Math.max(0, range * range - reachRight * reachRight));
      this.setback = THREE.MathUtils.clamp(reachForward - forward, 0, 0.5);
      const reach = Math.hypot(reachRight, reachForward);
      this.distance = THREE.MathUtils.clamp((range - reach) * config.character.scale, 0, cfg.distance * this.duration / cfg.duration);
    }
    if (this.dir.lengthSq() < 1e-8) this.dir.set(0, 0, -1); else this.dir.normalize();
    this.facingYaw = Math.atan2(-this.dir.x, -this.dir.z) + Math.atan2(hand*reachRight, reachForward - this.setback);
  }

  /** `vel` is the average velocity over this step (non-null while dashing); `locked` blocks normal control. */
  update(dt: number): { vel: THREE.Vector3 | null; locked: boolean } {
    if (this.state === 'none') return { vel: null, locked: false };
    const T = this.duration, D = this.distance;
    const t0 = this.t, t1 = this.t + dt;
    this.t = t1;
    let vel: THREE.Vector3 | null = null;

    if (this.state === 'lunge' || this.state === 'dive') {
      const a = Math.min(t0, T), b = Math.min(t1, T);
      const disp = this.state === 'dive' ? D * (b - a) / T
        : (2 * D / T) * ((b - a) - (b * b - a * a) / (2 * T));
      vel = this.out.copy(this.dir).multiplyScalar(disp / dt);
      if (t1 >= T - 1e-9) {
        this.state = this.state === 'lunge' ? 'lungeRecover' : 'down';
        this.t = t1 - T;
        if (this.t < 0) this.t = 0;
      }
    } else if (this.state === 'lungeRecover') {
      if (t1 >= config.lunge.recovery - 1e-9) { this.state = 'none'; this.t = 0; }
    } else if (this.state === 'down') {
      if (t1 >= config.dive.getUpTime * config.dive.downShare - 1e-9) { this.state = 'getUp'; this.t = t1 - config.dive.getUpTime * config.dive.downShare; }
    } else if (this.state === 'getUp') {
      if (t1 >= config.dive.getUpTime * (1 - config.dive.downShare) - 1e-9) { this.state = 'none'; this.t = 0; }
    }
    return { vel, locked: this.state !== 'none' || vel !== null };
  }

  /** Extra racket reach (m) while the move is effective. */
  reachBonus(): number {
    if (this.state === 'lunge') return this.t < config.lunge.bonusTime ? config.lunge.reachBonus : 0;
    if (this.state === 'lungeRecover') return this.t + config.lunge.duration < config.lunge.bonusTime ? config.lunge.reachBonus : 0;
    if (this.state === 'dive') return config.dive.reachBonus;
    return 0;
  }

  cancel(): void { this.state = 'none'; this.t = 0; }
}

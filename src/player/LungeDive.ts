import * as THREE from 'three';
import { config } from '../game/GameConfig';

export type LungeDiveState = 'none' | 'lunge' | 'lungeRecover' | 'dive' | 'down' | 'getUp';

/** Share of the dive's post-slide lockout spent lying down (rest is getting up). */
const DOWN_SHARE = 0.7;

/**
 * Lunge (short step) and dive (full-length dash). The dash velocity falls linearly to 0, so the
 * displacement per step is integrated exactly: the player covers `distance` in `duration`.
 */
export class LungeDive {
  state: LungeDiveState = 'none';
  private t = 0;
  private dir = new THREE.Vector3(0, 0, -1);
  private out = new THREE.Vector3();

  start(kind: 'lunge' | 'dive', dir: THREE.Vector3): void {
    this.state = kind; this.t = 0;
    this.dir.set(dir.x, 0, dir.z);
    if (this.dir.lengthSq() < 1e-8) this.dir.set(0, 0, -1); else this.dir.normalize();
  }

  /** `vel` is the average velocity over this step (non-null while dashing); `locked` blocks normal control. */
  update(dt: number): { vel: THREE.Vector3 | null; locked: boolean } {
    if (this.state === 'none') return { vel: null, locked: false };
    const isDive = this.state === 'dive' || this.state === 'down' || this.state === 'getUp';
    const cfgD = isDive ? config.dive : config.lunge;
    const T = cfgD.duration, D = cfgD.distance;
    const t0 = this.t, t1 = this.t + dt;
    this.t = t1;
    let vel: THREE.Vector3 | null = null;

    if (this.state === 'lunge' || this.state === 'dive') {
      const a = Math.min(t0, T), b = Math.min(t1, T);
      const v0 = (2 * D) / T;
      const disp = v0 * ((b - a) - (b * b - a * a) / (2 * T));
      vel = this.out.copy(this.dir).multiplyScalar(disp / dt);
      if (t1 >= T - 1e-9) {
        this.state = this.state === 'lunge' ? 'lungeRecover' : 'down';
        this.t = t1 - T;
        if (this.t < 0) this.t = 0;
      }
    } else if (this.state === 'lungeRecover') {
      if (t1 >= config.lunge.recovery - 1e-9) { this.state = 'none'; this.t = 0; }
    } else if (this.state === 'down') {
      if (t1 >= config.dive.getUpTime * DOWN_SHARE - 1e-9) { this.state = 'getUp'; this.t = t1 - config.dive.getUpTime * DOWN_SHARE; }
    } else if (this.state === 'getUp') {
      if (t1 >= config.dive.getUpTime * (1 - DOWN_SHARE) - 1e-9) { this.state = 'none'; this.t = 0; }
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

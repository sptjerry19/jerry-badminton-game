import { config } from '../game/GameConfig';

/** Stamina pool: sprint drains, lunge/dive spend, regenerates after a short idle delay. */
export class Stamina {
  value = config.stamina.max;
  /** Seconds left of the "not enough stamina" HUD flash. */
  flashT = 0;
  private sinceUse = Infinity;

  get max(): number { return config.stamina.max; }

  /** One-shot cost. Fails (and flashes) when there is not enough. */
  spend(cost: number): boolean {
    if (this.value < cost) { this.flashT = 0.4; return false; }
    this.value -= cost; this.sinceUse = 0;
    return true;
  }

  /** Continuous drain; false once the pool is empty (caller falls back to walking). */
  drain(perSec: number, dt: number): boolean {
    if (this.value <= 0) { this.value = 0; return false; }
    this.value = Math.max(0, this.value - perSec * dt);
    this.sinceUse = 0;
    return true;
  }

  update(dt: number): void {
    this.flashT = Math.max(0, this.flashT - dt);
    this.sinceUse += dt;
    if (this.sinceUse >= config.stamina.regenDelay) this.value = Math.min(this.max, this.value + config.stamina.regenPerSec * dt);
  }

  reset(): void { this.value = this.max; this.sinceUse = Infinity; this.flashT = 0; }
}

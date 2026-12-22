import { Vector3 } from 'three';

/** Detect sharp planted direction changes with a cooldown; returns a sound index. */
export class SquealDetector {
  private readonly previous = new Vector3();
  private readonly current = new Vector3();
  private remaining = 0;
  private next = 0;
  /** Sample once per simulation step, never squeaking mid-air. */
  update(dt: number, velocity: Vector3, grounded: boolean): number | null {
    this.remaining = Math.max(0, this.remaining - dt);
    this.current.set(velocity.x, 0, velocity.z);
    const a = this.previous.length(), b = this.current.length();
    const sharp = a > 1.8 && (b < 0.45 || (b > 1.2 && this.previous.dot(this.current) < a * b * 0.45));
    this.previous.copy(this.current);
    if (!grounded || !sharp || this.remaining > 0) return null;
    this.remaining = 0.22;
    return this.next++ % 3;
  }
}

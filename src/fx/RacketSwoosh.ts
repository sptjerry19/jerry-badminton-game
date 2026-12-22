import type { Scene, Vector3 } from 'three';
import { ShuttleTrail } from './ShuttleTrail';

/** Short racket-face streak, sampled only inside the active swing window. */
export class RacketSwoosh {
  private readonly line: ShuttleTrail;
  constructor(scene: Pick<Scene, 'add'>) {
    this.line = new ShuttleTrail(scene, 9);
    this.line.tint(0x9ed8ff);
  }
  /** Sample the face center, clearing the streak outside the hit window. */
  update(center: Vector3, active: boolean): void { this.line.update(center, active); }
  /** Release temporary drawing resources. */
  dispose(): void { this.line.dispose(); }
}

import type { AssistOrder } from '../assist/AssistControl';
import { config } from '../game/GameConfig';

interface Sample { x: number; y: number; ms: number }

/** Reads one finger's swipe as a stroke of move assist (C10). Knows nothing of the DOM; the caller passes the time of each event. */
export class SwipeInput {
  private id: number | null = null;
  private readonly path: Sample[] = [];
  private width = 0;
  /** Lengths count in shares of the short side, so upright and sideways feel the same. */
  private unit = 1;
  /** Speed of the last swipe that gave an order, in short sides per second; for tuning on real phones. */
  lastSpeed = 0;

  /** False when another finger is down, or this one starts at the edge where the browser swipes back. */
  down(id: number, x: number, y: number, ms: number, screen: { width: number; height: number }): boolean {
    const { edgePx } = config.assist.swipe;
    if (this.id !== null || x < edgePx || x > screen.width - edgePx) return false;
    this.id = id; this.width = screen.width; this.unit = Math.max(1, Math.min(screen.width, screen.height));
    this.path.length = 0; this.path.push({ x, y, ms });
    return true;
  }

  move(id: number, x: number, y: number, ms: number): void {
    if (id !== this.id) return;
    this.path.push({ x, y, ms });
    // Keep the start, and of the rest only what the speed can still need.
    while (this.path.length > 3 && this.path[2]!.ms < ms - config.assist.swipe.sampleMs) this.path.splice(1, 1);
  }

  /** Lift the finger: the order it gave, or null for a tap or a swipe down. */
  up(id: number, x: number, y: number, ms: number): AssistOrder | null {
    if (id !== this.id) return null;
    this.move(id, x, y, ms);
    const { minLength, strong, sampleMs, straight } = config.assist.swipe, start = this.path[0]!, dx = x - start.x, dy = y - start.y;
    const from = this.at(ms - sampleMs), speed = Math.hypot(x - from.x, y - from.y) / this.unit / (sampleMs / 1000);
    this.clear();
    if (Math.hypot(dx, dy) < minLength * this.unit || dy > Math.abs(dx)) return null;
    this.lastSpeed = speed;
    // Straight up: the half of the screen decides the side.
    const right = Math.abs(dx) < straight * Math.abs(dy) ? x >= this.width / 2 : dx > 0;
    return { stroke: speed >= strong ? 'clear' : 'drop', side: right ? 'right' : 'left' };
  }

  cancel(id: number): void { if (id === this.id) this.clear(); }

  /** Forget the finger; lifting it later gives nothing. */
  clear(): void { this.id = null; this.path.length = 0; }

  /** Where the finger was at `ms`, between two samples; before the first one, where it landed. */
  private at(ms: number): Sample {
    const n = this.path.findIndex(p => p.ms >= ms);
    if (n <= 0) return this.path[0]!;
    const a = this.path[n - 1]!, b = this.path[n]!, f = (ms - a.ms) / Math.max(1e-6, b.ms - a.ms);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, ms };
  }
}

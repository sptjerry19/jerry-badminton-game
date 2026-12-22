import { mulberry32 } from '../core/rng';

export interface NetworkProfile {
  /** Mean round trip; half is applied in each direction. */
  rttMs: number;
  /** Largest round-trip deviation either way; half is applied in each direction. */
  jitterMs: number;
  lossPercent: number;
  duplicatePercent?: number;
  /** Packets additionally held back by one round trip, so later ones overtake them. */
  reorderPercent?: number;
}

/** One direction of a bad network. The caller owns the clock; the same seed gives the same fate. */
export class NetworkSim<T> {
  private queue: { at: number; order: number; message: T }[] = [];
  private readonly rng: () => number;
  private order = 0;
  readonly stats = { sent: 0, lost: 0, duplicated: 0, delivered: 0 };

  constructor(public profile: NetworkProfile, seed: number) { this.rng = mulberry32(seed); }

  /** Put a message on the wire at `now` (milliseconds). */
  send(now: number, message: T): void {
    const { rttMs, jitterMs, lossPercent, duplicatePercent = 0, reorderPercent = 0 } = this.profile;
    // Always five draws, so changing one percentage does not reshuffle the others.
    const [loss, duplicate, reorder, first, second] = Array.from({ length: 5 }, this.rng);
    const delay = (u: number) => Math.max(0, (rttMs + (u * 2 - 1) * jitterMs) / 2);
    this.stats.sent++;
    if (loss * 100 < lossPercent) { this.stats.lost++; return; }
    this.add(now + delay(first) + (reorder * 100 < reorderPercent ? rttMs : 0), message);
    if (duplicate * 100 < duplicatePercent) { this.stats.duplicated++; this.add(now + delay(second), message); }
  }

  /** Messages that have arrived by `now`, in arrival order. */
  poll(now: number): T[] {
    const due = this.queue.filter(m => m.at <= now).sort((a, b) => a.at - b.at || a.order - b.order);
    if (due.length) this.queue = this.queue.filter(m => m.at > now);
    this.stats.delivered += due.length;
    return due.map(m => m.message);
  }

  private add(at: number, message: T): void { this.queue.push({ at, order: this.order++, message }); }
}

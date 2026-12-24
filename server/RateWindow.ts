/** At most `count` events per key in any `windowMs`. Refused ones are not counted. The caller owns the clock. */
export class RateWindow {
  private readonly times = new Map<number, number[]>();
  constructor(private readonly count: number, private readonly windowMs: number) {}

  /** Use one event now: 0 when it is allowed, else the milliseconds until the next one is. */
  take(key: number, now: number): number {
    if (this.times.size > 1000) for (const [k, times] of this.times) if (now - times.at(-1)! >= this.windowMs) this.times.delete(k);
    const recent = (this.times.get(key) ?? []).filter(at => now - at < this.windowMs);
    if (recent.length >= this.count) return recent[0] + this.windowMs - now;
    this.times.set(key, [...recent, now]);
    return 0;
  }
}

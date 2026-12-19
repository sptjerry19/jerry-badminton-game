/** Bản đồ sự kiện; được mở rộng ở các task sau. */
export interface GameEventMap {
  tick: { n: number };
}

type Listener<K extends keyof GameEventMap> = (e: GameEventMap[K]) => void;

/** Events are queued during the fixed tick and delivered at flush(), so listeners never run mid-simulation. */
export class GameEvents {
  private listeners = new Map<string, Array<(e: never) => void>>();
  private queue: Array<{ type: keyof GameEventMap; data: unknown }> = [];
  readonly recent: Array<{ seq: number; type: string; data: unknown }> = [];
  private seq = 0;
  get lastSeq(): number { return this.seq; }

  on<K extends keyof GameEventMap>(k: K, cb: Listener<K>): void {
    const l = this.listeners.get(k) ?? []; l.push(cb as (e: never) => void); this.listeners.set(k, l);
  }
  emit<K extends keyof GameEventMap>(k: K, e: GameEventMap[K]): void { this.queue.push({ type: k, data: e }); }
  flush(): void {
    const q = this.queue; this.queue = [];
    for (const ev of q) {
      this.recent.push({ seq: ++this.seq, type: ev.type, data: ev.data }); if (this.recent.length > 200) this.recent.shift();
      this.listeners.get(ev.type)?.forEach((cb) => cb(ev.data as never));
    }
  }
}

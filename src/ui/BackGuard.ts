type HistoryPort = Pick<History, 'state' | 'pushState' | 'back'>;

/** Lets the back gesture close a drawer instead of leaving the game. Call `update()` whenever the drawer opens or closes. */
export class BackGuard {
  /** The extra history entry is in place. */
  private held = false;
  /** Our own `back()` has not been answered yet. */
  private leaving = false;
  private queued = false;
  private readonly stop = new AbortController();

  constructor(private readonly isOpen: () => boolean, private readonly close: () => void,
    private readonly history: HistoryPort = window.history, events: EventTarget = window) {
    events.addEventListener('popstate', () => {
      if (this.leaving) { this.leaving = false; this.update(); return; }
      if (!this.held) return;
      this.held = false;
      if (this.isOpen()) this.close();
    }, { signal: this.stop.signal });
  }
  /** Changes in the same turn count as one, so swapping drawers keeps the entry. */
  update(): void {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      if (this.leaving || this.stop.signal.aborted || this.isOpen() === this.held) return;
      this.held = !this.held;
      if (this.held) this.history.pushState(this.history.state, '');
      else { this.leaving = true; this.history.back(); }
    });
  }
  dispose(): void { this.stop.abort(); }
}

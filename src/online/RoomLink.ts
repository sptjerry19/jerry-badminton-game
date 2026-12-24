interface Page {
  readonly location: Pick<Location, 'href'>;
  readonly history: Pick<History, 'state' | 'replaceState'>;
  /** Source of `popstate`: the window. */
  readonly events: EventTarget;
}

/** The `?room=CODE` part of the page address. It stays there until it is used, so a reload tries again. */
export class RoomLink {
  private used = false;
  private readonly stop = new AbortController();

  /** `held`: a drawer has its own history entry on top, which has to go first. */
  constructor(private readonly held: () => boolean,
    private readonly page: Page = { location: window.location, history: window.history, events: window }) {
    page.events.addEventListener('popstate', () => { if (this.used) this.clear(); }, { signal: this.stop.signal });
  }
  /** What the address asks for, as typed; null without one. */
  get text(): string | null { return this.used ? null : new URL(this.page.location.href).searchParams.get('room'); }
  /** Take the code out of the address, now or once the open drawer has closed. */
  clear(): void {
    this.used = true;
    const { location, history } = this.page, url = new URL(location.href);
    if (!url.searchParams.has('room') || this.held()) return;
    url.searchParams.delete('room');
    history.replaceState(history.state, '', url.href);
  }
  dispose(): void { this.stop.abort(); }
}

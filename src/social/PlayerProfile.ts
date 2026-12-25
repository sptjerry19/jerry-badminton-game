import type { JbamSession } from './JbamSession';
import type { OwnPlayer, PlayerChange, SocialApi } from './SocialApi';

export interface PlayerDeps {
  api: Pick<SocialApi, 'player' | 'savePlayer'>; session: JbamSession;
  /** Source of `online`: the window. */
  events: EventTarget;
}
/** The signed-in member's game profile, the same on every device: name, picture, level and privacy. */
export class PlayerProfile {
  /** Null while signed out or not loaded yet. */
  current: OwnPlayer | null = null;
  /** The last load failed; `load()` tries again. */
  failed = false;
  private userId: number | null = null;
  /** Changes with every request and account, so late answers are dropped. */
  private turn = 0;
  private readonly listeners = new Set<() => void>();
  private readonly stop = new AbortController();

  constructor(private readonly deps: PlayerDeps) {
    const { signal } = this.stop, unsubscribe = deps.session.subscribe(() => this.follow());
    signal.addEventListener('abort', unsubscribe);
    deps.events.addEventListener('online', () => { if (this.failed) void this.load(); }, { signal });
    this.follow();
  }
  /** Called when the profile changed, was forgotten or could not be loaded. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  /** Read the profile again; another device may have changed it. Never rejects. */
  async load(): Promise<void> {
    if (this.userId === null) return;
    const turn = ++this.turn;
    try {
      const player = await this.deps.api.player(this.userId);
      if (turn === this.turn) this.set(player, false);
    } catch { if (turn === this.turn) this.set(this.current, true); }
  }
  /** Change the profile. Rejects with `conflict` when another member has the name. */
  async save(change: PlayerChange): Promise<void> {
    if (this.userId === null) return;
    const turn = ++this.turn, player = await this.deps.api.savePlayer(this.userId, change);
    if (turn === this.turn) this.set(player, false);
  }
  dispose(): void { this.stop.abort(); this.listeners.clear(); this.turn++; }

  private follow(): void {
    const { status, user } = this.deps.session.state, id = user?.id ?? null;
    if (status === 'checking' || id === this.userId) return;
    this.userId = id; this.turn++;
    this.set(null, false);
    void this.load();
  }
  private set(player: OwnPlayer | null, failed: boolean): void {
    if (JSON.stringify([player, failed]) === JSON.stringify([this.current, this.failed])) return;
    this.current = player; this.failed = failed;
    for (const listener of [...this.listeners]) listener();
  }
}

import type { JbamSession } from './JbamSession';
import type { SocialApi } from './SocialApi';

/** Time between reports until the server has said how often it wants them. */
export const presenceConfig = { beatMs: 30_000 };

/** Tells Jbam that a signed-in page is open, so friends see the member online. Signing out is noticed by Jbam itself. */
export class Presence {
  private userId: number | null = null;
  private every = presenceConfig.beatMs;
  private timer?: ReturnType<typeof setTimeout>;
  /** Changes with the account, so a report under way does not start a second chain. */
  private turn = 0;
  private readonly unsubscribe: () => void;

  constructor(private readonly deps: { api: Pick<SocialApi, 'beat'>; session: JbamSession }) {
    this.unsubscribe = deps.session.subscribe(() => this.follow());
    this.follow();
  }
  dispose(): void { this.unsubscribe(); this.turn++; clearTimeout(this.timer); }

  private follow(): void {
    const { status, user } = this.deps.session.state, id = user?.id ?? null;
    if (status === 'checking' || id === this.userId) return;
    this.userId = id; this.turn++;
    clearTimeout(this.timer);
    if (id !== null) void this.beat();
  }
  private async beat(): Promise<void> {
    const { turn } = this;
    try { this.every = await this.deps.api.beat() || presenceConfig.beatMs; } catch { /* The next report tries again. */ }
    if (turn === this.turn) this.timer = setTimeout(() => void this.beat(), this.every);
  }
}

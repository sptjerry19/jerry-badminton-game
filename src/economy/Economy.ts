import { createLocalRecordId } from '../core/localRecordId';
import { JbamError, errorText, type JbamClient } from '../social/JbamClient';
import type { JbamSession } from '../social/JbamSession';
import { accountProfileId } from '../social/ProgressSync';
import type { StoragePort } from '../social/SessionVault';
import type { Outfit } from '../wardrobe/WardrobeCatalog';
import type { WardrobeStore } from '../wardrobe/WardrobeStore';

/** Online wins of the running day or week. Times are ISO 8601. */
export interface Quest { readonly id: 'daily' | 'weekly'; readonly wins: number; readonly goal: number; readonly coins: number; readonly resetsAt: string; readonly claimed: boolean }
export interface Mail { readonly id: number; readonly title: string; readonly body: string; readonly coins: number; readonly sentAt: string; readonly claimed: boolean }
/** Open from `opensAt` until just before `closesAt`. */
export interface GameEvent { readonly id: string; readonly title: string; readonly text: string; readonly opensAt: string; readonly closesAt: string; readonly joined: boolean }
/** The member's wallet as Jbam told it. */
export interface EconomyState {
  /** Jbam's clock when it answered. */
  readonly now: string;
  readonly balance: number; readonly xp: number; readonly level: number;
  readonly items: readonly string[]; readonly outfit: Outfit | null;
  readonly catalogue: { readonly version: number; readonly prices: Readonly<Record<string, number>> };
  readonly quests: readonly Quest[]; readonly mails: readonly Mail[]; readonly events: readonly GameEvent[];
}
export interface EconomyDeps {
  client: JbamClient; session: JbamSession; wardrobe: WardrobeStore;
  storage?: () => StoragePort;
  /** Source of `online`, `focus` and `visibilitychange`: the window. */
  events: EventTarget;
  /** Milliseconds that never go backwards and do not follow the device's clock. */
  now?: () => number;
}

const PREFIX = 'badminton.economy.';
/** `refreshIfOld` asks again only this long after the last try. */
const FRESH_MS = 5_000;
const REFUSED: Record<string, string> = {
  insufficient: 'Không đủ xu.', owned: 'Bạn đã sở hữu món này.', unavailable: 'Món này không còn bán.', price_changed: 'Giá vừa thay đổi. Hãy xem lại trước khi mua.',
  quest_unfinished: 'Nhiệm vụ chưa hoàn thành.', event_not_open: 'Sự kiện chưa mở.', event_over: 'Sự kiện đã kết thúc.',
};
/** Why Jbam refused, or what else went wrong, for the player. */
export const economyText = (error: unknown): string =>
  (error instanceof JbamError && error.kind === 'conflict' && REFUSED[String(error.errors.code?.[0])]) || errorText(error);

/**
 * Coins, items, quests, letters and events of the signed-in member. Jbam owns all of them: this only shows its last answer and never adds up by itself.
 * Items, outfit and balance also go to the wardrobe on this device, so the member keeps their clothes while Jbam is away.
 */
export class Economy {
  /** Null for guests and until Jbam has answered. */
  state: EconomyState | null = null;
  /** The last attempt to reach Jbam failed; `state` may be old. */
  failed = false;
  private readonly deps: Required<EconomyDeps>;
  private readonly listeners = new Set<() => void>();
  private readonly stop = new AbortController();
  private userId: number | null = null;
  private running?: Promise<void>;
  /** Outfit Jbam has not taken yet; `guest`: from the guest's profile, which never replaces what the member chose. */
  private unsent: { outfit: Outfit; guest: boolean } | null = null;
  /** Purchases without a definite answer keep their id, so that asking again cannot buy twice. */
  private readonly requests = new Map<string, string>();
  private asked = 0;
  private taken = 0;
  /** Jbam's clock less `deps.now`. An answer is always read after it was written, more so while the page is busy loading, so the largest value seen is the closest. */
  private ahead = -Infinity;
  private triedAt = -Infinity;

  constructor(deps: EconomyDeps) {
    this.deps = { storage: () => globalThis.localStorage, now: () => performance.now(), ...deps };
    const { signal } = this.stop, back = () => { if (globalThis.document?.visibilityState !== 'hidden') void this.refreshIfOld(); };
    signal.addEventListener('abort', deps.session.subscribe(() => this.follow()));
    for (const name of ['online', 'focus', 'visibilitychange']) deps.events.addEventListener(name, back, { signal });
    this.follow();
  }
  /** Somebody is signed in, so coins come from Jbam and not from this device. */
  get member(): boolean { return this.userId !== null; }
  /** Jbam's clock now, whatever this device's clock says. 0 before the first answer. */
  get now(): number { return this.state ? this.deps.now() + this.ahead : 0; }
  /** Rewards waiting to be claimed. */
  get claimable(): { quests: number; mails: number } {
    return { quests: this.state?.quests.filter(q => !q.claimed && q.wins >= q.goal).length ?? 0, mails: this.state?.mails.filter(m => !m.claimed && m.coins > 0).length ?? 0 };
  }
  /** Called after every answer and failure, and when the member changes. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  dispose(): void { this.stop.abort(); this.listeners.clear(); this.userId = null; }

  /** Load the wallet, sending an outfit that still waits first. Never rejects; see `failed`. */
  refresh(): Promise<void> {
    if (this.userId === null) return Promise.resolve();
    if (this.running) return this.running;
    this.triedAt = this.deps.now();
    const run = this.load(this.userId).finally(() => { if (this.running === run) this.running = undefined; });
    return this.running = run;
  }
  /** For moments that may come in quick succession, such as returning to the page. */
  refreshIfOld(): Promise<void> { return this.deps.now() - this.triedAt > FRESH_MS ? this.refresh() : Promise.resolve(); }
  /** Buy at the price the player agreed to. Rejects when Jbam refuses or cannot be reached; `economyText` tells why. */
  async buy(item: string, price: number): Promise<void> {
    const request = this.requests.get(item) ?? createLocalRecordId();
    this.requests.set(item, request);
    try { await this.act('POST', '/badminton/purchases', { request, item, price }); }
    catch (error) {
      // Refused for good: another try is another purchase.
      if (error instanceof JbamError && (error.kind === 'conflict' || error.kind === 'invalid')) this.requests.delete(item);
      throw error;
    }
    this.requests.delete(item);
  }
  /** Save what the member's wardrobe on this device shows now. Does nothing for guests. */
  wear(): Promise<void> { return this.send(id => this.deps.wardrobe.open(id).equipped, false); }
  /** Take over a guest's outfit, as far as this member may wear it and only if they have not chosen one. */
  wearGuest(outfit: Outfit): Promise<void> { return this.unsent ? Promise.resolve() : this.send(() => outfit, true); }
  claimQuest(id: Quest['id']): Promise<void> { return this.act('POST', `/badminton/quests/${id}/claim`); }
  claimMail(id: number): Promise<void> { return this.act('POST', `/badminton/mails/${id}/claim`); }
  join(event: string): Promise<void> { return this.act('POST', `/badminton/events/${encodeURIComponent(event)}/join`); }

  private follow(): void {
    const { user, status } = this.deps.session.state;
    // Between two storage writes of another tab the member is briefly unknown.
    if (status === 'checking' || (user?.id ?? null) === this.userId) return;
    this.userId = user?.id ?? null;
    this.state = null; this.failed = false; this.running = undefined; this.requests.clear();
    this.taken = this.asked; this.ahead = this.triedAt = -Infinity;
    this.unsent = this.userId === null ? null : this.stored();
    this.notify();
    void this.refresh();
  }
  private async send(outfit: (id: string) => Outfit, guest: boolean): Promise<void> {
    if (this.userId === null) return;
    this.keep({ outfit: outfit(accountProfileId(this.userId)), guest });
    await this.reload();
  }
  /** Refresh with a request made from now on: one already on its way knows nothing of the last change. */
  private async reload(): Promise<void> { await this.running; await this.refresh(); }
  /** Send what waits, or just ask. After a failure the next visit to the lobby tries again. */
  private async load(user: number): Promise<void> {
    do {
      const sent = this.unsent, done = () => { if (this.unsent === sent) this.keep(null); };
      try { await (sent ? this.ask('PUT', '/badminton/outfit', sent, done) : this.ask('GET', '/badminton/economy')); }
      catch (error) {
        if (this.userId !== user || !sent || !(error instanceof JbamError) || error.kind !== 'invalid') return;
        // Jbam cannot read this outfit, so it would never go through; ask for the one it has.
        done();
        continue;
      }
      if (!this.unsent) return;
    } while (this.userId === user);
  }
  /** A player's request; after a refusal the wallet is loaded again, because it was not what the player saw. */
  private async act(method: string, path: string, body: unknown = {}): Promise<void> {
    try { await this.ask(method, path, body); }
    catch (error) { if (error instanceof JbamError && error.kind === 'conflict') await this.reload(); throw error; }
  }
  private async ask(method: string, path: string, body?: unknown, done?: () => void): Promise<void> {
    const user = this.userId, turn = ++this.asked;
    try {
      const answer = await this.deps.client.request<EconomyState>(method, path, { body });
      if (this.userId !== user || user === null) return;
      if (!Number.isInteger(answer?.balance) || !Array.isArray(answer.items)) throw new JbamError('server', 'Jbam trả lời không đúng định dạng.');
      done?.();
      // An answer older than one already shown knows less.
      if (turn > this.taken) this.take(answer, user, turn);
    } catch (error) {
      if (this.userId === user && !(error instanceof JbamError && error.kind === 'conflict')) { this.failed = true; this.notify(); }
      throw error;
    }
  }
  private take(answer: EconomyState, user: number, turn: number): void {
    this.taken = turn; this.ahead = Math.max(this.ahead, Date.parse(answer.now) - this.deps.now());
    this.state = answer; this.failed = false;
    this.deps.wardrobe.adopt(accountProfileId(user), answer.items, this.unsent ? null : answer.outfit, answer.balance);
    this.notify();
  }
  private stored(): Economy['unsent'] {
    try {
      const saved = JSON.parse(this.deps.storage().getItem(PREFIX + this.userId) ?? 'null');
      return saved?.outfit ? { outfit: saved.outfit, guest: saved.guest === true } : null;
    } catch { return null; }
  }
  private keep(unsent: Economy['unsent']): void {
    this.unsent = unsent;
    try { this.deps.storage().setItem(PREFIX + this.userId, JSON.stringify(unsent)); } catch { /* Kept for this visit only. */ }
  }
  private notify(): void { for (const listener of [...this.listeners]) listener(); }
}

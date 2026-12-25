import { JbamError, type JbamClient } from './JbamClient';
import type { JbamSession } from './JbamSession';
import { hasProgress, isDefaultOutfit, mergeProgress, parseProgress, progress, sameProgress, type ProgressData } from './mergeProgress';
import type { StoragePort } from './SessionVault';
import { defaultOutfit, repairOutfit, wardrobeItems, type Outfit } from '../wardrobe/WardrobeCatalog';

/** Progress stored on this device by local profile id. `at` is ignored: the sync keeps the times. */
export interface LocalProgress {
  read(localId: string): ProgressData;
  /** Replace the lessons and matches. */
  write(localId: string, data: ProgressData): void;
}
/** `outdated`: a newer game saved this account, so this one only reads its own device. */
export type SyncStatus = 'off' | 'syncing' | 'pending' | 'saved' | 'error' | 'outdated';
export interface SyncDeps {
  client: JbamClient; session: JbamSession; local: LocalProgress;
  storage?: () => StoragePort; events: EventTarget;
  /** Local profile offered for import; a function when the player can change guests. */
  guestId?: string | (() => string);
  /** Offer an imported guest's outfit to the member's wallet, which decides whether they may wear it. */
  dress?: (outfit: Outfit) => Promise<void>;
}
/** What a yes to the guest's offer would copy, for the member to look at first. */
export interface GuestPreview {
  /** Lesson and its stars. */
  readonly lessons: readonly (readonly [id: string, stars: number])[];
  /** Free wardrobe items the guest changed into. Bought ones belong to the guest's purse and stay there. */
  readonly items: readonly string[];
  readonly matches: number;
}
/** Local profile id of an account, apart from guests and other members. */
export const accountProfileId = (userId: number): string => 'jbam-' + userId;

const PATH = '/me/game-progress', PREFIX = 'badminton.sync.', GUEST_KEY = 'badminton.sync.guest';
const DEBOUNCE_MS = 2000, RETRY_MS = 30_000, MAX_RETRY_MS = 5 * 60_000, MAX_CONFLICTS = 5;
/** What this device last knew of an account; survives a reload so unsent changes are not lost. */
interface Copy { data: ProgressData; version: number; dirty: boolean }

/**
 * Keeps one account's lessons and matches the same on every device. Clothes and coins belong to `Economy`; those an older game saved here
 * are carried along unchanged, because Jbam reads them when it opens the member's wallet.
 */
export class ProgressSync {
  status: SyncStatus = 'off';
  private readonly deps: Required<SyncDeps>;
  private readonly listeners = new Set<() => void>();
  private readonly stop = new AbortController();
  private userId: number | null = null;
  private copy?: Copy;
  private pulled = false;
  private running?: Promise<void>;
  private timer?: ReturnType<typeof setTimeout>;
  private failures = 0;

  constructor(deps: SyncDeps) {
    this.deps = { storage: () => globalThis.localStorage, guestId: 'default', dress: async () => {}, ...deps };
    const { signal } = this.stop, unsubscribe = deps.session.subscribe(() => this.follow());
    signal.addEventListener('abort', unsubscribe);
    deps.events.addEventListener('online', () => { if (this.status === 'error') void this.flush(); }, { signal });
    deps.events.addEventListener('pagehide', () => this.sendLast(), { signal });
    this.follow();
  }
  /** Local profile the signed-in member plays on, or null for guests. */
  get profileId(): string | null { return this.userId === null ? null : accountProfileId(this.userId); }
  /** Called after each status change and after data from the server was written. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  /** Call after saving a lesson or match. Does nothing for guests. */
  changed(): void {
    if (!this.copy) return;
    this.takeLocal();
    if (!this.copy.dirty || this.status === 'outdated') return;
    this.setStatus('pending');
    this.later(DEBOUNCE_MS);
  }
  /** Load or save now. Never rejects; see `status` for the result. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    if (!this.copy || this.status === 'outdated') return Promise.resolve();
    if (this.running) return this.running;
    const run = this.run().finally(() => { if (this.running === run) this.running = undefined; });
    return this.running = run;
  }
  /** True while the guest's progress may be offered to this account: once per account, and only until one takes it. */
  get guestOffer(): boolean {
    if (this.userId === null) return false;
    const { imported, asked } = this.guestAnswers();
    return !imported && !asked.includes(this.userId) && (hasProgress(this.guest()) || !isDefaultOutfit(this.guestOutfit));
  }
  /** What the offer contains; null without one. Reading it changes nothing. */
  get guestPreview(): GuestPreview | null {
    if (!this.guestOffer) return null;
    const { academy, recent } = this.guest(), worn = Object.values(this.guestOutfit), basic = Object.values(defaultOutfit());
    return { lessons: Object.entries(academy), items: wardrobeItems.map(item => item.id).filter(id => worn.includes(id) && !basic.includes(id)), matches: recent.length };
  }
  /** Record the member's answer, and copy the guest's progress into the account on a yes. */
  async answerGuestOffer(accept: boolean): Promise<void> {
    if (!this.guestOffer || !this.copy) return;
    const { asked } = this.guestAnswers(), outfit = this.guestOutfit;
    if (accept) {
      const merged = mergeProgress(this.copy.data, this.guest());
      this.copy.dirty ||= !sameProgress(merged, this.copy.data);
      this.apply(merged);
    }
    this.store(this.guestKey, { imported: accept, asked: [...asked, this.userId] });
    this.notify();
    if (accept) await Promise.all([this.flush(), isDefaultOutfit(outfit) ? null : this.deps.dress(outfit)]);
  }
  dispose(): void { this.stop.abort(); clearTimeout(this.timer); this.listeners.clear(); this.copy = undefined; this.userId = null; }

  private follow(): void {
    const { user, status } = this.deps.session.state;
    // Between two storage writes of another tab the member is briefly unknown.
    if (status === 'checking' || (user?.id ?? null) === this.userId) return;
    clearTimeout(this.timer);
    this.userId = user?.id ?? null;
    this.running = undefined; this.pulled = false; this.failures = 0; this.copy = undefined;
    if (!user) { this.setStatus('off'); return; }
    this.copy = this.loadCopy(user.id);
    this.setStatus('syncing');
    void this.flush();
  }
  private async run(): Promise<void> {
    const copy = this.copy!, current = () => this.copy === copy;
    this.setStatus('syncing');
    try {
      if (!this.pulled) {
        const answer = await this.deps.client.get<{ version: number; data: unknown }>(PATH);
        if (!current()) return;
        if (!this.receive(copy, answer)) return;
        this.pulled = true;
      }
      for (let conflicts = 0; copy.dirty;) {
        const sent = copy.data;
        try {
          const answer = await this.deps.client.put<{ version: number }>(PATH, { version: copy.version, data: sent });
          if (!current()) return;
          copy.version = answer.version;
          copy.dirty = !sameProgress(sent, copy.data);
        } catch (error) {
          if (!current()) return;
          if (!(error instanceof JbamError) || error.kind !== 'conflict' || ++conflicts > MAX_CONFLICTS) throw error;
          if (!this.receive(copy, error.data as { version: number; data: unknown })) return;
        }
        this.saveCopy();
      }
      this.failures = 0;
      this.setStatus('saved');
    } catch {
      if (!current()) return;
      this.setStatus('error');
      this.later(Math.min(MAX_RETRY_MS, RETRY_MS * 2 ** this.failures++));
    }
  }
  /** Merge a server copy into this device. False when a newer game wrote it. */
  private receive(copy: Copy, answer: { version: number; data: unknown }): boolean {
    const remote = parseProgress(answer?.data);
    if (!remote || !Number.isInteger(answer.version)) { this.setStatus('outdated'); return false; }
    this.takeLocal();
    const merged = mergeProgress(copy.data, remote);
    copy.version = answer.version;
    copy.dirty = answer.data ? !sameProgress(merged, remote) : hasProgress(merged);
    this.apply(merged);
    return true;
  }
  /** Fold what the device holds now into the known copy, noting the time of anything new. */
  private takeLocal(): void {
    const copy = this.copy!, { academy, academyBest, recent } = this.deps.local.read(this.profileId!), known = new Map(copy.data.recent.map(match => [match.id, match.at]));
    const now = Date.now(), merged = mergeProgress(copy.data, progress({ academy, academyBest, recent: recent.map((match, i) => ({ ...match, at: known.get(match.id) ?? now - i })) }));
    copy.dirty ||= !sameProgress(merged, copy.data);
    copy.data = merged;
    this.saveCopy();
  }
  private apply(data: ProgressData): void {
    this.copy!.data = data;
    this.deps.local.write(this.profileId!, data);
    this.saveCopy();
    this.notify();
  }
  /** Best effort while the page closes. The stored copy stays unsent, so the next visit checks. */
  private sendLast(): void {
    if (this.copy?.dirty && this.pulled && this.status !== 'outdated')
      void this.deps.client.request('PUT', PATH, { body: { version: this.copy.version, data: this.copy.data }, keepalive: true }).catch(() => {});
  }
  private get guestId(): string { const { guestId } = this.deps; return typeof guestId === 'string' ? guestId : guestId(); }
  /** Each guest is offered, and taken, on its own. */
  private get guestKey(): string { return this.guestId === 'default' ? GUEST_KEY : GUEST_KEY + '.' + this.guestId; }
  private guest(): ProgressData {
    const { academy, academyBest, recent } = this.deps.local.read(this.guestId);
    // Oldest possible times: the guest never outranks what the account already has.
    return progress({ academy, academyBest, recent: recent.map((match, i, all) => ({ ...match, at: all.length - i })) });
  }
  /** What the guest wears, with bought items put back. */
  private get guestOutfit(): Outfit { return repairOutfit(this.deps.local.read(this.guestId).equipped).outfit; }
  private guestAnswers(): { imported: boolean; asked: number[] } {
    const saved = this.load(this.guestKey);
    return { imported: saved?.imported === true, asked: Array.isArray(saved?.asked) ? saved.asked : [] };
  }
  private loadCopy(userId: number): Copy {
    const saved = this.load(PREFIX + userId), data = parseProgress(saved?.data);
    if (saved?.data && data) return { data, version: Number(saved.version) || 0, dirty: saved.dirty === true };
    return { data: progress({}), version: 0, dirty: false };
  }
  private saveCopy(): void { this.store(PREFIX + this.userId, this.copy); }
  private load(key: string): any {
    try { return JSON.parse(this.deps.storage().getItem(key) ?? 'null'); } catch { return null; }
  }
  private store(key: string, value: unknown): void {
    try { this.deps.storage().setItem(key, JSON.stringify(value)); } catch { /* Kept for this visit only. */ }
  }
  private later(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.flush(); }, delay);
  }
  private setStatus(status: SyncStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.notify();
  }
  private notify(): void { for (const listener of [...this.listeners]) listener(); }
}

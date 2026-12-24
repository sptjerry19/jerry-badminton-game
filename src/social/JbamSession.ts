import { JbamError, type JbamClient } from './JbamClient';
import { readToken, SessionVault, tokenAccount } from './SessionVault';

export interface JbamUser { readonly id: number; readonly name: string; readonly email: string; readonly avatar: string | null }
/** `checking`: a token is stored but its member is not known yet. */
export interface SessionState { readonly status: 'signed-out' | 'checking' | 'signed-in'; readonly user: JbamUser | null }
export interface Registration { name: string; email: string; phone?: string; password: string; password_confirmation: string }
interface AuthPayload { access_token: string; user: Record<string, unknown> }
type Locks = Pick<LockManager, 'request'>;
export interface SessionDeps {
  client: JbamClient; vault: SessionVault;
  /** Source of `storage`, `online`, `focus` and `visibilitychange`: the window. */
  events: EventTarget;
  locks?: Locks;
}

/** Same lock as Jbam's web app, so only one tab renews at a time. */
const LOCK = 'bm-auth-refresh';
const LEAD_MS = 5 * 60_000, LEAD_SHARE = .2;
/** Keep the lock this long after writing a token: the next tab can get the lock before it sees the write. */
const LOCK_HOLD_MS = 100;
/** Wait after a failed renewal, and the least time between two renewals. */
const RETRY_MS = 30_000;
/** How long another tab may take to write the member that goes with a new token. */
const SETTLE_MS = 1000;
const MAX_TIMER_MS = 2 ** 31 - 1;

/** Milliseconds until a token should be renewed: 5 minutes ahead, or 20% of a session under 25 minutes. Null when unknown. */
export function renewDelay(token: string, serverNow: number): number | null {
  const info = readToken(token);
  if (!info) return null;
  const lead = Math.min(LEAD_MS, (info.expiresAt - info.issuedAt) * LEAD_SHARE);
  return Math.max(0, info.expiresAt - lead - serverNow);
}
function toUser(value: Record<string, unknown> | null): JbamUser | null {
  const id = Number(value?.id);
  if (!value || !Number.isSafeInteger(id) || id <= 0) return null;
  const avatar = (value.member as { avatar?: unknown } | null)?.avatar;
  return { id, name: typeof value.name === 'string' && value.name.trim() ? value.name : 'Thành viên', email: typeof value.email === 'string' ? value.email : '',
    avatar: typeof avatar === 'string' && avatar ? avatar : null };
}

/** The Jbam sign-in shared by every tab of this origin. */
export class JbamSession {
  state: SessionState = { status: 'signed-out', user: null };
  private readonly client: JbamClient;
  private readonly vault: SessionVault;
  private readonly events: EventTarget;
  private readonly locks?: Locks;
  private readonly listeners = new Set<(state: SessionState) => void>();
  private readonly stop = new AbortController();
  private renewal?: { token: string; done: Promise<string | null> };
  private timer?: ReturnType<typeof setTimeout>;
  private settling?: ReturnType<typeof setTimeout>;
  private lastRenewal = -Infinity;
  /** Server clock minus this device's clock, learned from a fresh token. */
  private skew = 0;

  constructor({ client, vault, events, locks = globalThis.navigator?.locks }: SessionDeps) {
    this.client = client; this.vault = vault; this.events = events; this.locks = locks;
    client.recover = token => this.renew(token);
    client.refused = token => this.end(token);
  }
  get user(): JbamUser | null { return this.state.user; }
  /** Called with the new state after sign-in, sign-out, an account change or a new name or avatar. */
  subscribe(listener: (state: SessionState) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Pick up the stored session, renew it when it is due and refresh the member. Never rejects. */
  async start(): Promise<void> {
    const options = { signal: this.stop.signal };
    this.events.addEventListener('storage', event => {
      const { key } = event as StorageEvent;
      if (key === null || key.startsWith('bm_')) this.adopt();
    }, options);
    // Timers sleep in a background tab, so check again when it returns.
    for (const name of ['online', 'focus', 'visibilitychange']) this.events.addEventListener(name, () => this.adopt(), options);
    this.adopt(false);
    const token = this.vault.token();
    try {
      if (token && renewDelay(token, this.serverNow()) === 0) await this.renew(token);
      if (this.vault.token()) await this.loadUser();
    } catch { /* Offline or Jbam is down: keep the session and try again later. */ }
    if (!this.stop.signal.aborted) this.adopt();
  }
  /** Sign in for this game and every Jbam tab. */
  async login(email: string, password: string): Promise<void> { await this.enter('/login', { email: email.trim(), password }); }
  /** Create a Jbam account and sign in with it. */
  async register(form: Registration): Promise<void> { await this.enter('/register', { ...form, phone: form.phone || undefined }); }
  /** Sign out here and in every Jbam tab. Works offline; then the server copy just runs out. */
  async logout(): Promise<void> {
    const token = this.vault.token();
    this.vault.clear();
    this.adopt();
    if (token) await this.client.request('POST', '/logout', { as: { token }, keepalive: true }).catch(() => {});
  }
  dispose(): void {
    this.stop.abort(); this.listeners.clear();
    clearTimeout(this.timer); clearTimeout(this.settling);
  }

  /** The stored token, or a renewed one in place of one that was refused. Null when signed out; rejects when it cannot tell now. */
  async accessToken(refused: string | null): Promise<string | null> { return refused ? this.renew(refused) : this.vault.token(); }
  /** Exchange a token once across calls and tabs. Returns the stored token afterwards, or null when signed out. */
  renew(token: string): Promise<string | null> {
    if (this.renewal?.token === token) return this.renewal.done;
    const done = (this.locks ? this.underLock(this.locks, token) : this.exchange(token))
      .finally(() => { if (this.renewal?.done === done) this.renewal = undefined; });
    this.renewal = { token, done };
    return done;
  }
  /** Resolves as soon as the token is known; the lock itself is let go a little later. */
  private underLock(locks: Locks, token: string): Promise<string | null> {
    return new Promise((resolve, reject) => {
      locks.request(LOCK, async () => {
        const result = await this.exchange(token);
        resolve(result);
        if (result !== token) await new Promise(release => setTimeout(release, LOCK_HOLD_MS));
      }).catch(reject);
    });
  }
  private async exchange(token: string): Promise<string | null> {
    // Another tab may have renewed, signed out or changed account while this one waited.
    if (this.vault.token() !== token) return this.vault.token();
    this.lastRenewal = Date.now();
    try {
      const answer = await this.client.request<AuthPayload>('POST', '/refresh', { as: { token } });
      if (this.vault.token() === token) this.store(answer);
    } catch (error) {
      if (!(error instanceof JbamError) || (error.status !== 401 && error.status !== 403)) throw error;
      this.end(token);
    }
    return this.vault.token();
  }
  private async enter(path: string, body: object): Promise<void> {
    this.store(await this.client.request<AuthPayload>('POST', path, { as: 'public', body }));
  }
  private store(answer: AuthPayload): void {
    if (typeof answer?.access_token !== 'string' || !toUser(answer.user)) throw new JbamError('server', 'Jbam trả lời không đúng định dạng.');
    const info = readToken(answer.access_token);
    if (info) this.skew = info.issuedAt - Date.now();
    this.vault.save(answer.access_token, answer.user);
    this.adopt();
  }
  /** Drop the session only while the refused token is still the stored one. */
  private end(token: string): void {
    if (this.vault.token() !== token) return;
    this.vault.clear();
    this.adopt();
  }
  private async loadUser(): Promise<void> {
    const user = await this.client.get<Record<string, unknown>>('/me'), account = this.vault.account();
    if (toUser(user) && (account === null || account === String(user.id))) { this.vault.saveUser(user); this.adopt(); }
  }

  private serverNow(): number { return Date.now() + this.skew; }
  /** Follow whatever is stored now, by this tab or another. */
  private adopt(lookUp = true): void {
    const token = this.vault.token(), stored = token ? toUser(this.vault.user()) : null, account = tokenAccount(token);
    const user = stored && (account === null || account === String(stored.id)) ? stored : null;
    const next: SessionState = { status: !token ? 'signed-out' : user ? 'signed-in' : 'checking', user };
    clearTimeout(this.settling);
    if (next.status === 'checking' && lookUp) this.settling = setTimeout(() => { void this.loadUser().catch(() => {}); }, SETTLE_MS);
    this.schedule(token);
    if (JSON.stringify(next) === JSON.stringify(this.state)) return;
    this.state = next;
    for (const listener of [...this.listeners]) listener(next);
  }
  private schedule(token: string | null): void {
    clearTimeout(this.timer);
    const due = token && !this.stop.signal.aborted ? renewDelay(token, this.serverNow()) : null;
    if (!token || due === null) return;
    const delay = Math.max(due, this.lastRenewal + RETRY_MS - Date.now());
    this.timer = setTimeout(() => {
      if (delay > MAX_TIMER_MS) this.schedule(token);
      else void this.renew(token).catch(() => this.schedule(this.vault.token()));
    }, Math.min(delay, MAX_TIMER_MS));
  }
}

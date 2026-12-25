import type { JbamClient } from './JbamClient';
import type { JbamSession } from './JbamSession';

export interface RealtimeConfig { key: string; wsHost: string; wsPort: number; wssPort: number; forceTLS: boolean }
/** Read Reverb settings with the same fallbacks as Jbam's web app. Null when realtime is not set up. */
export function realtimeConfig(env: Record<string, unknown>, location: Pick<Location, 'protocol' | 'hostname' | 'port'>): RealtimeConfig | null {
  const text = (name: string) => typeof env[name] === 'string' ? env[name] as string : '';
  const key = text('VITE_REVERB_APP_KEY'), port = Number(text('VITE_REVERB_PORT'));
  if (!key) return null;
  const forceTLS = (text('VITE_REVERB_SCHEME') || location.protocol.replace(':', '')) === 'https';
  return { key, forceTLS, wsHost: text('VITE_REVERB_HOST') || location.hostname, wsPort: port || (forceTLS ? 443 : Number(location.port) || 80), wssPort: port || 443 };
}

type Bindable = { bind(event: string, handler: (data?: any) => void): unknown };
/** The part of pusher-js used here. */
export interface PusherLike { connection: Bindable; subscribe(channel: string): Bindable; unsubscribe(channel: string): void; disconnect(): void }
export type PusherClass = new (key: string, options: any) => PusherLike;

export const serverEvents = ['MessageSent', 'MessageRead', 'ConversationChanged', 'NotificationChanged'] as const;
/** Events carry ids only. `resync`: something may have been missed, load again. */
export type RealtimeEvent = { type: 'resync' }
  | { type: (typeof serverEvents)[number]; conversation_id?: number; message_id?: number; reader_id?: number };
export interface SocialCounts { readonly messages: number; readonly notifications: number }
export interface RealtimeDeps {
  client: JbamClient; session: JbamSession; config: RealtimeConfig | null;
  /** Source of `online` and `visibilitychange`: the window. */
  events: EventTarget;
  load?: () => Promise<PusherClass>; hidden?: () => boolean;
}
const POLL_MS = 30_000, COUNT_DELAY_MS = 250, NONE: SocialCounts = { messages: 0, notifications: 0 };

/** New messages and unread counts, over Reverb when possible and by polling otherwise. */
export class JbamRealtime {
  counts = NONE;
  /** True while the private channel delivers events. */
  connected = false;
  private readonly deps: Required<RealtimeDeps>;
  private readonly listeners = new Set<(event: RealtimeEvent) => void>();
  private readonly countListeners = new Set<(counts: SocialCounts) => void>();
  private readonly arrivalListeners = new Set<() => void>();
  /** The unread messages of this member are known, so more of them are new ones. */
  private counted = false;
  private readonly stop = new AbortController();
  private userId: number | null = null;
  private generation = 0;
  private pusher?: PusherLike;
  private refused = false;
  private paused = false;
  private poll?: ReturnType<typeof setTimeout>;
  private counting?: ReturnType<typeof setTimeout>;

  constructor(deps: RealtimeDeps) {
    this.deps = {
      load: async () => (await import('pusher-js')).default as unknown as PusherClass,
      hidden: () => globalThis.document?.hidden ?? false, ...deps,
    };
    const { signal } = this.stop, unsubscribe = deps.session.subscribe(() => this.follow());
    signal.addEventListener('abort', unsubscribe);
    for (const name of ['online', 'visibilitychange'])
      deps.events.addEventListener(name, () => { if (this.userId !== null && !this.paused && !this.deps.hidden()) this.resync(); }, { signal });
    this.follow();
  }
  subscribe(listener: (event: RealtimeEvent) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  /** Called when unread counts change; both are 0 when signed out. */
  onCounts(listener: (counts: SocialCounts) => void): () => void {
    this.countListeners.add(listener);
    return () => { this.countListeners.delete(listener); };
  }
  /** Called when somebody else's message has come in: the unread count has grown. Not for what was waiting at sign-in, and not while paused. */
  onArrival(listener: () => void): () => void {
    this.arrivalListeners.add(listener);
    return () => { this.arrivalListeners.delete(listener); };
  }
  /** Stop polling, for example during a match. An open socket stays open. */
  pause(): void { this.paused = true; clearTimeout(this.poll); }
  /** Poll again, starting now. */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    if (this.userId !== null) this.resync();
    this.schedule();
  }
  /** Ask for the unread counts soon; calls close together become one request. */
  refreshCounts(): void {
    clearTimeout(this.counting);
    const generation = this.generation;
    if (this.userId !== null) this.counting = setTimeout(() => {
      this.deps.client.get<SocialCounts>('/me/social-counts').then(answer => {
        if (generation !== this.generation) return;
        const messages = Number(answer?.messages) || 0, arrived = this.counted && !this.paused && messages > this.counts.messages;
        this.counted = true;
        this.setCounts({ messages, notifications: Number(answer?.notifications) || 0 });
        if (arrived) for (const listener of [...this.arrivalListeners]) listener();
      }).catch(() => { /* Keep the last counts; the next poll or event asks again. */ });
    }, COUNT_DELAY_MS);
  }
  dispose(): void { this.stop.abort(); this.leave(); this.listeners.clear(); this.countListeners.clear(); this.arrivalListeners.clear(); }

  private follow(): void {
    const { user, status } = this.deps.session.state;
    if (status === 'checking' || (user?.id ?? null) === this.userId) return;
    this.leave();
    this.userId = user?.id ?? null;
    this.setCounts(NONE);
    if (this.userId === null) return;
    this.refreshCounts();
    this.schedule();
    void this.connect();
  }
  private leave(): void {
    this.generation++;
    clearTimeout(this.poll); clearTimeout(this.counting);
    this.pusher?.disconnect();
    this.pusher = undefined; this.connected = false; this.refused = false; this.counted = false; this.userId = null;
  }
  private async connect(): Promise<void> {
    const { config, load, client } = this.deps, generation = this.generation;
    if (!config) return;
    let Pusher: PusherClass;
    try { Pusher = await load(); } catch { return; }
    if (generation !== this.generation || this.pusher) return;
    const { key, ...address } = config;
    const pusher = this.pusher = new Pusher(key, {
      ...address, cluster: '', enabledTransports: ['ws', 'wss'],
      channelAuthorization: {
        customHandler: ({ socketId, channelName }: { socketId: string; channelName: string }, done: (error: Error | null, data: unknown) => void) => {
          client.post('/broadcasting/auth', { socket_id: socketId, channel_name: channelName })
            .then(data => done(null, data), error => done(error, null));
        },
      },
    });
    pusher.connection.bind('state_change', ({ current }: { current: string }) => {
      // `connected` only opens the socket; events flow once the channel is authorised.
      if (generation === this.generation && current !== 'connected') this.setConnected(false);
    });
    this.join(pusher, generation);
  }
  private join(pusher: PusherLike, generation: number): void {
    const channel = pusher.subscribe('private-users.' + this.userId), on = (event: string, handler: (data?: any) => void) =>
      channel.bind(event, data => { if (generation === this.generation) handler(data); });
    on('pusher:subscription_succeeded', () => { this.setConnected(true); this.resync(); });
    on('pusher:subscription_error', () => { this.refused = true; this.setConnected(false); });
    for (const type of serverEvents) on(type, data => {
      this.emit({ ...data, type });
      if (type !== 'ConversationChanged') this.refreshCounts();
    });
  }
  private setConnected(connected: boolean): void {
    if (this.connected === connected) return;
    this.connected = connected;
    this.schedule();
  }
  private schedule(): void {
    clearTimeout(this.poll);
    if (this.userId === null || this.connected || this.paused) return;
    this.poll = setTimeout(() => {
      if (!this.deps.hidden()) this.resync();
      if (this.pusher && this.refused) {
        this.refused = false;
        this.pusher.unsubscribe('private-users.' + this.userId);
        this.join(this.pusher, this.generation);
      } else if (!this.pusher) void this.connect();
      this.schedule();
    }, POLL_MS);
  }
  private resync(): void { this.emit({ type: 'resync' }); this.refreshCounts(); }
  private emit(event: RealtimeEvent): void { for (const listener of [...this.listeners]) listener(event); }
  private setCounts(counts: SocialCounts): void {
    if (counts.messages === this.counts.messages && counts.notifications === this.counts.notifications) return;
    this.counts = counts;
    for (const listener of [...this.countListeners]) listener(counts);
  }
}

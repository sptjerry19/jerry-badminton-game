import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JbamRealtime, realtimeConfig, type PusherLike } from '../../src/social/JbamRealtime';
import { JbamClient } from '../../src/social/JbamClient';
import { JbamSession } from '../../src/social/JbamSession';
import { SessionVault, TOKEN_KEY, USER_KEY } from '../../src/social/SessionVault';
import { deferred, fakeFetch, jwt, member, MemoryStorage, NOW, settle } from './fakes';

class Emitter {
  private readonly handlers = new Map<string, ((data?: any) => void)[]>();
  bind(event: string, fn: (data?: any) => void) { this.handlers.set(event, [...this.handlers.get(event) ?? [], fn]); return this; }
  emit(event: string, data?: any) { for (const fn of this.handlers.get(event) ?? []) fn(data); }
}
class FakePusher implements PusherLike {
  static made: FakePusher[] = [];
  readonly connection = new Emitter(); readonly channels: Record<string, Emitter> = {}; closed = false; subscribed = 0;
  constructor(readonly key: string, readonly options: any) { FakePusher.made.push(this); }
  subscribe(name: string) { this.subscribed++; return this.channels[name] ??= new Emitter(); }
  unsubscribe(name: string) { delete this.channels[name]; }
  disconnect() { this.closed = true; }
}
const config = { key: 'k', wsHost: 'h', wsPort: 80, wssPort: 443, forceTLS: true };
function setup(options: { config?: typeof config | null; load?: () => Promise<any>; signedIn?: boolean } = {}) {
  FakePusher.made = [];
  const storage = new MemoryStorage(), vault = new SessionVault(() => storage), events = new EventTarget();
  const server = { messages: 2 };
  const { fetch, calls } = fakeFetch(call => call.path === '/api/me/social-counts' ? { data: { messages: server.messages, notifications: 1 } }
    : call.path === '/api/broadcasting/auth' ? { raw: '{"auth":"k:s"}' } : { data: member(call.token === jwt(2) ? 2 : 1) });
  const client = new JbamClient({ fetch, vault }), session = new JbamSession({ client, vault, events });
  const load = vi.fn(options.load ?? (async () => FakePusher));
  const realtime = new JbamRealtime({ client, session, events, config: options.config === undefined ? config : options.config, load });
  const signIn = async (id: number) => {
    storage.setItem(USER_KEY, JSON.stringify(member(id))); storage.setItem(TOKEN_KEY, jwt(id));
    events.dispatchEvent(Object.assign(new Event('storage'), { key: TOKEN_KEY })); await settle();
  };
  void session.start();
  return { realtime, session, load, signIn, calls, server, events, storage, counts: () => calls.filter(call => call.path === '/api/me/social-counts').length };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe('JbamRealtime', () => {
  it('uses Jbam’s fallbacks for host, port and scheme', () => {
    expect(realtimeConfig({ VITE_REVERB_APP_KEY: 'a' }, { protocol: 'https:', hostname: 'jbam', port: '' })).toEqual({ key: 'a', wsHost: 'jbam', wsPort: 443, wssPort: 443, forceTLS: true });
    expect(realtimeConfig({ VITE_REVERB_APP_KEY: 'a', VITE_REVERB_HOST: 'ws', VITE_REVERB_PORT: '6001', VITE_REVERB_SCHEME: 'http' }, { protocol: 'https:', hostname: 'jbam', port: '' }))
      .toEqual({ key: 'a', wsHost: 'ws', wsPort: 6001, wssPort: 6001, forceTLS: false });
    expect(realtimeConfig({ VITE_REVERB_APP_KEY: 'a' }, { protocol: 'http:', hostname: 'l', port: '5181' })).toMatchObject({ wsPort: 5181, forceTLS: false });
    expect(realtimeConfig({}, { protocol: 'http:', hostname: 'l', port: '' })).toBeNull();
  });
  it('loads the library only after sign-in and authorises its private channel with a fresh token', async () => {
    const t = setup();
    await settle();
    expect(t.load).not.toHaveBeenCalled();
    await t.signIn(1);
    const pusher = FakePusher.made[0]!;
    expect(Object.keys(pusher.channels)).toEqual(['private-users.1']);
    t.storage.setItem(TOKEN_KEY, jwt(1, { id: 'renewed' }));
    const answer = vi.fn();
    pusher.options.channelAuthorization.customHandler({ socketId: '1.2', channelName: 'private-users.1' }, answer);
    await settle();
    expect(answer).toHaveBeenCalledWith(null, { auth: 'k:s' });
    expect(t.calls.at(-1)).toMatchObject({ path: '/api/broadcasting/auth', token: jwt(1, { id: 'renewed' }), body: { socket_id: '1.2', channel_name: 'private-users.1' } });
  });
  it('passes events on, updates counts and stops polling once connected', async () => {
    const t = setup(), seen: any[] = [];
    t.realtime.subscribe(event => seen.push(event));
    await t.signIn(1);
    const channel = FakePusher.made[0]!.channels['private-users.1']!;
    channel.emit('pusher:subscription_succeeded'); await vi.advanceTimersByTimeAsync(1000);
    expect([t.realtime.connected, t.realtime.counts.messages]).toEqual([true, 2]);
    const before = t.counts(); t.server.messages = 3;
    channel.emit('MessageSent', { conversation_id: 7, message_id: 9 }); await vi.advanceTimersByTimeAsync(1000);
    expect(seen).toEqual([{ type: 'resync' }, { conversation_id: 7, message_id: 9, type: 'MessageSent' }]);
    expect([t.counts(), t.realtime.counts.messages]).toEqual([before + 1, 3]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(t.counts()).toBe(before + 1);
  });
  it.each([['no key', { config: null }], ['a library that fails to load', { load: async () => { throw new Error('chunk'); } }]])('polls every 30 s with %s, except in a match', async (_, options) => {
    const t = setup(options);
    await t.signIn(1);
    await vi.advanceTimersByTimeAsync(1000);
    const first = t.counts();
    expect(first).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.counts()).toBe(first + 2);
    t.realtime.pause();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(t.counts()).toBe(first + 2);
    t.realtime.resume(); await vi.advanceTimersByTimeAsync(1000);
    expect(t.counts()).toBe(first + 3);
  });
  it('polls again when the socket drops or the channel is refused, and subscribes again', async () => {
    const t = setup();
    await t.signIn(1);
    const pusher = FakePusher.made[0]!;
    pusher.channels['private-users.1']!.emit('pusher:subscription_succeeded');
    pusher.connection.emit('state_change', { previous: 'connected', current: 'unavailable' });
    expect(t.realtime.connected).toBe(false);
    const before = t.counts();
    await vi.advanceTimersByTimeAsync(31_000);
    expect(t.counts()).toBeGreaterThan(before);
    pusher.connection.emit('state_change', { previous: 'unavailable', current: 'connected' });
    pusher.channels['private-users.1']!.emit('pusher:subscription_error', {});
    const tries = pusher.subscribed;
    await vi.advanceTimersByTimeAsync(31_000);
    expect(pusher.subscribed).toBe(tries + 1);
  });
  it('leaves the old channel and clears the counts when the account changes', async () => {
    const t = setup(), seen: any[] = [];
    await t.signIn(1);
    const first = FakePusher.made[0]!, channel = first.channels['private-users.1']!;
    channel.emit('pusher:subscription_succeeded'); await vi.advanceTimersByTimeAsync(1000);
    await t.signIn(2);
    t.realtime.subscribe(event => seen.push(event));
    channel.emit('MessageSent', { conversation_id: 1 });
    expect([first.closed, seen.length]).toEqual([true, 0]);
    expect(Object.keys(FakePusher.made[1]!.channels)).toEqual(['private-users.2']);
    await t.session.logout();
    expect(t.realtime.counts).toEqual({ messages: 0, notifications: 0 });
  });
  it('D07-02: tells of a new message once, never of what was waiting at sign-in, of reading, or during a match', async () => {
    const t = setup(), arrived = vi.fn();
    t.realtime.onArrival(arrived);
    await t.signIn(1);
    const channel = FakePusher.made[0]!.channels['private-users.1']!, hear = async (event: string, messages: number) => {
      t.server.messages = messages; channel.emit(event, { conversation_id: 1 }); await vi.advanceTimersByTimeAsync(1000);
    };
    channel.emit('pusher:subscription_succeeded'); await vi.advanceTimersByTimeAsync(1000);
    expect([t.realtime.counts.messages, arrived.mock.calls.length]).toEqual([2, 0]);
    await hear('MessageSent', 3); expect(arrived).toHaveBeenCalledTimes(1);
    // An own message, or one from a blocked member, leaves the count as it is.
    await hear('MessageSent', 3); await hear('MessageRead', 0);
    t.realtime.pause(); await hear('MessageSent', 1); t.realtime.resume(); await vi.advanceTimersByTimeAsync(1000);
    expect([t.realtime.counts.messages, arrived.mock.calls.length]).toEqual([1, 1]);
    await t.signIn(2); await vi.advanceTimersByTimeAsync(1000);
    expect([t.realtime.counts.messages, arrived.mock.calls.length]).toEqual([1, 1]);
  });
  it('does not connect for a member who signed out while the library loaded', async () => {
    const library = deferred<any>(), t = setup({ load: () => library.promise });
    await t.signIn(1); await t.session.logout();
    library.resolve(FakePusher); await settle();
    expect(FakePusher.made).toHaveLength(0);
  });
});

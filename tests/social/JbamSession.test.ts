import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JbamClient } from '../../src/social/JbamClient';
import { JbamSession, renewDelay } from '../../src/social/JbamSession';
import { SessionVault, TOKEN_KEY, USER_KEY } from '../../src/social/SessionVault';
import { deferred, fakeFetch, jwt, member, MemoryStorage, NOW, settle, type Handler } from './fakes';

const MIN = 60_000;
function tab(storage: MemoryStorage, handler: Handler, locks: any = { request: (_: string, run: () => unknown) => run() }) {
  const events = new EventTarget(), vault = new SessionVault(() => storage), { fetch, calls } = fakeFetch(handler);
  const client = new JbamClient({ fetch, vault }), session = new JbamSession({ client, vault, events, locks });
  const seen: (number | null)[] = [];
  session.subscribe(state => seen.push(state.user?.id ?? null));
  const storageEvent = () => events.dispatchEvent(Object.assign(new Event('storage'), { key: TOKEN_KEY }));
  return { events, vault, client, session, calls, seen, storageEvent };
}
function signedIn(token: string, id = 1) {
  const storage = new MemoryStorage();
  storage.setItem(TOKEN_KEY, token); storage.setItem(USER_KEY, JSON.stringify(member(id)));
  return storage;
}
const payload = (token: string, id = 1) => ({ data: { access_token: token, token_type: 'bearer', expires_in: 3600, user: member(id) } });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe('renewDelay', () => {
  it('leads by five minutes, or a fifth of a short session', () => {
    expect(renewDelay(jwt(1), NOW)).toBe(55 * MIN);
    expect(renewDelay(jwt(1, { expires: 600 }), NOW)).toBe(8 * MIN);
    expect(renewDelay(jwt(1, { issued: -7200, expires: -3600 }), NOW)).toBe(0);
    expect(renewDelay('opaque', NOW)).toBeNull();
  });
  it('measures a renewed session from its own start, since renewal keeps the first iat', () => {
    expect(renewDelay(jwt(1, { first: -86_400, issued: 0, expires: 600 }), NOW)).toBe(8 * MIN);
  });
});

describe('JbamSession', () => {
  it('stays a guest and calls nothing without a token', async () => {
    const t = tab(new MemoryStorage(), () => ({}));
    await t.session.start();
    expect(t.session.state).toEqual({ status: 'signed-out', user: null });
    expect(t.calls).toHaveLength(0);
  });
  it('shows the stored member at once and refreshes the profile', async () => {
    const storage = signedIn(jwt(1)), t = tab(storage, () => ({ data: { ...member(1, 'Tên mới'), member: { avatar: '/a.png' } } }));
    const started = t.session.start();
    expect(t.session.state.user?.name).toBe('Người 1');
    await started;
    expect(t.session.state.user).toMatchObject({ name: 'Tên mới', avatar: '/a.png' });
    expect(JSON.parse(storage.getItem(USER_KEY)!).name).toBe('Tên mới');
  });
  it('renews an expired token on start instead of signing out', async () => {
    const old = jwt(1, { issued: -7200, expires: -3600 }), next = jwt(1, { id: 'n' }), storage = signedIn(old);
    const t = tab(storage, call => call.path === '/api/refresh' ? payload(next) : { data: member(1) });
    await t.session.start();
    expect(t.calls.map(call => [call.path, call.token])).toEqual([['/api/refresh', old], ['/api/me', next]]);
    expect(storage.getItem(TOKEN_KEY)).toBe(next);
  });
  it('signs out when the server refuses to renew', async () => {
    const storage = signedIn(jwt(1, { issued: -7200, expires: -3600 })), t = tab(storage, () => ({ status: 401 }));
    await t.session.start();
    expect(t.session.state.status).toBe('signed-out');
    expect([...storage.map.keys()]).toEqual([]);
  });
  it.each([['no network', () => new TypeError('offline')], ['a server error', () => ({ status: 503 })]])('keeps the session on %s', async (_, reply) => {
    const old = jwt(1, { issued: -7200, expires: -3600 }), storage = signedIn(old), t = tab(storage, reply as Handler);
    await t.session.start();
    expect(storage.getItem(TOKEN_KEY)).toBe(old);
    expect(t.session.state.user?.id).toBe(1);
  });
  it('renews ahead of expiry, and once for parallel 401s', async () => {
    const next = jwt(1, { id: 'n', issued: 3300, expires: 6900 }), storage = signedIn(jwt(1));
    const t = tab(storage, call => call.path === '/api/refresh' ? payload(next) : call.token === next ? { data: member(1) } : { status: 401 });
    await Promise.all([t.client.get('/me'), t.client.get('/me')]);
    expect(t.calls.filter(call => call.path === '/api/refresh')).toHaveLength(1);
    storage.setItem(TOKEN_KEY, jwt(1));
    const u = tab(storage, call => call.path === '/api/refresh' ? payload(next) : { data: member(1) });
    await u.session.start();
    await vi.advanceTimersByTimeAsync(55 * MIN - 1000);
    expect(u.calls.some(call => call.path === '/api/refresh')).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect(u.calls.filter(call => call.path === '/api/refresh')).toHaveLength(1);
  });
  it('takes the token another tab renewed instead of ending the session', async () => {
    const storage = signedIn(jwt(1)), next = jwt(1, { id: 'other-tab' });
    const t = tab(storage, call => {
      if (call.token === next) return { data: 'ok' };
      storage.setItem(TOKEN_KEY, next);
      return { status: 401 };
    });
    expect(await t.client.get('/x')).toBe('ok');
    expect(t.calls.map(call => call.path)).toEqual(['/api/x', '/api/x']);
    expect(storage.getItem(TOKEN_KEY)).toBe(next);
  });
  it('does not restore a session that ended while it was being renewed', async () => {
    const storage = signedIn(jwt(1)), answer = deferred<any>(), t = tab(storage, () => answer.promise);
    const renewed = t.session.renew(jwt(1));
    await settle();
    storage.map.clear(); t.storageEvent();
    answer.resolve(payload(jwt(1, { id: 'late' })));
    expect(await renewed).toBeNull();
    expect(storage.map.size).toBe(0);
  });
  it('does not renew in a loop when the clock of this device is wrong', async () => {
    const storage = signedIn(jwt(1, { issued: -90_000, expires: -86_400 }));
    let n = 0;
    const t = tab(storage, call => call.path === '/api/refresh' ? payload(jwt(1, { id: String(++n), issued: -86_400, expires: -82_800 })) : { data: member(1) });
    await t.session.start();
    await vi.advanceTimersByTimeAsync(50 * MIN);
    expect(n).toBe(1);
  });
  it('follows sign-in, account change and sign-out in another tab', async () => {
    const storage = new MemoryStorage(), t = tab(storage, call => ({ data: member(call.token === jwt(2) ? 2 : 1) }));
    await t.session.start();
    storage.setItem(USER_KEY, JSON.stringify(member(1))); storage.setItem(TOKEN_KEY, jwt(1)); t.storageEvent();
    expect(t.session.state.user?.id).toBe(1);
    storage.setItem(TOKEN_KEY, jwt(2)); t.storageEvent();
    expect(t.session.state).toEqual({ status: 'checking', user: null });
    storage.setItem(USER_KEY, JSON.stringify(member(2))); t.storageEvent();
    expect(t.session.state.user?.id).toBe(2);
    storage.map.clear(); t.storageEvent();
    expect(t.session.state.status).toBe('signed-out');
    expect(t.seen).toEqual([1, null, 2, null]);
  });
  it('asks the server who the token belongs to when no matching profile follows', async () => {
    const storage = signedIn(jwt(2), 1), t = tab(storage, () => ({ data: member(2) }));
    const started = t.session.start();
    expect(t.session.state.user).toBeNull();
    await started;
    expect(t.session.state.user?.id).toBe(2);
  });
  it('signs in and registers without touching a stored session on refusal', async () => {
    const storage = signedIn(jwt(1)), t = tab(storage, call => call.path === '/api/login' && call.body.password === 'dung' ? payload(jwt(2), 2) : { status: 401 });
    await expect(t.session.login('a@b.vn', 'sai')).rejects.toMatchObject({ kind: 'auth' });
    expect(storage.getItem(TOKEN_KEY)).toBe(jwt(1));
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0]!.token).toBeNull();
    await t.session.login(' a@b.vn ', 'dung');
    expect(t.calls[1]!.body).toEqual({ email: 'a@b.vn', password: 'dung' });
    expect(t.session.state.user?.id).toBe(2);
    expect(JSON.parse(storage.getItem(USER_KEY)!).id).toBe(2);
  });
  it('signs out locally at once and kills the token on the server', async () => {
    const storage = signedIn(jwt(1)), t = tab(storage, () => new TypeError('offline'));
    const done = t.session.logout();
    expect(storage.map.size).toBe(0);
    await done;
    expect(t.calls[0]).toMatchObject({ method: 'POST', path: '/api/logout', token: jwt(1) });
    expect(t.session.state.status).toBe('signed-out');
  });
  it('renews under Jbam’s lock, lets go 100 ms after the write, and leaves the next tab nothing to do', async () => {
    const storage = signedIn(jwt(1)), next = jwt(1, { id: 'n' }), names: string[] = [];
    let queue: Promise<unknown> = Promise.resolve(), held = 0;
    const locks = { request: (name: string, run: () => Promise<unknown>) => {
      names.push(name);
      return queue = queue.catch(() => {}).then(async () => { held++; try { return await run(); } finally { held--; } });
    } };
    const a = tab(storage, () => payload(next), locks), b = tab(storage, () => payload(jwt(1, { id: 'twice' })), locks);
    const first = a.session.renew(jwt(1)), second = b.session.renew(jwt(1));
    expect(await first).toBe(next);
    await vi.advanceTimersByTimeAsync(99);
    expect([held, b.calls.length]).toEqual([1, 0]);
    await vi.advanceTimersByTimeAsync(1);
    expect(await second).toBe(next);
    expect(b.calls).toHaveLength(0);
    expect(names).toEqual(['bm-auth-refresh', 'bm-auth-refresh']);
    expect(JSON.parse(storage.getItem(USER_KEY)!).id).toBe(1);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasProgress, mergeProgress, parseProgress, progress, type ProgressData } from '../../src/social/mergeProgress';
import { ProgressSync, type LocalProgress } from '../../src/social/ProgressSync';
import { JbamClient } from '../../src/social/JbamClient';
import { JbamSession } from '../../src/social/JbamSession';
import { SessionVault, TOKEN_KEY, USER_KEY } from '../../src/social/SessionVault';
import { localProgress } from '../../src/social/localProgress';
import { GuestProfileStore } from '../../src/profile/GuestProfileStore';
import { defaultOutfit, type Outfit } from '../../src/wardrobe/WardrobeCatalog';
import { WardrobeStore } from '../../src/wardrobe/WardrobeStore';
import { deferred, fakeFetch, jwt, member, MemoryStorage, NOW, settle, type Handler } from './fakes';

const match = (id: string, at = 0) => ({ id, for: 21, against: 10, at });
const yellow = { ...defaultOutfit(), shirt: 'shirt-preview' }, night = { ...defaultOutfit(), racket: 'racket-b' };

describe('mergeProgress', () => {
  const a = progress({ academy: { 1: 3, 2: 1 }, academyBest: { 1: { correct: 10, smashKmh: 0 } }, purchased: ['shirt-preview'], recent: [match('m2', 20), match('m1', 10)], equipped: yellow, outfitAt: 5 });
  const b = progress({ academy: { 2: 2, 3: 0 }, academyBest: { 1: { correct: 8, smashKmh: 210 } }, purchased: ['racket-d'], recent: [match('m3', 30), match('m1', 10)], equipped: night, outfitAt: 9 });
  it('keeps the best lessons, every purchase, all matches and the newest outfit', () => {
    expect(mergeProgress(a, b)).toEqual(progress({
      academy: { 1: 3, 2: 2, 3: 0 }, academyBest: { 1: { correct: 10, smashKmh: 210 } }, purchased: ['racket-d', 'shirt-preview'],
      recent: [match('m3', 30), match('m2', 20), match('m1', 10)], equipped: night, outfitAt: 9,
    }));
  });
  it('gives the same result in any order and when repeated', () => {
    const once = mergeProgress(a, b);
    expect(mergeProgress(b, a)).toEqual(once);
    expect(mergeProgress(once, a)).toEqual(once);
    expect(mergeProgress(a, progress({}))).toEqual(a);
  });
  it('keeps the twenty newest matches', () => {
    const many = (from: number) => progress({ recent: Array.from({ length: 20 }, (_, i) => match('m' + (from + i), from + i)) });
    const { recent } = mergeProgress(many(0), many(10));
    expect([recent.length, recent[0]!.id, recent[19]!.id]).toEqual([20, 'm29', 'm10']);
  });
  it('drops damaged fields from the server alone and refuses a newer format', () => {
    expect(parseProgress({ v: 1, academy: { 1: 3, 2: 9, 40: 1, x: 2 }, academyBest: { 1: { correct: 99, smashKmh: 1 } }, purchased: ['ok-1', '<b>', 5], recent: [{ id: 'a', for: 21, against: 3, at: 4 }, { id: 'a', for: 1, against: 1 }, null], equipped: 'x', outfitAt: 'y' }))
      .toEqual(progress({ academy: { 1: 3 }, purchased: ['ok-1'], recent: [{ id: 'a', for: 21, against: 3, at: 4 }] }));
    expect(parseProgress(null)).toEqual(progress({}));
    expect(parseProgress({ v: 2 })).toBeNull();
  });
  it('sees no progress in an untouched guest', () => {
    expect(hasProgress(progress({ equipped: defaultOutfit() }))).toBe(false);
    expect(hasProgress(progress({ academy: { 1: 0 } }))).toBe(true);
  });
});

class Locals implements LocalProgress {
  readonly records = new Map<string, ProgressData>();
  read(id: string) { return structuredClone(this.records.get(id) ?? progress({ equipped: defaultOutfit() })); }
  write(id: string, data: ProgressData) { this.records.set(id, structuredClone(data)); }
}
/** One member's row on the server, with the version rule of the real API. */
function server(rows: Record<number, { version: number; data: ProgressData | null }> = {}) {
  const row = (token: string | null) => rows[token === jwt(2) ? 2 : 1] ??= { version: 0, data: null };
  const handler: Handler = ({ method, path, token, body }) => {
    if (path === '/api/me') return { data: member(token === jwt(2) ? 2 : 1) };
    if (path !== '/api/me/game-progress') return {};
    const saved = row(token);
    if (method === 'GET') return { data: { ...saved } };
    if (body.version !== saved.version) return { status: 409, data: { ...saved } };
    saved.version++; saved.data = body.data;
    return { data: { version: saved.version } };
  };
  return { rows, handler };
}
function device(handler: Handler, storage = new MemoryStorage(), locals = new Locals(), guestId: string | (() => string) = 'default') {
  const dress = vi.fn(async (_: Outfit) => {});
  const vault = new SessionVault(() => storage), { fetch, calls } = fakeFetch(handler), events = new EventTarget();
  const client = new JbamClient({ fetch, vault }), session = new JbamSession({ client, vault, events });
  const sync = new ProgressSync({ client, session, local: locals, storage: () => storage, events, guestId, dress });
  const signIn = async (id: number) => {
    storage.setItem(USER_KEY, JSON.stringify(member(id))); storage.setItem(TOKEN_KEY, jwt(id));
    events.dispatchEvent(Object.assign(new Event('storage'), { key: TOKEN_KEY }));
    await settle();
  };
  const signOut = async () => { await session.logout(); await settle(); };
  void session.start();
  return { storage, locals, calls, client, session, sync, dress, signIn, signOut, puts: () => calls.filter(call => call.method === 'PUT') };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe('ProgressSync', () => {
  it('loads the account copy into the account’s own local id', async () => {
    const s = server({ 1: { version: 3, data: progress({ academy: { 1: 2 } }) } }), d = device(s.handler);
    await d.signIn(1);
    expect([...d.locals.records.keys()]).toEqual(['jbam-1']);
    expect(d.locals.read('jbam-1')).toMatchObject({ academy: { 1: 2 } });
    expect(d.puts()).toHaveLength(0);
    expect(d.sync.status).toBe('saved');
  });
  it('sends several quick changes once', async () => {
    const s = server(), d = device(s.handler);
    await d.signIn(1);
    for (const stars of [1, 2, 3]) { d.locals.write('jbam-1', progress({ academy: { 1: stars }, equipped: defaultOutfit() })); d.sync.changed(); }
    expect(d.sync.status).toBe('pending');
    await vi.advanceTimersByTimeAsync(5000);
    expect(d.puts()).toHaveLength(1);
    expect(s.rows[1]).toMatchObject({ version: 1, data: { academy: { 1: 3 } } });
  });
  it('merges with a newer copy after a conflict and saves both devices’ work', async () => {
    const s = server(), a = device(s.handler), b = device(s.handler);
    await a.signIn(1); await b.signIn(1);
    a.locals.write('jbam-1', progress({ academy: { 1: 3 } })); a.sync.changed(); await a.sync.flush();
    b.locals.write('jbam-1', progress({ academy: { 2: 1 } })); b.sync.changed(); await b.sync.flush();
    expect(s.rows[1]).toMatchObject({ version: 2, data: { academy: { 1: 3, 2: 1 } } });
    expect(b.locals.read('jbam-1').academy).toEqual({ 1: 3, 2: 1 });
  });
  it('F04: sends nothing when only clothes change, and carries what an older game saved unchanged for the wallet to read', async () => {
    const old = { purchased: ['shirt-preview'], equipped: yellow, outfitAt: 4 }, s = server({ 1: { version: 3, data: progress(old) } }), d = device(s.handler);
    await d.signIn(1);
    d.locals.write('jbam-1', progress({ purchased: ['racket-d'], equipped: night })); d.sync.changed(); await d.sync.flush();
    expect(d.puts()).toHaveLength(0);
    d.locals.write('jbam-1', progress({ academy: { 1: 3 }, equipped: night })); d.sync.changed(); await d.sync.flush();
    expect(s.rows[1]).toEqual({ version: 4, data: progress({ ...old, academy: { 1: 3 } }) });
  });
  it('keeps two members of one computer apart', async () => {
    const s = server(), d = device(s.handler);
    await d.signIn(1);
    d.locals.write('jbam-1', progress({ academy: { 1: 3 } })); d.sync.changed(); await d.sync.flush();
    await d.signOut(); await d.signIn(2);
    await vi.advanceTimersByTimeAsync(5000);
    expect(d.locals.read('jbam-2').academy).toEqual({});
    expect(s.rows[2]?.data ?? null).toBeNull();
  });
  it('drops an answer for the previous member', async () => {
    const s = server({ 1: { version: 1, data: progress({ academy: { 1: 3 } }) } }), late = deferred<void>();
    const d = device(async call => { const reply = s.handler(call); if (call.token === jwt(1) && call.path.endsWith('game-progress')) await late.promise; return reply; });
    await d.signIn(1); await d.signIn(2);
    late.resolve(); await settle();
    expect(d.locals.records.has('jbam-1')).toBe(false);
    expect(d.locals.read('jbam-2').academy).toEqual({});
  });
  it('remembers unsent changes across a reload without network', async () => {
    let online = true;
    const s = server(), handler: Handler = call => online ? s.handler(call) : new TypeError('offline'), d = device(handler);
    await d.signIn(1); online = false;
    d.locals.write('jbam-1', progress({ academy: { 4: 2 } })); d.sync.changed(); await d.sync.flush();
    expect(d.sync.status).toBe('error');
    online = true;
    const again = device(handler, d.storage, d.locals);
    await settle();
    expect(s.rows[1]!.data!.academy).toEqual({ 4: 2 });
    expect(again.sync.status).toBe('saved');
  });
  it('retries by itself after a failure', async () => {
    let online = false;
    const s = server(), d = device(call => online || call.path === '/api/me' ? s.handler(call) : new TypeError('offline'));
    await d.signIn(1);
    d.locals.write('jbam-1', progress({ academy: { 1: 1 } })); d.sync.changed();
    online = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.rows[1]!.data!.academy).toEqual({ 1: 1 });
  });
  it('never overwrites a copy saved by a newer game', async () => {
    const s = server({ 1: { version: 9, data: { v: 2 } as never } }), d = device(s.handler);
    await d.signIn(1);
    d.locals.write('jbam-1', progress({ academy: { 1: 1 } })); d.sync.changed(); await d.sync.flush();
    expect(d.puts()).toHaveLength(0);
    expect(d.sync.status).toBe('outdated');
  });
  it('imports the guest only on a yes, once, and never into a second account', async () => {
    const s = server(), d = device(s.handler), guest = progress({ academy: { 1: 3 }, purchased: ['shirt-preview'], equipped: { ...yellow, racket: 'racket-b' }, recent: [match('g2'), match('g1')] });
    d.locals.write('default', guest);
    await d.signIn(1);
    expect(d.locals.read('jbam-1').academy).toEqual({});
    expect(d.sync.guestOffer).toBe(true);
    await d.sync.answerGuestOffer(true);
    expect(s.rows[1]!.data).toMatchObject({ academy: { 1: 3 }, purchased: [], equipped: null });
    // F04-03: bought clothes stay with the guest; the free ones go to the wallet.
    expect(d.dress.mock.calls).toEqual([[night]]);
    expect(s.rows[1]!.data!.recent.map(r => r.id)).toEqual(['g2', 'g1']);
    expect(d.sync.guestOffer).toBe(false);
    await d.signOut(); await d.signIn(2);
    expect(d.sync.guestOffer).toBe(false);
  });
  it('D02-03: the preview names what the guest would bring, and looking at it changes neither side', async () => {
    const s = server(), d = device(s.handler), guest = progress({ academy: { 1: 2 }, purchased: ['shirt-preview'], equipped: { ...yellow, racket: 'racket-b' }, recent: [match('g1')] });
    d.locals.write('default', guest);
    expect(d.sync.guestPreview).toBeNull();
    await d.signIn(2);
    expect(d.sync.guestPreview).toEqual({ lessons: [['1', 2]], items: ['racket-b'], matches: 1 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(d.puts()).toHaveLength(0); expect(d.locals.read('default')).toEqual(guest); expect(d.locals.read('jbam-2').academy).toEqual({});
    expect(d.sync.guestOffer).toBe(true);
  });
  it('D02-03: a confirmed import whose answer was lost is sent again and still counts once', async () => {
    let lose = true;
    const s = server(), d = device(async call => { const reply = await s.handler(call); if (call.method !== 'PUT' || !lose) return reply; lose = false; return new TypeError('lost'); });
    d.locals.write('default', progress({ academy: { 1: 2 } }));
    await d.signIn(2);
    await d.sync.answerGuestOffer(true);
    expect([s.rows[2]!.version, d.sync.status]).toEqual([1, 'error']);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(d.sync.status).toBe('saved');
    expect(s.rows[2]).toMatchObject({ version: 1, data: { academy: { 1: 2 } } });
    expect(d.sync.guestPreview).toBeNull();
  });
  it('offers each guest of the device on its own', async () => {
    let guest = 'default';
    const d = device(server().handler, undefined, undefined, () => guest);
    d.locals.write('default', progress({ academy: { 1: 3 } })); d.locals.write('lan', progress({ academy: { 2: 1 } }));
    await d.signIn(1);
    await d.sync.answerGuestOffer(false);
    await d.signOut(); guest = 'lan'; await d.signIn(1);
    expect(d.sync.guestOffer).toBe(true);
    await d.sync.answerGuestOffer(true);
    expect(d.locals.read('jbam-1').academy).toEqual({ 2: 1 });
    expect(d.sync.guestOffer).toBe(false);
  });
  it('F04-03: offers a guest who only changed into free clothes, not one who only bought some', async () => {
    const offer = async (guest: ProgressData) => { const d = device(server().handler); d.locals.write('default', guest); await d.signIn(1); return d.sync.guestOffer; };
    expect(await offer(progress({ equipped: night }))).toBe(true);
    expect(await offer(progress({ purchased: ['shirt-preview'], equipped: yellow }))).toBe(false);
  });
  it('does not ask again after a no', async () => {
    const d = device(server().handler);
    d.locals.write('default', progress({ academy: { 1: 3 } }));
    await d.signIn(1);
    await d.sync.answerGuestOffer(false);
    expect(d.locals.read('jbam-1').academy).toEqual({});
    await d.signOut(); await d.signIn(1);
    expect(d.sync.guestOffer).toBe(false);
  });
});

describe('localProgress', () => {
  it('writes an account into the game’s own stores and reads the same back', () => {
    const profiles = new GuestProfileStore(() => { const map = new Map<string, string>(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, key: () => null, length: 0 }; });
    const saved = new Map<string, string>(), wardrobe = new WardrobeStore(() => ({ getItem: key => saved.get(key) ?? null, setItem: (key, value) => { saved.set(key, value); } }));
    wardrobe.apply('jbam-1', night);
    const local = localProgress(profiles, wardrobe), data = { academy: { 1: 3 }, academyBest: { 1: { correct: 9, smashKmh: 0 } } };
    local.write('jbam-1', progress({ ...data, recent: [match('m1', 7)], purchased: ['shirt-preview'], equipped: yellow, outfitAt: 3 }));
    expect(local.read('jbam-1')).toEqual(progress({ ...data, recent: [match('m1')], equipped: night }));
    expect(local.read('default')).toEqual(progress({ equipped: defaultOutfit() }));
  });
});

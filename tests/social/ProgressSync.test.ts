import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasProgress, mergeProgress, parseProgress, progress, type ProgressData } from '../../src/social/mergeProgress';
import { ProgressSync, type LocalProgress } from '../../src/social/ProgressSync';
import { JbamClient } from '../../src/social/JbamClient';
import { JbamSession } from '../../src/social/JbamSession';
import { SessionVault, TOKEN_KEY, USER_KEY } from '../../src/social/SessionVault';
import { localProgress } from '../../src/social/localProgress';
import { GuestProfileStore } from '../../src/profile/GuestProfileStore';
import { clothingSlots, defaultOutfit, type Outfit } from '../../src/wardrobe/WardrobeCatalog';
import { deferred, fakeFetch, jwt, member, MemoryStorage, NOW, settle, type Handler } from './fakes';

const match = (id: string, at = 0) => ({ id, for: 21, against: 10, at });
/** The record at Jbam holds the clothing only; accessories are the match server's. */
const clothes = Object.fromEntries(clothingSlots.map(slot => [slot, defaultOutfit()[slot]])) as Outfit;
const yellow = { ...clothes, shirt: 'shirt-preview' }, night = { ...clothes, racket: 'racket-b' };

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
  const vault = new SessionVault(() => storage), { fetch, calls } = fakeFetch(handler), events = new EventTarget();
  const client = new JbamClient({ fetch, vault }), session = new JbamSession({ client, vault, events });
  const sync = new ProgressSync({ client, session, local: locals, storage: () => storage, events, guestId });
  const signIn = async (id: number) => {
    storage.setItem(USER_KEY, JSON.stringify(member(id))); storage.setItem(TOKEN_KEY, jwt(id));
    events.dispatchEvent(Object.assign(new Event('storage'), { key: TOKEN_KEY }));
    await settle();
  };
  const signOut = async () => { await session.logout(); await settle(); };
  void session.start();
  return { storage, locals, calls, client, session, sync, signIn, signOut, puts: () => calls.filter(call => call.method === 'PUT') };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe('ProgressSync', () => {
  it('loads the account copy into the account’s own local id', async () => {
    const s = server({ 1: { version: 3, data: progress({ academy: { 1: 2 }, equipped: night, outfitAt: 4 }) } }), d = device(s.handler);
    await d.signIn(1);
    expect([...d.locals.records.keys()]).toEqual(['jbam-1']);
    expect(d.locals.read('jbam-1')).toMatchObject({ academy: { 1: 2 }, equipped: night });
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
  it('leaves coins, items and outfit to the match server, and keeps what an older game saved of them', async () => {
    const old = progress({ academy: { 1: 1 }, purchased: ['shirt-preview'], equipped: yellow, outfitAt: 4 }), s = server({ 1: { version: 3, data: old } }), d = device(s.handler);
    await d.signIn(1);
    d.locals.write('jbam-1', progress({ academy: { 1: 3 }, purchased: ['racket-d'], equipped: night })); d.sync.changed(); await d.sync.flush();
    expect(s.rows[1]!.data).toEqual({ ...old, academy: { 1: 3 } });
  });
  it('names the outfit from before the match server kept it, once the account is loaded', async () => {
    const s = server({ 1: { version: 3, data: progress({ equipped: yellow, outfitAt: 4 }) } }), late = deferred<void>();
    const d = device(async call => { const reply = s.handler(call); if (call.path.endsWith('game-progress')) await late.promise; return reply; });
    expect(d.sync.earlierOutfit).toBeNull();
    await d.signIn(1);
    expect(d.sync.earlierOutfit).toBeNull();
    const heard = vi.fn(() => d.sync.earlierOutfit); d.sync.subscribe(heard);
    late.resolve(); await settle();
    expect(heard).toHaveLastReturnedWith(yellow);
    await d.signOut();
    expect(d.sync.earlierOutfit).toBeNull();
  });
  it('F04-03 takes the outfit of an accepted guest, not its purchases, and never over one the account had', async () => {
    const s = server({ 2: { version: 1, data: progress({ equipped: night, outfitAt: 5 }) } }), guest = progress({ academy: { 1: 3 }, purchased: ['shirt-preview'], equipped: yellow });
    const d = device(s.handler), e = device(s.handler);
    d.locals.write('default', guest); e.locals.write('default', guest);
    await d.signIn(1); expect(d.sync.earlierOutfit).toBeNull();
    await d.sync.answerGuestOffer(true);
    expect(d.sync.earlierOutfit).toEqual(yellow);
    expect(s.rows[1]!.data!.purchased).toEqual([]);
    await e.signIn(2); await e.sync.answerGuestOffer(true);
    expect(s.rows[2]!.data).toMatchObject({ academy: { 1: 3 }, equipped: night });
  });
  it('does not offer a guest that only bought items, for nothing would be copied', async () => {
    const d = device(server().handler);
    d.locals.write('default', progress({ purchased: ['shirt-preview'], equipped: defaultOutfit() }));
    await d.signIn(1);
    expect(d.sync.guestOffer).toBe(false);
  });
  it('imports the guest only on a yes, once, and never into a second account', async () => {
    const s = server(), d = device(s.handler), guest = progress({ academy: { 1: 3 }, purchased: ['shirt-preview'], equipped: yellow, recent: [match('g2'), match('g1')] });
    d.locals.write('default', guest);
    await d.signIn(1);
    expect(d.locals.read('jbam-1').academy).toEqual({});
    expect(d.sync.guestOffer).toBe(true);
    await d.sync.answerGuestOffer(true);
    expect(s.rows[1]!.data).toMatchObject({ academy: { 1: 3 }, equipped: yellow });
    expect(s.rows[1]!.data!.recent.map(r => r.id)).toEqual(['g2', 'g1']);
    expect(d.sync.guestOffer).toBe(false);
    await d.signOut(); await d.signIn(2);
    expect(d.sync.guestOffer).toBe(false);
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
  it('writes an account into the game’s own store and reads the same back; the outfit is only read', () => {
    const profiles = new GuestProfileStore(() => { const map = new Map<string, string>(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, key: () => null, length: 0 }; });
    const local = localProgress(profiles, { open: id => ({ equipped: id === 'default' ? yellow : defaultOutfit() }) });
    local.write('jbam-1', progress({ academy: { 1: 3 }, academyBest: { 1: { correct: 9, smashKmh: 0 } }, recent: [match('m1', 7)] }));
    expect(local.read('jbam-1')).toEqual(progress({ academy: { 1: 3 }, academyBest: { 1: { correct: 9, smashKmh: 0 } }, recent: [match('m1')], equipped: defaultOutfit() }));
    expect(local.read('default')).toEqual(progress({ equipped: yellow }));
  });
});

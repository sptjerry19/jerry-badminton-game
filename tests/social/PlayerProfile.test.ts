import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHARACTERS } from '../../src/player/CharacterCatalog';
import { JbamClient } from '../../src/social/JbamClient';
import { JbamSession } from '../../src/social/JbamSession';
import { PlayerProfile } from '../../src/social/PlayerProfile';
import { Presence, presenceConfig } from '../../src/social/Presence';
import { SessionVault, TOKEN_KEY, USER_KEY } from '../../src/social/SessionVault';
import { SocialApi } from '../../src/social/SocialApi';
import { deferred, fakeFetch, jwt, member, MemoryStorage, NOW, settle, type Call, type Handler } from './fakes';

const own = (id: number, part: object = {}) => ({ id, name: 'Người ' + id, username: null, avatar: 'https://jbam.vn/a.png', character: null, level: 7, relation: 'none', online: null,
  friend_code: 'ABCD2345', xp: 1210, hide_presence: false, ...part });
const beats = (calls: Call[]) => calls.filter(call => call.path === '/api/badminton/presence');

/** One signed-out page; `signIn` stores a session as another tab would. */
function page(handler: Handler) {
  const storage = new MemoryStorage(), vault = new SessionVault(() => storage), events = new EventTarget();
  const { fetch, calls } = fakeFetch(call => call.path === '/api/me' ? { data: member(call.token?.startsWith(jwt(2).slice(0, 60)) ? 2 : 1) } : handler(call));
  const client = new JbamClient({ fetch, vault }), session = new JbamSession({ client, vault, events, locks: undefined }), api = new SocialApi(client);
  const put = async (id: number | null) => {
    if (id === null) { storage.removeItem(TOKEN_KEY); storage.removeItem(USER_KEY); }
    else { storage.setItem(USER_KEY, JSON.stringify(member(id))); storage.setItem(TOKEN_KEY, jwt(id)); }
    events.dispatchEvent(Object.assign(new Event('storage'), { key: TOKEN_KEY })); await settle();
  };
  void session.start();
  return { api, session, events, calls, storage, signIn: put, signOut: () => put(null) };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe('PlayerProfile', () => {
  it('D02-01 loads name, picture, level and privacy after sign-in and forgets them on sign-out', async () => {
    const t = page(() => ({ data: own(1, { username: 'LacViet07', character: 'kai', hide_presence: true }) })), player = new PlayerProfile({ api: t.api, session: t.session, events: t.events });
    await settle();
    expect([player.current, t.calls.length]).toEqual([null, 0]);
    await t.signIn(1);
    expect(player.current).toMatchObject({ name: 'LacViet07', jbamName: 'Người 1', avatar: CHARACTERS.kai.avatar, character: 'kai', level: 7, hidePresence: true, friendCode: 'ABCD2345' });
    const seen: unknown[] = [];
    player.subscribe(() => seen.push(player.current));
    await t.signOut();
    expect([player.current, seen]).toEqual([null, [null]]);
  });
  it('D02-01 drops an answer for the account that was signed in before', async () => {
    const late = deferred<object>(), t = page(call => call.path.endsWith('/1') ? late.promise.then(data => ({ data })) : { data: own(2, { username: 'Binh' }) });
    const player = new PlayerProfile({ api: t.api, session: t.session, events: t.events });
    await t.signIn(1); await t.signIn(2);
    late.resolve(own(1, { username: 'LacViet07' })); await settle();
    expect(player.current).toMatchObject({ id: 2, name: 'Binh' });
  });
  it('keeps the Jbam name and picture of a member who chose neither, and ignores an unknown character', async () => {
    const t = page(() => ({ data: own(1, { character: 'constructor' }) })), player = new PlayerProfile({ api: t.api, session: t.session, events: t.events });
    await t.signIn(1);
    expect(player.current).toMatchObject({ name: 'Người 1', username: null, avatar: 'https://jbam.vn/a.png', character: null });
  });
  it('D02-02 saves only what changed and keeps the old name when the new one is taken', async () => {
    const t = page(call => call.method === 'GET' ? { data: own(1, { username: 'Cu' }) } : call.body.username === 'JerryQ123' ? { status: 409, message: 'taken' } : { data: own(1, { username: 'JerryQ124' }) });
    const player = new PlayerProfile({ api: t.api, session: t.session, events: t.events });
    await t.signIn(1);
    await expect(player.save({ username: 'JerryQ123' })).rejects.toMatchObject({ kind: 'conflict' });
    expect(player.current!.name).toBe('Cu');
    await player.save({ username: 'JerryQ124' });
    expect(player.current!.name).toBe('JerryQ124');
    expect(t.calls.filter(call => call.method === 'PUT').map(call => [call.path, call.body])).toEqual([['/api/badminton/players/1', { username: 'JerryQ123' }], ['/api/badminton/players/1', { username: 'JerryQ124' }]]);
  });
  it('does not let a slow read undo a change saved meanwhile', async () => {
    const slow = deferred<object>(); let reads = 0;
    const t = page(call => call.method === 'PUT' ? { data: own(1, { character: 'mai' }) } : ++reads === 1 ? { data: own(1) } : slow.promise.then(data => ({ data })));
    const player = new PlayerProfile({ api: t.api, session: t.session, events: t.events });
    await t.signIn(1);
    const reading = player.load();
    await player.save({ character: 'mai' });
    slow.resolve(own(1)); await reading;
    expect(player.current!.character).toBe('mai');
  });
  it('says so when Jbam is down and loads once the network returns', async () => {
    let down = true;
    const t = page(() => down ? new Error('offline') : { data: own(1) }), player = new PlayerProfile({ api: t.api, session: t.session, events: t.events });
    await t.signIn(1);
    expect([player.current, player.failed]).toEqual([null, true]);
    down = false; t.events.dispatchEvent(new Event('online')); await settle();
    expect([player.current?.id, player.failed]).toEqual([1, false]);
  });
});

describe('Presence', () => {
  it('D04-01 reports only while signed in, as often as the server asks, and stops at once on sign-out', async () => {
    const t = page(() => ({ data: { beat_seconds: 10 } })), presence = new Presence(t);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(beats(t.calls)).toHaveLength(0);
    await t.signIn(1);
    expect(beats(t.calls)).toMatchObject([{ method: 'PUT', token: jwt(1) }]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(beats(t.calls)).toHaveLength(3);
    await t.signOut(); await vi.advanceTimersByTimeAsync(60_000);
    expect(beats(t.calls)).toHaveLength(3);
    presence.dispose();
  });
  it('D04-01 goes on after failures and follows an account change', async () => {
    let down = true;
    const t = page(() => down ? new Error('offline') : { data: { beat_seconds: 0 } }), presence = new Presence(t);
    await t.signIn(1); await vi.advanceTimersByTimeAsync(presenceConfig.beatMs);
    expect(beats(t.calls)).toHaveLength(2);
    down = false; await t.signIn(2);
    expect(beats(t.calls).at(-1)!.token).toBe(jwt(2));
    // A wrong interval from the server must not become a flood.
    await vi.advanceTimersByTimeAsync(presenceConfig.beatMs - 1);
    expect(beats(t.calls)).toHaveLength(3);
    presence.dispose(); await vi.advanceTimersByTimeAsync(120_000);
    expect(beats(t.calls)).toHaveLength(3);
  });
});

describe('friends of the game', () => {
  it('D04-01 reads lists with game name, picture, level, relation and presence', async () => {
    const t = page(() => ({ data: { data: [own(2, { username: 'Lan', character: 'mai', relation: 'friends', online: true }), own(3, { relation: 'weird' })], has_more: true } }));
    await t.signIn(1);
    const { items, more } = await t.api.people('friends', 2, 'l');
    expect(t.calls.at(-1)!.path).toBe('/api/badminton/people/friends?page=2&search=l');
    expect(more).toBe(true);
    expect(items).toEqual([{ id: 2, name: 'Lan', jbamName: 'Người 2', avatar: CHARACTERS.mai.avatar, level: 7, relation: 'friends', online: true },
      { id: 3, name: 'Người 3', jbamName: 'Người 3', avatar: 'https://jbam.vn/a.png', level: 7, relation: 'none', online: null }]);
  });
  it('D04-01 tells a block apart from no friendship', async () => {
    const t = page(call => ({ data: { id: 2, friendship: null, blocked_by_me: call.body.action === 'block' } }));
    await t.signIn(1);
    expect([await t.api.relate(2, 'block'), await t.api.relate(2, 'unblock')]).toEqual(['blocked', 'none']);
    expect(t.calls.at(-1)).toMatchObject({ path: '/api/profiles/2/relationship', body: { action: 'unblock' } });
  });
});

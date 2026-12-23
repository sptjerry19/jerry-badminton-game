import { describe, expect, it } from 'vitest';
import { errorText, JbamClient, JbamError } from '../../src/social/JbamClient';
import { SessionVault, TOKEN_KEY, USER_KEY } from '../../src/social/SessionVault';
import { deferred, fakeFetch, jwt, member, MemoryStorage, type Handler } from './fakes';

function setup(handler: Handler, token: string | null = jwt(1)) {
  const storage = new MemoryStorage();
  if (token) { storage.setItem(TOKEN_KEY, token); storage.setItem(USER_KEY, JSON.stringify(member(1))); }
  const { fetch, calls } = fakeFetch(handler);
  return { storage, calls, client: new JbamClient({ fetch, vault: new SessionVault(() => storage) }) };
}
const failure = (promise: Promise<unknown>) => promise.then(() => { throw new Error('should fail'); }, (e: JbamError) => e);

describe('JbamClient', () => {
  it('unwraps the envelope, builds the query and sends the stored token only in the header', async () => {
    const { client, calls } = setup(() => ({ data: { data: [], has_more: false } }));
    expect(await client.get('/people', { search: 'Ánh & Em', page: 2, before: undefined })).toEqual({ data: [], has_more: false });
    expect(calls[0]).toMatchObject({ method: 'GET', path: '/api/people?search=%C3%81nh+%26+Em&page=2', token: jwt(1) });
    expect(calls[0]!.path).not.toContain(jwt(1));
  });
  it('passes a body without an envelope through, as broadcasting/auth answers', async () => {
    const { client } = setup(() => ({ raw: '{"auth":"key:sig"}' }));
    expect(await client.post('/broadcasting/auth', {})).toEqual({ auth: 'key:sig' });
  });
  it('reads the token fresh for each call', async () => {
    const { client, calls, storage } = setup(() => ({ data: 1 }));
    await client.get('/a');
    storage.setItem(TOKEN_KEY, jwt(1, { id: 'next' }));
    await client.get('/b');
    expect(calls.map(call => call.token)).toEqual([jwt(1), jwt(1, { id: 'next' })]);
  });
  it.each([[403, 'forbidden'], [404, 'not-found'], [409, 'conflict'], [422, 'invalid'], [429, 'busy'], [500, 'server']])('maps %i to %s', async (status, kind) => {
    const { client } = setup(() => ({ status, data: { version: 4 }, message: 'Sai', errors: { body: ['Sai'] } }));
    expect(await failure(client.get('/x'))).toMatchObject({ kind, status, data: { version: 4 }, errors: { body: ['Sai'] } });
  });
  it('maps a gateway HTML page and a failed connection to typed errors', async () => {
    expect(await failure(setup(() => ({ status: 502, raw: '<html>' })).client.get('/x'))).toMatchObject({ kind: 'server', status: 502 });
    expect(await failure(setup(() => ({ raw: '<html>' })).client.get('/x'))).toMatchObject({ kind: 'server' });
    const offline = await failure(setup(() => new TypeError('Failed to fetch')).client.get('/x'));
    expect(offline.kind).toBe('network');
    expect(errorText(offline)).toMatch(/kết nối/);
  });
  it('does not call the server while signed out', async () => {
    const { client, calls } = setup(() => ({}), null);
    expect(await failure(client.get('/me'))).toMatchObject({ kind: 'auth' });
    expect(calls).toHaveLength(0);
  });
  it('repeats once with the renewed token after a 401', async () => {
    const next = jwt(1, { id: 'next' });
    const { client, calls, storage } = setup(call => call.token === next ? { data: 'ok' } : { status: 401 });
    client.recover = async rejected => { expect(rejected).toBe(jwt(1)); storage.setItem(TOKEN_KEY, next); return next; };
    expect(await client.post('/x', { a: 1 })).toBe('ok');
    expect(calls.map(call => call.body)).toEqual([{ a: 1 }, { a: 1 }]);
  });
  it('gives up after one repeat and reports the token that was refused', async () => {
    const next = jwt(1, { id: 'next' }), refused: string[] = [];
    const { client, calls, storage } = setup(() => ({ status: 401 }));
    client.recover = async () => { storage.setItem(TOKEN_KEY, next); return next; };
    client.refused = token => { refused.push(token); };
    expect(await failure(client.get('/x'))).toMatchObject({ kind: 'auth' });
    expect(calls).toHaveLength(2);
    expect(refused).toEqual([next]);
  });
  it('never repeats a request as another account', async () => {
    const { client, calls, storage } = setup(() => ({ status: 401 }));
    client.recover = async () => { storage.setItem(TOKEN_KEY, jwt(2)); return jwt(2); };
    expect(await failure(client.post('/x'))).toMatchObject({ kind: 'stale' });
    expect(calls).toHaveLength(1);
  });
  it.each([['another account', jwt(2)], ['nobody', null]])('drops an answer that arrives after the session moved to %s', async (_, token) => {
    const answer = deferred<{ data: string }>();
    const { client, storage } = setup(() => answer.promise);
    const result = failure(client.get('/conversations'));
    if (token) storage.setItem(TOKEN_KEY, token); else storage.removeItem(TOKEN_KEY);
    answer.resolve({ data: 'secret' });
    expect(await result).toMatchObject({ kind: 'stale' });
  });
  it('keeps an answer when only the token was renewed', async () => {
    const answer = deferred<{ data: string }>();
    const { client, storage } = setup(() => answer.promise);
    const result = client.get('/conversations');
    storage.setItem(TOKEN_KEY, jwt(1, { id: 'next' }));
    answer.resolve({ data: 'mine' });
    expect(await result).toBe('mine');
  });
  it('keeps working in memory when storage is blocked', () => {
    const vault = new SessionVault(() => { throw new Error('blocked'); });
    expect(vault.token()).toBeNull();
    vault.save(jwt(3), member(3));
    expect([vault.token(), vault.account()]).toEqual([jwt(3), '3']);
    vault.clear();
    expect(vault.token()).toBeNull();
  });
});

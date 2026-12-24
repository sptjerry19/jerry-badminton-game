import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { jbamAuth } from '../../server/JbamAuth';
import { startMatchServer, type MatchServer, type MatchServerOptions } from '../../server/MatchServer';
import { LOBBY_VERSION, type LobbyMessage } from '../../src/net/LobbyProtocol';

let server: MatchServer;
const start = async (options: Partial<MatchServerOptions> = {}) => server = await startMatchServer({
  port: 0, host: '127.0.0.1', authenticate: async t => ({ user: { id: Number(t), name: t, avatar: null } }),
  createMatch: () => new Promise(() => {}), ...options,
});
afterEach(() => server?.close());

async function connect(headers: Record<string, string> = {}, path = '/badminton/ws') {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}${path}`, { headers }), got: LobbyMessage[] = [];
  ws.on('message', data => got.push(JSON.parse(String(data))));
  const status = await new Promise<number>(resolve => {
    ws.on('open', () => resolve(101)); ws.on('unexpected-response', (_, r) => { resolve(r.statusCode!); ws.terminate(); }); ws.on('error', () => {});
  });
  const closed = new Promise<number>(resolve => ws.on('close', resolve));
  return { ws, got, status, closed, say: (m: unknown) => ws.send(JSON.stringify(m)), until: (type: string) => vi.waitFor(() => {
    const found = got.find(m => m.type === type); if (!found) throw new Error(`no ${type}`); return found; }) };
}
const hello = (token: string) => ({ type: 'hello', v: LOBBY_VERSION, token });

describe('match socket', () => {
  it('answers health checks and signs a player in', async () => {
    await start();
    const tab = await connect(); tab.say(hello('5')); await tab.until('welcome');
    const health = await fetch(`http://127.0.0.1:${server.port}/healthz`);
    expect(await health.json()).toMatchObject({ ok: true, sockets: 1, players: 1, rooms: 0 });
    expect((await fetch(`http://127.0.0.1:${server.port}/`)).status).toBe(404);
  });

  it('admits only the allowed origins, the right path and up to the cap', async () => {
    await start({ origins: ['https://jbam.test'], maxSockets: 1 });
    expect((await connect()).status).toBe(403);
    expect((await connect({ origin: 'https://jbam.test.evil.test' })).status).toBe(403);
    expect((await connect({ origin: 'https://jbam.test' }, '/other')).status).toBe(404);
    expect((await connect({ origin: 'https://jbam.test' })).status).toBe(101);
    expect((await connect({ origin: 'https://jbam.test' })).status).toBe(503);
  });

  it('cuts oversized and binary messages, and sockets that stop answering pings', async () => {
    await start({ pingMs: 60 });
    const big = await connect(), binary = await connect(), dead = await connect();
    dead.ws.pong = () => {}; // ws answers pings through this method
    big.ws.send('x'.repeat(17 * 1024)); binary.ws.send(Buffer.from([1]));
    expect(await big.closed).toBe(1009);
    expect(await binary.closed).toBe(1003);
    expect(await dead.closed).toBe(1006);
  });

  it('tells players about a shutdown and stops listening', async () => {
    await start();
    const tab = await connect(); tab.say(hello('5')); await tab.until('welcome');
    tab.say({ type: 'create', points: 11, court: 'jerry-outdoor', character: 'kai' }); await tab.until('room');
    await server.close();
    expect(await tab.closed).toBe(1001);
    expect(tab.got.at(-1)).toEqual({ type: 'closed', reason: 'shutdown' });
    await expect(fetch(`http://127.0.0.1:${server.port}/healthz`)).rejects.toThrow();
  });
});

describe('Jbam identity', () => {
  const me = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  it('keeps only id, name and avatar', async () => {
    const request = me(200, { success: true, data: { id: 3, name: ' Lan ', email: 'x@y.z', role: 'admin', member: { avatar: 'https://a/b.png', phone: '1' } } });
    expect(await jbamAuth('http://api/api/', request)('tok')).toEqual({ user: { id: 3, name: 'Lan', avatar: 'https://a/b.png' } });
    expect(request).toHaveBeenCalledWith('http://api/api/me', expect.objectContaining({ headers: expect.objectContaining({ authorization: 'Bearer tok' }) }));
  });
  it.each([
    [401, {}, 'auth'], [500, {}, 'auth-unavailable'], [429, {}, 'auth-unavailable'], [200, { data: null }, 'auth-unavailable'],
    [200, { data: { id: '3' } }, 'auth-unavailable'], [200, 'x', 'auth-unavailable'],
  ])('%s %j gives %s', async (status, body, error) => {
    expect(await jbamAuth('http://api', me(status, body))('t')).toEqual({ error });
  });
  it('is unavailable when Jbam cannot be reached', async () => {
    expect(await jbamAuth('http://api', async () => { throw new TypeError('down'); })('t')).toEqual({ error: 'auth-unavailable' });
  });
  it('drops an avatar that is not a web address', async () => {
    const result = await jbamAuth('http://api', me(200, { data: { id: 3, name: '', member: { avatar: 'javascript:alert(1)' } } }))('t');
    expect(result).toEqual({ user: { id: 3, name: 'Người chơi 3', avatar: null } });
  });
});

import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { performance } from 'node:perf_hooks';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import type { ServiceStatus } from '../src/net/LobbyProtocol';
import { answer, apiConfig, ApiError, splitUrl, type GameApi, type SignIn } from './game/GameApi';
import { CLOSE, Lobby, type AuthResult, type Client, type LobbyOptions, type User } from './Lobby';
import type { MatchHistory } from './MatchHistory';
import type { ReplayStore } from './ReplayStore';

/** Transport tunables. */
export const serverConfig = {
  path: '/badminton/ws',
  historyPath: '/badminton/matches',
  replayPath: '/badminton/replays',
  /** A token Jbam accepted is not asked about again for this long, for at most so many tokens. */
  tokenMs: 60_000,
  maxTokens: 1000,
  /** History, replay and API requests waiting for Jbam at once; more are refused. Apart from the lobby's own limit, so they never keep a player from signing in. */
  maxPendingHistory: 16,
  /** Tokens per address that Jbam is being asked about or has refused within this time; more have to wait. Well below `maxPendingHistory`, so that one address cannot take every place. */
  maxFailedChecks: 8,
  failedMs: 60_000,
  maxMessageBytes: 16 * 1024,
  maxSockets: 200,
  /** Of these for one address, so that nobody takes every place. Homes, schools and mobile networks share an address, hence not just a few. */
  maxSocketsPerAddress: 20,
  /** A socket that has not answered the previous ping by the next one is cut. */
  pingMs: 15_000,
  /** Pings in a row right after connecting, when a page still loading makes the first ones slow. */
  pingSamples: 5,
  /** Time sockets get to close politely on shutdown. */
  closeMs: 2_000,
};
export interface MatchServerOptions extends Omit<LobbyOptions, 'now'> {
  port: number;
  host?: string;
  /** Exact `Origin` values allowed to connect; empty allows any. */
  origins?: readonly string[];
  /** Where players read their finished matches; without it there is no such address. */
  history?: Pick<MatchHistory, 'page' | 'endedAt'>;
  /** Recordings of those matches, for their own players and only for a time. */
  replays?: Pick<ReplayStore, 'has' | 'read' | 'until' | 'expired'>;
  /** The routes under `/badminton/api`. */
  api?: Pick<GameApi, 'handle'>;
  /** Milliseconds that only ever go up; tests set it. */
  clock?(): number;
  maxSockets?: number;
  maxSocketsPerAddress?: number;
  pingMs?: number;
}
export interface MatchServer {
  readonly port: number;
  readonly lobby: Lobby;
  /** End every room, tell the players and stop listening. */
  close(): Promise<void>;
}

const BEARER = /^Bearer ([\w.~+/=-]{1,4096})$/i;

/** Addresses that belong to a proxy or a home network, not to one player on the internet. */
const PRIVATE = /^(::ffff:)?(10|127|192\.168|172\.(1[6-9]|2\d|3[01]))\.|^f[cd]/i;
/**
 * Where a request comes from, or null when that is unknown. Trusts the last `X-Forwarded-For` entry, which our nginx
 * adds: this port must not be reachable around it, or a caller picks an address. When another proxy stands in front of
 * that nginx the entry is that proxy, the same for everybody, and says nothing; see `docker/nginx.conf`.
 */
function addressOf(request: IncomingMessage): string | null {
  const last = String(request.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim();
  return last ? PRIVATE.test(last) ? null : network(last) : request.socket.remoteAddress ?? null;
}
/** An IPv6 customer has a whole /64 to pick addresses from, so that is what counts. IPv4 stays as it is. */
function network(address: string): string {
  if (!address.includes(':') || address.includes('.')) return address;
  const [head, tail] = address.split('::').map(part => part.split(':').filter(Boolean));
  return [...head, ...Array(tail ? Math.max(0, 8 - head.length - tail.length) : 0).fill('0'), ...tail ?? []].slice(0, 4).map(group => parseInt(group, 16).toString(16)).join(':');
}

/** Listen for match sockets on `/badminton/ws` (a plain GET there tells what is switched off), match histories on `/badminton/matches`, their recordings on `/badminton/replays`, the game API under `/badminton/api` and health checks on `/healthz`. */
export async function startMatchServer(options: MatchServerOptions): Promise<MatchServer> {
  const lobby = new Lobby({ ...options, now: () => performance.now() });
  const maxSockets = options.maxSockets ?? serverConfig.maxSockets, perAddress = options.maxSocketsPerAddress ?? serverConfig.maxSocketsPerAddress, origins = options.origins ?? [];
  const http = createServer((request, response) => {
    const path = request.url?.split('?')[0], { history, replays, api } = options;
    if (history && path === serverConfig.historyPath) void member(request, response, (user, query) => matches(history, user, query, response));
    else if (history && replays && path === serverConfig.replayPath) void member(request, response, (user, query) => replay(history, replays, user, query, response));
    else if (api && path?.startsWith(apiConfig.path + '/')) void api.handle(request, response, signIn);
    else if (path === serverConfig.path && request.method === 'GET') answer(response, 200, { ok: true, off: lobby.off } satisfies ServiceStatus & { ok: true });
    else if (request.url === '/healthz' && request.method === 'GET') answer(response, 200, { ok: true, ...lobby.stats });
    else answer(response, 404);
  });
  /** By hash, so that no token can be read out of memory by mistake. Oldest first. */
  const known = new Map<string, { user: User; at: number }>(), clock = options.clock ?? (() => performance.now());
  /** Checks still waiting for Jbam, by the same hash. */
  const checks = new Map<string, Promise<User>>();
  /** When each address had a token checked that was refused, or is not decided yet. */
  const tries = new Map<string, number[]>();
  async function check(key: string, token: string, address: string | null): Promise<User> {
    if (checks.size >= serverConfig.maxPendingHistory) throw new ApiError(503, 'busy');
    const at = clock();
    if (address) {
      const recent = (tries.get(address) ?? []).filter(t => at - t < serverConfig.failedMs);
      if (recent.length >= serverConfig.maxFailedChecks) throw new ApiError(429, 'rate-limited', { 'retry-after': String(Math.ceil((recent[0] + serverConfig.failedMs - at) / 1000)) });
      tries.delete(address);
      if (tries.size >= serverConfig.maxTokens) tries.delete(tries.keys().next().value!);
      tries.set(address, [...recent, at]);
    }
    const auth = await options.authenticate(token).catch((): AuthResult => ({ error: 'auth-unavailable' }));
    known.delete(key);
    if (address && !('error' in auth && auth.error === 'auth')) {
      const times = tries.get(address) ?? [], n = times.indexOf(at);
      if (n >= 0) times.splice(n, 1);
      if (!times.length) tries.delete(address);
    }
    if ('error' in auth) throw new ApiError(auth.error === 'auth' ? 401 : 503, auth.error);
    if (known.size >= serverConfig.maxTokens) known.delete(known.keys().next().value!);
    known.set(key, { user: auth.user, at: clock() });
    return auth.user;
  }
  /** Who sent this request; the account comes from the token and nothing else. */
  const signIn: SignIn = async request => {
    // Browsers leave `Origin` out when a page asks its own origin.
    const { origin, authorization } = request.headers;
    if (origin && origins.length && !origins.includes(origin)) throw new ApiError(403, 'origin');
    const token = BEARER.exec(authorization ?? '')?.[1];
    if (!token) throw new ApiError(401, 'auth');
    const key = createHash('sha256').update(token).digest('base64'), before = known.get(key);
    if (before && clock() - before.at < serverConfig.tokenMs) return { user: before.user, token };
    let running = checks.get(key);
    if (!running) checks.set(key, running = check(key, token, addressOf(request)).finally(() => checks.delete(key)));
    return { user: await running, token };
  };
  /** Answer a signed-in member's GET. */
  async function member(request: IncomingMessage, response: ServerResponse, reply: (user: number, query: URLSearchParams) => void | Promise<void>): Promise<void> {
    if (request.method !== 'GET') return answer(response, 405, undefined, { allow: 'GET' });
    let user: User;
    try { ({ user } = await signIn(request)); } catch (error) { return answer(response, (error as ApiError).status, undefined, (error as ApiError).headers); }
    await reply(user.id, splitUrl(request.url!)[1]);
  }
  /** The caller's own matches, and until when each can be watched. */
  function matches(history: NonNullable<MatchServerOptions['history']>, user: number, query: URLSearchParams, response: ServerResponse): void {
    const limit = Number(query.get('limit') || NaN), { replays } = options;
    const page = history.page(user, { before: query.get('before') ?? undefined, limit: Number.isNaN(limit) ? undefined : limit });
    answer(response, 200, { ...page, matches: page.matches.map(m => replays?.has(m.match) && !replays.expired(m.endedAt) ? { ...m, replay: new Date(replays.until(m.endedAt)).toISOString() } : m) });
  }
  /** One recording. To anybody who did not play, the match does not exist. */
  async function replay(history: NonNullable<MatchServerOptions['history']>, replays: NonNullable<MatchServerOptions['replays']>, user: number, query: URLSearchParams, response: ServerResponse): Promise<void> {
    const match = query.get('match') ?? '', endedAt = history.endedAt(match, user);
    if (endedAt === null) return answer(response, 404);
    if (replays.expired(endedAt)) return answer(response, 410);
    const packed = await replays.read(match);
    if (!packed) return answer(response, 404);
    response.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip', 'content-length': packed.length, 'cache-control': 'no-store' });
    response.end(packed);
  }
  const sockets = new WebSocketServer({ noServer: true, maxPayload: serverConfig.maxMessageBytes, perMessageDeflate: false });

  /** Open sockets of each known address. */
  const held = new Map<string, number>();
  http.on('upgrade', (request, socket, head) => {
    socket.on('error', () => socket.destroy());
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    if (request.url?.split('?')[0] !== serverConfig.path) return refuse('404 Not Found');
    if (origins.length && !origins.includes(request.headers.origin ?? '')) return refuse('403 Forbidden');
    if (sockets.clients.size >= maxSockets) return refuse('503 Service Unavailable');
    const address = addressOf(request);
    if (address && (held.get(address) ?? 0) >= perAddress) return refuse('429 Too Many Requests');
    sockets.handleUpgrade(request, socket, head, ws => {
      if (address) {
        held.set(address, (held.get(address) ?? 0) + 1);
        ws.on('close', () => { const left = held.get(address)! - 1; if (left) held.set(address, left); else held.delete(address); });
      }
      accept(ws);
    });
  });

  const alive = new WeakSet<WebSocket>();
  function accept(ws: WebSocket): void {
    // The lowest one: a busy machine only ever adds to it.
    let pingMs: number | null = null, more = serverConfig.pingSamples - 1;
    alive.add(ws);
    ws.on('pong', data => { alive.add(ws); const ms = performance.now() - Number(data.toString()); if (ms >= 0 && Number.isFinite(ms)) pingMs = Math.min(pingMs ?? ms, ms); if (more-- > 0) ping(ws); });
    ws.on('error', () => ws.terminate());
    const client: Client = lobby.open({
      send: text => { if (ws.readyState === ws.OPEN) ws.send(text, () => {}); },
      close: (code, reason) => ws.close(code, reason),
      get buffered() { return ws.bufferedAmount; },
      get pingMs() { return pingMs; },
    });
    ping(ws);
    ws.on('message', (data: RawData, binary: boolean) => {
      if (binary) ws.close(1003, 'text only'); else lobby.receive(client, data.toString());
    });
    ws.on('close', () => lobby.drop(client));
  }

  /** The pong brings the time back, so a late answer still measures its own ping. */
  function ping(ws: WebSocket): void { ws.ping(String(performance.now())); }
  const pings = setInterval(() => {
    for (const ws of sockets.clients) {
      if (alive.delete(ws)) ping(ws); else ws.terminate();
    }
  }, options.pingMs ?? serverConfig.pingMs);
  let timer: NodeJS.Timeout;
  const pump = () => { timer = setTimeout(pump, lobby.tick()); };

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(options.port, options.host, () => { http.off('error', reject); resolve(); });
  });
  pump();

  let closing: Promise<void> | undefined;
  return {
    port: (http.address() as AddressInfo).port,
    lobby,
    close: () => closing ??= new Promise<void>(resolve => {
      clearInterval(pings); clearTimeout(timer);
      lobby.shutdown();
      const cut = setTimeout(() => { sockets.clients.forEach(ws => ws.terminate()); http.closeAllConnections(); }, serverConfig.closeMs);
      http.close(() => { clearTimeout(cut); resolve(); });
      sockets.clients.forEach(ws => ws.close(CLOSE.shutdown));
      http.closeIdleConnections();
    }),
  };
}

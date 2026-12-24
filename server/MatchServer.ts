import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { performance } from 'node:perf_hooks';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import type { ServiceStatus } from '../src/net/LobbyProtocol';
import { CLOSE, Lobby, type AuthResult, type Client, type LobbyOptions } from './Lobby';
import type { MatchHistory } from './MatchHistory';
import type { ReplayStore } from './ReplayStore';

/** Transport tunables. */
export const serverConfig = {
  path: '/badminton/ws',
  historyPath: '/badminton/matches',
  replayPath: '/badminton/replays',
  /** History and replay requests waiting for Jbam at once; more are refused. Apart from the lobby's own limit, so they never keep a player from signing in. */
  maxPendingHistory: 16,
  maxMessageBytes: 16 * 1024,
  maxSockets: 200,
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
  maxSockets?: number;
  pingMs?: number;
}
export interface MatchServer {
  readonly port: number;
  readonly lobby: Lobby;
  /** End every room, tell the players and stop listening. */
  close(): Promise<void>;
}

const BEARER = /^Bearer ([\w.~+/=-]{1,4096})$/i;

/** Listen for match sockets on `/badminton/ws` (a plain GET there tells what is switched off), match histories on `/badminton/matches`, their recordings on `/badminton/replays` and health checks on `/healthz`. */
export async function startMatchServer(options: MatchServerOptions): Promise<MatchServer> {
  const lobby = new Lobby({ ...options, now: () => performance.now() });
  const maxSockets = options.maxSockets ?? serverConfig.maxSockets, origins = options.origins ?? [];
  const answer = (response: ServerResponse, status: number, body: object = { ok: false }, headers: Record<string, string> = {}) => {
    response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
    response.end(JSON.stringify(body));
  };
  const http = createServer((request, response) => {
    const path = request.url?.split('?')[0], { history, replays } = options;
    if (history && path === serverConfig.historyPath) void member(request, response, (user, query) => matches(history, user, query, response));
    else if (history && replays && path === serverConfig.replayPath) void member(request, response, (user, query) => replay(history, replays, user, query, response));
    else if (path === serverConfig.path && request.method === 'GET') answer(response, 200, { ok: true, off: lobby.off } satisfies ServiceStatus & { ok: true });
    else if (request.url === '/healthz' && request.method === 'GET') answer(response, 200, { ok: true, ...lobby.stats });
    else answer(response, 404);
  });
  let checking = 0;
  /** Answer a signed-in member's GET; the account comes from the token and nothing else. */
  async function member(request: IncomingMessage, response: ServerResponse, reply: (user: number, query: URLSearchParams) => void | Promise<void>): Promise<void> {
    if (request.method !== 'GET') return answer(response, 405, undefined, { allow: 'GET' });
    // Browsers leave `Origin` out when a page asks its own origin.
    const { origin, authorization } = request.headers;
    if (origin && origins.length && !origins.includes(origin)) return answer(response, 403);
    const token = BEARER.exec(authorization ?? '')?.[1];
    if (!token) return answer(response, 401);
    if (checking >= serverConfig.maxPendingHistory) return answer(response, 503);
    checking++;
    const auth = await options.authenticate(token).catch((): AuthResult => ({ error: 'auth-unavailable' }));
    checking--;
    if ('error' in auth) return answer(response, auth.error === 'auth' ? 401 : 503);
    await reply(auth.user.id, new URLSearchParams(request.url!.split('?')[1]));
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

  http.on('upgrade', (request, socket, head) => {
    socket.on('error', () => socket.destroy());
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    if (request.url?.split('?')[0] !== serverConfig.path) return refuse('404 Not Found');
    if (origins.length && !origins.includes(request.headers.origin ?? '')) return refuse('403 Forbidden');
    if (sockets.clients.size >= maxSockets) return refuse('503 Service Unavailable');
    sockets.handleUpgrade(request, socket, head, ws => accept(ws));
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

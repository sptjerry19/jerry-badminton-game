import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { performance } from 'node:perf_hooks';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { CLOSE, Lobby, type Client, type LobbyOptions } from './Lobby';

/** Transport tunables. */
export const serverConfig = {
  path: '/badminton/ws',
  maxMessageBytes: 16 * 1024,
  maxSockets: 200,
  /** A socket that has not answered the previous ping by the next one is cut. */
  pingMs: 15_000,
  /** Time sockets get to close politely on shutdown. */
  closeMs: 2_000,
};
export interface MatchServerOptions extends Omit<LobbyOptions, 'now'> {
  port: number;
  host?: string;
  /** Exact `Origin` values allowed to connect; empty allows any. */
  origins?: readonly string[];
  maxSockets?: number;
  pingMs?: number;
}
export interface MatchServer {
  readonly port: number;
  readonly lobby: Lobby;
  /** End every room, tell the players and stop listening. */
  close(): Promise<void>;
}

/** Listen for match sockets on `/badminton/ws` and health checks on `/healthz`. */
export async function startMatchServer(options: MatchServerOptions): Promise<MatchServer> {
  const lobby = new Lobby({ ...options, now: () => performance.now() });
  const maxSockets = options.maxSockets ?? serverConfig.maxSockets, origins = options.origins ?? [];
  const http = createServer((request, response) => {
    const ok = request.url === '/healthz' && request.method === 'GET';
    response.writeHead(ok ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    response.end(JSON.stringify(ok ? { ok: true, ...lobby.stats } : { ok: false }));
  });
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
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
    ws.on('error', () => ws.terminate());
    const client: Client = lobby.open({
      send: text => { if (ws.readyState === ws.OPEN) ws.send(text, () => {}); },
      close: (code, reason) => ws.close(code, reason),
      get buffered() { return ws.bufferedAmount; },
    });
    ws.on('message', (data: RawData, binary: boolean) => {
      if (binary) ws.close(1003, 'text only'); else lobby.receive(client, data.toString());
    });
    ws.on('close', () => lobby.drop(client));
  }

  const ping = setInterval(() => {
    for (const ws of sockets.clients) {
      if (alive.delete(ws)) ws.ping(); else ws.terminate();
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
      clearInterval(ping); clearTimeout(timer);
      lobby.shutdown();
      const cut = setTimeout(() => { sockets.clients.forEach(ws => ws.terminate()); http.closeAllConnections(); }, serverConfig.closeMs);
      http.close(() => { clearTimeout(cut); resolve(); });
      sockets.clients.forEach(ws => ws.close(CLOSE.shutdown));
      http.closeIdleConnections();
    }),
  };
}

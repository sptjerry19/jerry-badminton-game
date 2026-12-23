// The online service: opens rooms, spreads them over match processes and hands each connection to its own.
import { fork, type ChildProcess } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { availableParallelism } from 'node:os';
import type { RoomTicket } from '../net/RoomLink';
import type { Tickets } from './RoomHost';
import { serverConfig } from './serverConfig';
import type { FromWorker, ToWorker } from './worker';

function setting(name: string, fallback: number, min: number): number {
  const n = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(n) || n < min) throw new Error(`${name} must be a whole number of at least ${min}`);
  return n;
}
// Matches share the CPU's cache, so more processes than about half the threads gain nothing (see README.md).
const WORKERS = setting('MATCH_WORKERS', Math.min(4, Math.max(1, Math.floor(availableParallelism() / 2) - 1)), 1);
const ROOMS = setting('ROOMS_PER_WORKER', 40, 1);
const PORT = setting('PORT', 8080, 0), HOST = process.env.HOST ?? '127.0.0.1';
/** No 0/O or 1/I/L: people read these codes out loud. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', CODE_LENGTH = 6;

interface Worker { id: number; process: ChildProcess; ready: boolean; rooms: Set<string>; opening: Map<string, (ok: boolean) => void> }
const workers = new Map<number, Worker>();
const rooms = new Map<string, { worker: Worker; tickets: Tickets; joined: boolean }>();
let stopping = false;

function start(id: number): void {
  const child = fork(new URL('./worker.js', import.meta.url), { env: { ...process.env, WORKER_ID: String(id) } });
  const worker: Worker = { id, process: child, ready: false, rooms: new Set(), opening: new Map() };
  const forget = (room: string): void => { worker.rooms.delete(room); rooms.delete(room); };
  workers.set(id, worker);
  child.on('message', (m: FromWorker) => {
    if (m.type === 'ready') { worker.ready = true; log({ worker: id, pid: child.pid, ready: true }); }
    if (m.type === 'opened') worker.opening.get(m.room)?.(true);
    if (m.type === 'closed') { forget(m.room); log({ worker: id, room: m.room, closed: m.result }); }
  });
  child.on('error', error => log({ worker: id, error: error.message }));
  child.on('exit', code => {
    worker.ready = false;
    for (const settle of worker.opening.values()) settle(false);
    for (const room of [...worker.rooms]) forget(room);
    if (stopping) return;
    log({ worker: id, exited: code });
    setTimeout(start, serverConfig.restartMs, id);
  });
}
const log = (entry: object): void => console.log(JSON.stringify(entry));
const tell = (worker: Worker, m: ToWorker, socket?: Socket): void => {
  worker.process.send(m, socket, {}, error => { if (error) socket?.destroy(); });
};

/** Put a new room on the emptiest process, or return null when all are full or none answers. */
async function openRoom(): Promise<RoomTicket | null> {
  const worker = [...workers.values()].filter(w => w.ready && w.rooms.size < ROOMS).sort((a, b) => a.rooms.size - b.rooms.size)[0];
  if (!worker || stopping) return null;
  let room: string;
  do room = Array.from({ length: CODE_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(room));
  const ticket = (): string => randomBytes(24).toString('base64url');
  const tickets: Tickets = { near: ticket(), far: ticket() };
  worker.rooms.add(room); rooms.set(room, { worker, tickets, joined: false });
  const opened = await new Promise<boolean>(settle => {
    worker.opening.set(room, settle);
    setTimeout(settle, serverConfig.openTimeoutMs, false);
    tell(worker, { type: 'open', room, tickets });
  });
  worker.opening.delete(room);
  // After a timeout the room stays counted; the process reports it closed once nobody comes.
  return opened ? { room, side: 'near', ticket: tickets.near } : null;
}

let requests = new Map<string, number>();
setInterval(() => { requests = new Map(); }, 60_000).unref();
/** Only a proxy on this machine may say who the visitor is. */
function visitor(req: IncomingMessage): string {
  const from = req.socket.remoteAddress ?? '', local = /^(::1|(::ffff:)?127\.)/.test(from);
  return local && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() || from;
}
function allowed(req: IncomingMessage): boolean {
  const who = visitor(req), n = (requests.get(who) ?? 0) + 1;
  requests.set(who, n);
  return n <= serverConfig.requestsPerMinute;
}

function reply(res: ServerResponse, status: number, body: object): void {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}
const http = createServer(async (req, res) => {
  const path = (req.url ?? '').split('?')[0], named = /^\/api\/rooms\/(\w{1,12})(\/join)?$/.exec(path);
  if (req.method === 'GET' && path === '/api/status') {
    return reply(res, 200, { rooms: rooms.size, workers: [...workers.values()].map(w => ({ id: w.id, ready: w.ready, rooms: w.rooms.size, capacity: ROOMS })) });
  }
  // GET names a room to see if it still exists; POST opens or joins one.
  if (req.method !== (named && !named[2] ? 'GET' : 'POST') || path !== '/api/rooms' && !named) return reply(res, 404, { error: 'not found' });
  if (!allowed(req)) return reply(res, 429, { error: 'too many requests' });
  if (named) {
    const room = named[1].toUpperCase(), found = rooms.get(room);
    if (!found) return reply(res, 404, { error: 'no such room' });
    if (!named[2]) return reply(res, 200, { room });
    // Handed out once: whoever holds it can take the seat back after a lost connection.
    if (found.joined) return reply(res, 409, { error: 'taken' });
    found.joined = true;
    return reply(res, 200, { room, side: 'far', ticket: found.tickets.far } satisfies RoomTicket);
  }
  const ticket = await openRoom();
  return ticket ? reply(res, 201, ticket) : reply(res, 503, { error: 'full' });
});
http.on('upgrade', (req, socket, head) => {
  const code = /^\/match\/(\w{1,12})$/.exec(req.url ?? '')?.[1], found = code && rooms.get(code);
  socket.on('error', () => socket.destroy());
  if (!code || !found) return void socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
  tell(found.worker, { type: 'connect', room: code, url: req.url!, headers: req.headers, head: head.toString('base64') }, socket as Socket);
});

function stop(): void {
  if (stopping) return;
  stopping = true;
  http.close();
  for (const w of workers.values()) if (w.process.connected) tell(w, { type: 'stop' });
  setTimeout(() => process.exit(0), 1_000);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

for (let id = 1; id <= WORKERS; id++) start(id);
http.listen(PORT, HOST, () => log({ listening: `http://${HOST}:${(http.address() as AddressInfo).port}`, workers: WORKERS, roomsPerWorker: ROOMS }));

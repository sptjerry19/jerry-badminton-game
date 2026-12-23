// One match process. It is started by main.ts, which hands it rooms and already accepted connections.
import type { IncomingMessage } from 'node:http';
import type { Socket } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import modelUrl from '../../public/models/athlete.glb?url&inline';
import { parseSimulationTemplate } from '../simulation/SimulationFigure';
import { RoomHost, type Peer, type RoomResult, type Tickets } from './RoomHost';
import { serverConfig } from './serverConfig';

export type ToWorker =
  | { type: 'open'; room: string; tickets: Tickets }
  | { type: 'connect'; room: string; url: string; headers: IncomingMessage['headers']; head: string }
  | { type: 'stop' };
export type FromWorker =
  | { type: 'ready' }
  | { type: 'opened'; room: string }
  | { type: 'closed'; room: string; result: RoomResult };

const tell = (m: FromWorker): void => { if (process.connected) process.send!(m); };
const clock = (): number => performance.now();
const model = new Uint8Array(Buffer.from(modelUrl.slice(modelUrl.indexOf(',') + 1), 'base64'));
const host = new RoomHost(await parseSimulationTemplate(model.buffer), (room, result) => tell({ type: 'closed', room, result }));
const sockets = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: serverConfig.maxMessageBytes });

let running = false;
function loop(): void {
  const wait = host.run(clock);
  running = wait !== null;
  if (wait !== null) setTimeout(loop, wait);
}

function seat(ws: WebSocket, room: string): void {
  const peer: Peer = { send: text => { if (ws.readyState === ws.OPEN) ws.send(text); }, close: () => ws.close(), backlog: () => ws.bufferedAmount };
  let joined = false;
  const late = setTimeout(() => { if (!joined) ws.terminate(); }, serverConfig.joinMs);
  ws.on('message', async data => {
    joined = true;
    await host.receive(peer, room, String(data), clock());
    if (!running && host.playing) loop();
  });
  // An oversized or broken frame arrives here; `close` follows.
  ws.on('error', () => ws.terminate());
  ws.on('close', () => { clearTimeout(late); host.drop(peer); });
}

function stop(): void { host.stop(); setTimeout(() => process.exit(0), 200); }

process.on('message', (m: ToWorker, socket?: Socket) => {
  if (m.type === 'open') { host.open(m.room, m.tickets, clock()); tell({ type: 'opened', room: m.room }); }
  if (m.type === 'stop') stop();
  // The browser may already be gone, and then there is no socket.
  if (m.type !== 'connect' || !socket) return;
  socket.on('error', () => socket.destroy());
  const request = { method: 'GET', url: m.url, headers: m.headers } as IncomingMessage;
  sockets.handleUpgrade(request, socket, Buffer.from(m.head, 'base64'), ws => seat(ws, m.room));
});
// Ctrl+C reaches the whole group; main.ts decides when matches end. Without it there is no way in.
process.on('SIGINT', () => {});
process.on('disconnect', stop);

let reported = 0;
setInterval(() => {
  host.sweep(clock());
  if (host.droppedMs - reported > serverConfig.maxStallMs) {
    reported = host.droppedMs;
    console.warn(JSON.stringify({ worker: process.env.WORKER_ID, overloaded: true, droppedMs: Math.round(reported), rooms: host.size }));
  }
}, serverConfig.sweepMs);
tell({ type: 'ready' });

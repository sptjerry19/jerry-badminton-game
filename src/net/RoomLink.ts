import type { Side } from '../game/types';
import { PROTOCOL_VERSION, type ClientPacket, type Snapshot } from './Protocol';

/** Why the server would not seat a connection. */
export type Refusal = 'version' | 'ticket';
/**
 * Why a room ended. `left` and `away` name the player who gave the match up; `expired` and `server`
 * (faults and shutdown) count against nobody. `replaced`: the same seat was opened elsewhere.
 */
export type CloseReason = 'finished' | 'left' | 'away' | 'expired' | 'server' | 'replaced';

/** Everything the server says over the room's WebSocket, as JSON text. */
export type ServerMessage =
  /** Repeated every second until the second player is there. */
  | { type: 'waiting' }
  /** Also sent on return to a running match: always answer it with a new NetClient. */
  | { type: 'start'; side: Side; match: string }
  /** The other player lost the connection and has `holdMs` left to return, or is back. */
  | { type: 'opponent'; away: boolean; holdMs: number }
  | { type: 'snapshot'; snapshot: Snapshot }
  | { type: 'refused'; why: Refusal }
  | { type: 'closed'; why: CloseReason; by?: Side };
/** What a link reports: the server's words, plus what only this end can know. */
export type LinkMessage = ServerMessage
  /** The connection was lost; the link is trying to return and will report `start` or `waiting`. */
  | { type: 'reconnecting' }
  /** The room no longer exists, or the server could not be reached for as long as it holds a seat. */
  | { type: 'closed'; why: 'gone' };
/** Everything a client says; the first message must be `join`. */
export type ClientMessage =
  | { type: 'join'; v: number; ticket: string }
  | { type: 'input'; packet: ClientPacket }
  | { type: 'leave' };

/** One player's right to sit in one room, also after a reload. The ticket is a secret; share only the room code. */
export interface RoomTicket { room: string; side: Side; ticket: string }

export interface RoomLink {
  send(packet: ClientPacket): void;
  /** Leave for good, which gives up a running match. Just losing the page keeps the seat for a while. */
  close(): void;
}

/** The service answered with an error; `status` is 404 for an unknown code, 409 for a full room and 503 for a full server. */
export class RoomRequestError extends Error {
  constructor(readonly status: number) { super(`Room request failed: ${status}`); }
}

async function request(url: URL): Promise<RoomTicket> {
  const response = await fetch(url, { method: 'POST' });
  if (!response.ok) throw new RoomRequestError(response.status);
  return await response.json() as RoomTicket;
}

/** Open a new room and take its first seat. `server` is the page's own origin by default. */
export const createRoom = (server: string): Promise<RoomTicket> => request(new URL('/api/rooms', server));

/** Take the second seat of a friend's room. */
export const joinRoom = (server: string, room: string): Promise<RoomTicket> =>
  request(new URL(`/api/rooms/${encodeURIComponent(room)}/join`, server));

/** The server speaks at least once a second; longer silence means the connection is dead. */
const SILENT_MS = 4_000, RETRY_MS = 1_000, GIVE_UP_MS = 35_000;

/**
 * Connect a ticket to its room, and come back by itself when the connection is lost.
 * @example const link = openLink(location.origin, await createRoom(location.origin), m => show(m));
 */
export function openLink(server: string, { room, ticket }: RoomTicket, receive: (m: LinkMessage) => void): RoomLink {
  const url = new URL(`/match/${room}`, server);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  let socket: WebSocket | null = null, heardAt = 0, lostAt: number | null = null, started = false, ended = false;
  const send = (m: ClientMessage): void => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m)); };
  const finish = (): void => { ended = true; clearInterval(watch); };
  const connect = (): void => {
    const ws = socket = new WebSocket(url);
    heardAt = performance.now(); started = false;
    ws.onopen = () => send({ type: 'join', v: PROTOCOL_VERSION, ticket });
    ws.onmessage = e => {
      if (ws !== socket || ended) return;
      const m = JSON.parse(e.data as string) as ServerMessage;
      heardAt = performance.now(); lostAt = null;
      if (m.type === 'closed' || m.type === 'refused') finish();
      receive(m);
      // Until then the caller still holds the previous connection's client, whose numbering is void.
      if (m.type === 'start') started = true;
    };
    ws.onclose = () => { if (ws === socket) lost(); };
  };
  const lost = (): void => {
    if (ended) return;
    const dead = socket;
    socket = null; dead?.close();
    if (lostAt === null) { lostAt = performance.now(); receive({ type: 'reconnecting' }); }
    setTimeout(() => void retry(), RETRY_MS);
  };
  const retry = async (): Promise<void> => {
    if (ended) return;
    // A refused WebSocket does not say why, so ask whether the room is still there.
    const status = await fetch(new URL(`/api/rooms/${room}`, server), { signal: AbortSignal.timeout(SILENT_MS) }).then(r => r.status, () => 0);
    if (ended) return;
    if (status === 200) return connect();
    if (status !== 404 && performance.now() - lostAt! < GIVE_UP_MS) return lost();
    finish(); receive({ type: 'closed', why: 'gone' });
  };
  const watch = setInterval(() => { if (socket && performance.now() - heardAt > SILENT_MS) lost(); }, 1_000);
  connect();
  return {
    send: packet => { if (started) send({ type: 'input', packet }); },
    close: () => { send({ type: 'leave' }); finish(); socket?.close(); },
  };
}

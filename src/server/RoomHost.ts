import { randomInt, randomUUID } from 'node:crypto';
import type { Group } from 'three';
import { other, type Side } from '../game/types';
import { netConfig } from '../net/NetConfig';
import { PROTOCOL_VERSION } from '../net/Protocol';
import type { ClientMessage, CloseReason, Refusal, ServerMessage } from '../net/RoomLink';
import { MatchRoom } from './MatchRoom';
import { serverConfig } from './serverConfig';

/** One player's connection, whatever carries it. */
export interface Peer {
  send(text: string): void;
  close(): void;
  /** Bytes accepted by send() but not yet on the wire. */
  backlog(): number;
}
export type Tickets = Record<Side, string>;

/** How a room ended. `match`, `score` and `winner` are null when no match was played or nobody may lose it. */
export interface RoomResult {
  why: CloseReason;
  /** Who gave up the match, by choice (`left`) or by staying away too long (`away`). */
  by?: Side;
  match: string | null;
  score: Record<Side, number> | null;
  winner: Side | null;
}

/** A seat outlives its connection, so its player can return to it. */
interface Seat { peer: Peer | null; readonly side: Side; heardAt: number; away: boolean }
interface Room {
  readonly id: string;
  readonly tickets: Tickets;
  readonly seats: Partial<Record<Side, Seat>>;
  match: MatchRoom | null;
  /** The match is being built. */
  starting: boolean;
  /** When the current stage began: opened, first player seated, or match started. */
  since: number;
  settledAt: number | null;
}
const SIDES = ['near', 'far'] as const;
const TICK_MS = 1000 / netConfig.tickRate;

/**
 * Every room of one match process. All matches advance on one clock. It has no sockets or timers;
 * the caller passes the time in milliseconds, delivers messages and calls run() and sweep().
 */
export class RoomHost {
  /** Simulated time lost to stalls so far; above zero means this process has too many rooms. */
  droppedMs = 0;
  private readonly rooms = new Map<string, Room>();
  private readonly peers = new Map<Peer, { room: Room; seat: Seat }>();
  private next = 0;

  constructor(private readonly template: Group, private readonly onClosed: (room: string, result: RoomResult) => void) {}

  get size(): number { return this.rooms.size; }
  /** Matches being simulated now. */
  get playing(): number { let n = 0; for (const r of this.rooms.values()) if (r.match) n++; return n; }

  /** Reserve a room for the holders of two tickets. */
  open(id: string, tickets: Tickets, now: number): void {
    this.rooms.set(id, { id, tickets, seats: {}, match: null, starting: false, since: now, settledAt: null });
  }

  /** Take one message from a connection to `roomId`. The first one must present that room's ticket. */
  async receive(peer: Peer, roomId: string, text: string, now: number): Promise<void> {
    let m: ClientMessage;
    try { m = JSON.parse(text) as ClientMessage; } catch { return peer.close(); }
    const known = this.peers.get(peer);
    if (!known) return this.join(peer, this.rooms.get(roomId), m, now);
    known.seat.heardAt = now;
    if (known.seat.away) this.mark(known.room, known.seat, false);
    if (m?.type === 'input') known.room.match?.receive(known.seat.side, m.packet);
    if (m?.type === 'leave') this.close(known.room, 'left', known.seat.side);
  }

  /** The connection is gone, but its player may come back with the same ticket. */
  drop(peer: Peer): void {
    const known = this.peers.get(peer);
    if (!known) return;
    this.peers.delete(peer);
    known.seat.peer = null;
    this.mark(known.room, known.seat, true);
  }

  /** Run every tick that is due. Returns milliseconds until the next one, or null when nothing is playing. */
  run(clock: () => number): number | null {
    const now = clock();
    if (now - this.next > serverConfig.maxStallMs) { this.droppedMs += now - this.next; this.next = now; }
    while (this.next <= clock()) {
      const playing = [...this.rooms.values()].filter(r => r.match);
      if (!playing.length) return null;
      for (const room of playing) this.step(room);
      this.next += TICK_MS;
    }
    return Math.max(0, this.next - clock());
  }

  /** Notice lost players, and close rooms whose players never came, stayed away or are done. */
  sweep(now: number): void {
    const { firstPlayerMs, secondPlayerMs, holdMs, awayMs, matchMs, lingerMs } = serverConfig;
    for (const room of [...this.rooms.values()]) {
      const seats = SIDES.flatMap(s => room.seats[s] ?? []), age = now - room.since;
      if (!room.match) {
        if (age > (seats.length ? secondPlayerMs : firstPlayerMs)) this.close(room, 'expired');
        // Repeated so that a waiting client can tell a quiet room from a dead connection.
        else for (const s of seats) if (s.peer) send(s.peer, { type: 'waiting' });
        continue;
      }
      for (const s of seats) if (!s.away && now - s.heardAt > awayMs) this.mark(room, s, true, now - s.heardAt);
      // A player lost at the very end still gets the hold time to come back and see the result.
      if (!room.match.settled || seats.some(s => s.away)) room.settledAt = null; else room.settledAt ??= now;
      const lost = seats.find(s => now - s.heardAt > holdMs);
      if (room.settledAt !== null && now - room.settledAt >= lingerMs) this.close(room, 'finished');
      else if (age > matchMs || lost && seats.every(s => s.away)) this.close(room, 'expired');
      else if (lost) this.close(room, 'away', lost.side);
    }
  }

  /** End every room because the process is stopping. */
  stop(): void { for (const room of [...this.rooms.values()]) this.close(room, 'server'); }

  private async join(peer: Peer, room: Room | undefined, m: ClientMessage, now: number): Promise<void> {
    const refuse = (why: Refusal): void => { send(peer, { type: 'refused', why }); peer.close(); };
    if (m?.type !== 'join') return peer.close();
    if (m.v !== PROTOCOL_VERSION) return refuse('version');
    const side = room && SIDES.find(s => room.tickets[s] === m.ticket);
    if (!room || !side) return refuse('ticket');
    let seat = room.seats[side];
    if (!seat) { seat = room.seats[side] = { peer: null, side, heardAt: now, away: false }; room.since = now; }
    // The old connection may be dead without the server knowing, so the newest one wins.
    if (seat.peer) { this.peers.delete(seat.peer); send(seat.peer, { type: 'closed', why: 'replaced' }); seat.peer.close(); }
    seat.peer = peer; seat.heardAt = now;
    this.peers.set(peer, { room, seat });
    if (room.match) {
      room.match.rejoin(side);
      this.begin(room, seat, now);
      return this.mark(room, seat, false);
    }
    seat.away = false;
    if (room.starting) return;
    if (!room.seats.near?.peer || !room.seats.far?.peer) return send(peer, { type: 'waiting' });
    room.starting = true;
    try {
      const match = await MatchRoom.create(this.template, { id: randomUUID(), seed: randomInt(2 ** 31) });
      // The room may have closed, or a player dropped, while the match was being built.
      if (this.rooms.get(room.id) !== room) return;
      if (!this.playing) this.next = now;
      room.match = match; room.since = now;
      for (const s of SIDES) { const seated = room.seats[s]!; seated.heardAt = now; this.begin(room, seated, now); }
    } catch (error) { this.fault(room, error); }
  }

  /** Put a connected player into the running match. */
  private begin(room: Room, { peer, side }: Seat, now: number): void {
    if (!peer) return;
    send(peer, { type: 'start', side, match: room.match!.id });
    const rival = room.seats[other(side)]!;
    if (rival.away) send(peer, { type: 'opponent', away: true, holdMs: serverConfig.holdMs - (now - rival.heardAt) });
  }

  /** Record whether a player is connected and tell the other one. */
  private mark(room: Room, seat: Seat, away: boolean, silentMs = 0): void {
    if (seat.away === away) return;
    seat.away = away;
    const rival = room.seats[other(seat.side)]?.peer;
    if (room.match && rival) send(rival, { type: 'opponent', away, holdMs: serverConfig.holdMs - silentMs });
  }

  private step(room: Room): void {
    try {
      for (const { side, snapshot } of room.match!.step()) {
        const { peer } = room.seats[side]!;
        if (peer && peer.backlog() <= serverConfig.maxBacklogBytes) send(peer, { type: 'snapshot', snapshot });
      }
    } catch (error) { this.fault(room, error); }
  }

  /** One broken match must not take the other rooms with it. */
  private fault(room: Room, error: unknown): void { console.error('match failed', room.id, error); this.close(room, 'server'); }

  /** End a room exactly once. A match already decided is `finished` whatever happens afterwards. */
  private close(room: Room, reason: CloseReason, quitter?: Side): void {
    if (!this.rooms.delete(room.id)) return;
    const { match } = room, over = match?.over, why = over ? 'finished' : reason, by = over ? undefined : quitter;
    const winner = over ? match!.match.flow.rules.winner() : match && by ? other(by) : null;
    for (const s of SIDES) {
      const peer = room.seats[s]?.peer;
      if (!peer) continue;
      this.peers.delete(peer);
      send(peer, { type: 'closed', why, by }); peer.close();
    }
    this.onClosed(room.id, { why, by, match: match?.id ?? null, score: match && { ...match.match.flow.rules.score }, winner });
  }
}

function send(peer: Peer, message: ServerMessage): void { peer.send(JSON.stringify(message)); }

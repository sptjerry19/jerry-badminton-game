import type { CourtVisualId } from '../src/court/CourtRegistry';
import type { CharacterId, Side } from '../src/game/types';
import { LOBBY_VERSION, ROOM_CODE, type LobbyErrorCode, type LobbyMessage, type LobbyRequest, type RoomState } from '../src/net/LobbyProtocol';
import { netConfig } from '../src/net/NetConfig';
import { motionStyles } from '../src/player/MotionStyle';
import { lobbyConfig, type LobbyConfig } from './LobbyConfig';
import type { MatchRoom } from './MatchRoom';

export interface User { id: number; name: string; avatar: string | null }
export type AuthResult = { user: User } | { error: 'auth' | 'auth-unavailable' };
/** One socket, reduced to what the lobby needs. */
export interface Connection {
  send(text: string): void;
  close(code: number, reason: string): void;
  /** Bytes accepted but not yet sent. */
  readonly buffered: number;
}
export type LobbyMatch = Pick<MatchRoom, 'winner' | 'score' | 'settled' | 'step' | 'receive' | 'rejoin'>;
export interface MatchSetup { id: string; seed: number; points: 11 | 21; characters: Record<Side, CharacterId> }
export interface LobbyOptions {
  /** Milliseconds from any fixed point; must not go backwards. */
  now(): number;
  /** Who a token belongs to, according to Jbam. */
  authenticate(token: string): Promise<AuthResult>;
  createMatch(setup: MatchSetup): Promise<LobbyMatch>;
  limits?: Partial<LobbyConfig>;
  /** Receives room life-cycle events; never tokens, names or room codes. */
  log?(event: string, detail: Record<string, unknown>): void;
}

/** Why the server closed a socket. A client reconnects by itself only after `silent`, 1001 or a network loss. */
export const CLOSE = { shutdown: 1001, policy: 1008, version: 4000, auth: 4001, unavailable: 4002, replaced: 4003, silent: 4004 } as const;

/** One open socket; made by Lobby.open and handed back with every message. */
export interface Client {
  readonly conn: Connection;
  readonly openedAt: number;
  phase: 'new' | 'checking' | 'ready' | 'gone';
  user: User | null;
  budget: number; budgetAt: number; overBudget: number;
}
interface Player {
  readonly user: User; readonly character: CharacterId;
  side: Side; client: Client | null; rematch: boolean;
  /** Set while the match waits for this player. */
  awaySince: number; deadline: number; graceLeft: number;
  /** Match id of this player's current NetClient, and when it last spoke (0 = not yet). */
  match: string; heardAt: number;
}
interface Room {
  readonly code: string; readonly points: 11 | 21; readonly court: CourtVisualId;
  state: RoomState['state']; players: Player[]; result?: RoomState['result'];
  /** Expiry while waiting or over. */
  deadline: number;
  /** Changes with every match, so a slow createMatch cannot land in the wrong one. */
  round: string; match: LobbyMatch | null;
  running: boolean; readyBy: number; next: number; endedAt: number;
}
interface Waiting { client: Client; court: CourtVisualId; character: CharacterId }

const COURTS: Record<CourtVisualId, true> = { 'jerry-outdoor': true, 'training-center': true, 'professional-arena': true };
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOKEN = /^[\w.~+/=-]{1,4096}$/;
const INTERVAL = 1000 / netConfig.tickRate;
const TEXT: Record<LobbyErrorCode, string> = {
  version: 'Phiên bản game đã cũ, hãy tải lại trang.',
  auth: 'Phiên đăng nhập không còn hiệu lực, hãy đăng nhập lại.',
  'auth-unavailable': 'Chưa kiểm tra được tài khoản, hãy thử lại sau.',
  'bad-request': 'Yêu cầu không hợp lệ lúc này.',
  'no-room': 'Không tìm thấy phòng này.',
  'room-full': 'Phòng đã đủ người.',
  'server-full': 'Máy chủ đang đầy, hãy thử lại sau.',
  replaced: 'Tài khoản này vừa vào game ở nơi khác.',
  'rate-limited': 'Bạn thử mã quá nhiều lần, hãy đợi một chút.',
};

const isCourt = (v: unknown): v is CourtVisualId => typeof v === 'string' && Object.hasOwn(COURTS, v);
const isCharacter = (v: unknown): v is CharacterId => typeof v === 'string' && Object.hasOwn(motionStyles, v);

/** Read an untrusted message; null unless every field is what the protocol says. */
export function parseRequest(text: string): LobbyRequest | null {
  let m: Record<string, unknown> | null;
  try { m = JSON.parse(text); } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  const { type, character, court, points, code } = m;
  switch (type) {
    case 'hello': return typeof m.v === 'number' && typeof m.token === 'string' ? { type, v: m.v, token: m.token } : null;
    case 'create': return (points === 11 || points === 21) && isCourt(court) && isCharacter(character) ? { type, points, court, character } : null;
    case 'join': return typeof code === 'string' && ROOM_CODE.test(code) && isCharacter(character) ? { type, code, character } : null;
    case 'quick': return isCourt(court) && isCharacter(character) ? { type, court, character } : null;
    case 'rematch': case 'leave': return { type };
    // The simulation validates the packet's contents itself.
    case 'input': return m.packet && typeof m.packet === 'object' ? { type, packet: m.packet as never } : null;
    default: return null;
  }
}

/**
 * Rooms, queue, seats, reconnects and rematches. Has no sockets or timers: the transport hands in
 * messages and calls tick(); the clock, Jbam and the simulation are injected.
 */
export class Lobby {
  private readonly limits: LobbyConfig;
  private readonly clients = new Set<Client>();
  /** The one live connection of each account. */
  private readonly online = new Map<number, Client>();
  private readonly rooms = new Map<string, Room>();
  private readonly seats = new Map<number, { room: Room; player: Player }>();
  private queue: Waiting[] = [];
  private readonly attempts = new Map<number, { left: number; at: number }>();
  private checking = 0;
  private stopped = false;

  constructor(private readonly options: LobbyOptions) { this.limits = { ...lobbyConfig, ...options.limits }; }

  /** Counts for the health page. */
  get stats() { return { sockets: this.clients.size, players: this.online.size, rooms: this.rooms.size, queue: this.queue.length }; }

  /** Register a new socket. It must say hello before anything else. */
  open(conn: Connection): Client {
    const now = this.options.now();
    const client: Client = { conn, openedAt: now, phase: 'new', user: null, budget: this.limits.messageBurst, budgetAt: now, overBudget: 0 };
    if (this.stopped) this.hangUp(client, CLOSE.shutdown, 'shutdown'); else this.clients.add(client);
    return client;
  }

  /** Take one untrusted text message. Never throws. */
  receive(client: Client, text: string): void {
    if (client.phase === 'gone' || !this.afford(client, 1)) return;
    const request = parseRequest(text);
    if (request?.type !== 'input' && !this.afford(client, this.limits.requestCost - 1)) return;
    try { this.handle(client, request); }
    catch (error) {
      this.options.log?.('request-failed', { type: request?.type, error: String(error) });
      const seat = this.seatOf(client);
      if (seat) this.closeRoom(seat.room, 'error');
    }
  }

  /** The socket has closed, for whatever reason. */
  drop(client: Client): void {
    if (client.phase === 'gone') return;
    client.phase = 'gone';
    this.clients.delete(client);
    this.unqueue(client);
    const seat = this.seatOf(client);
    if (client.user && this.online.get(client.user.id) === client) this.online.delete(client.user.id);
    if (seat) this.away(seat.room, seat.player);
  }

  /** Run everything due by now. Returns how many milliseconds may pass before the next call. */
  tick(): number {
    const now = this.options.now();
    for (const client of this.clients) {
      if (client.phase !== 'ready' && now - client.openedAt >= this.limits.authMs) this.hangUp(client, CLOSE.policy, 'hello timeout');
    }
    let wait = this.limits.idleTickMs;
    for (const room of this.rooms.values()) {
      try { this.advance(room, now); }
      catch (error) {
        this.options.log?.('room-failed', { match: room.round, error: error instanceof Error ? error.stack : String(error) });
        this.closeRoom(room, 'error');
      }
      if (room.running) wait = Math.min(wait, Math.max(0, room.next - this.options.now()));
    }
    return wait;
  }

  /** Tell everyone, close every room and refuse new sockets. */
  shutdown(): void {
    this.stopped = true;
    for (const { client } of this.queue) this.send(client, { type: 'closed', reason: 'shutdown' });
    this.queue = [];
    for (const room of this.rooms.values()) this.closeRoom(room, 'shutdown');
    for (const client of this.clients) this.hangUp(client, CLOSE.shutdown, 'shutdown');
  }

  // --- requests ---

  private handle(client: Client, request: LobbyRequest | null): void {
    if (client.phase !== 'ready') {
      if (client.phase === 'new') this.hello(client, request); else this.fail(client, 'bad-request');
      return;
    }
    if (!request || request.type === 'hello') return this.fail(client, 'bad-request');
    const user = client.user!, seat = this.seatOf(client);
    switch (request.type) {
      case 'input': return this.input(seat, request.packet);
      case 'leave': return this.leave(client, seat);
      case 'rematch': return this.rematch(client, seat);
      case 'join': {
        if (seat) return seat.room.code === request.code ? this.send(client, this.roomMessage(seat.room)) : this.fail(client, 'bad-request');
        if (!this.mayGuess(user.id)) return this.fail(client, 'rate-limited');
        const room = this.rooms.get(request.code);
        if (room?.state !== 'waiting') {
          this.attempts.get(user.id)!.left--;
          return this.fail(client, room ? 'room-full' : 'no-room');
        }
        this.unqueue(client);
        this.sit(room, client, request.character);
        return this.begin(room);
      }
      case 'create': {
        if (seat) return this.fail(client, 'bad-request');
        if (this.rooms.size >= this.limits.roomCap) return this.fail(client, 'server-full');
        this.unqueue(client);
        const room = this.openRoom(request.points, request.court);
        this.sit(room, client, request.character);
        return this.broadcast(room);
      }
      case 'quick': {
        if (seat) return this.fail(client, 'bad-request');
        this.unqueue(client);
        if (this.queue.length >= this.limits.queueCap) return this.fail(client, 'server-full');
        this.queue.push({ client, court: request.court, character: request.character });
        this.send(client, { type: 'queued' });
        return this.pair();
      }
    }
  }

  private hello(client: Client, request: LobbyRequest | null): void {
    const refuse = (code: LobbyErrorCode, close: number) => { this.fail(client, code); this.hangUp(client, close, code); };
    if (request?.type !== 'hello') return refuse('bad-request', CLOSE.policy);
    if (request.v !== LOBBY_VERSION) return refuse('version', CLOSE.version);
    if (!TOKEN.test(request.token)) return refuse('bad-request', CLOSE.policy);
    if (this.checking >= this.limits.maxPendingAuth) return refuse('server-full', CLOSE.unavailable);
    client.phase = 'checking';
    this.checking++;
    this.options.authenticate(request.token).catch((): AuthResult => ({ error: 'auth-unavailable' })).then(result => {
      this.checking--;
      if (client.phase !== 'checking') return;
      if ('error' in result) return refuse(result.error, result.error === 'auth' ? CLOSE.auth : CLOSE.unavailable);
      this.enter(client, result.user);
    });
  }

  /** Signed in: replace this account's older connection and take over its seat. */
  private enter(client: Client, user: User): void {
    client.user = user; client.phase = 'ready';
    const older = this.online.get(user.id), seat = this.seats.get(user.id);
    this.online.set(user.id, client);
    if (seat) {
      const { player } = seat, now = this.options.now();
      player.client = client;
      if (player.awaySince) player.graceLeft -= now - player.awaySince;
      player.awaySince = player.deadline = 0;
    }
    if (older) { this.fail(older, 'replaced'); this.hangUp(older, CLOSE.replaced, 'replaced'); }
    this.send(client, { type: 'welcome', user, seated: Boolean(seat) });
    if (!seat) return;
    this.broadcast(seat.room);
    this.arm(seat.room);
  }

  private leave(client: Client, seat: ReturnType<Lobby['seatOf']>): void {
    this.unqueue(client);
    if (!seat) return this.send(client, { type: 'closed', reason: 'left' });
    const { room, player: { side } } = seat;
    this.closeRoom(room, room.state === 'playing' && !room.match?.winner ? 'forfeit' : 'left', side);
  }

  private rematch(client: Client, seat: ReturnType<Lobby['seatOf']>): void {
    if (seat?.room.state !== 'over') return this.fail(client, 'bad-request');
    const { room, player } = seat;
    player.rematch = true;
    if (!room.players.every(p => p.rematch)) return this.broadcast(room);
    room.players.reverse();
    room.players.forEach((p, n) => { p.side = n ? 'far' : 'near'; });
    this.begin(room);
  }

  private input(seat: ReturnType<Lobby['seatOf']>, packet: { match?: unknown }): void {
    if (!seat?.room.match || packet.match !== seat.player.match) return;
    seat.player.heardAt = this.options.now();
    // Before the clock runs a packet only says "ready": its timing would mislead both ends.
    if (seat.room.running) seat.room.match.receive(seat.player.side, packet);
  }

  // --- rooms ---

  private openRoom(points: 11 | 21, court: CourtVisualId): Room {
    let code: string;
    // 32 letters divide 256 evenly, so every code is equally likely.
    do code = Array.from(crypto.getRandomValues(new Uint8Array(6)), n => ALPHABET[n % 32]).join(''); while (this.rooms.has(code));
    const room: Room = { code, points, court, state: 'waiting', players: [], deadline: this.options.now() + this.limits.waitingRoomMs,
      round: '', match: null, running: false, readyBy: 0, next: 0, endedAt: 0 };
    this.rooms.set(code, room);
    return room;
  }

  private sit(room: Room, client: Client, character: CharacterId): void {
    const player: Player = { user: client.user!, character, side: room.players.length ? 'far' : 'near', client, rematch: false,
      awaySince: 0, deadline: 0, graceLeft: 0, match: '', heardAt: 0 };
    room.players.push(player);
    this.seats.set(player.user.id, { room, player });
  }

  private pair(): void {
    while (this.queue.length >= 2 && this.rooms.size < this.limits.roomCap && !this.stopped) {
      const [a, b] = this.queue.splice(0, 2), room = this.openRoom(11, a.court);
      this.sit(room, a.client, a.character); this.sit(room, b.client, b.character);
      this.begin(room);
    }
  }

  /** Build a match for the two seated players; play starts when both clients are ready. */
  private begin(room: Room): void {
    const now = this.options.now(), round = room.round = crypto.randomUUID(), [near, far] = room.players;
    Object.assign(room, { state: 'playing', match: null, running: false, result: undefined, endedAt: 0 });
    for (const p of room.players) {
      p.rematch = false; p.graceLeft = this.limits.graceBudgetMs;
      p.awaySince = p.client ? 0 : now; p.deadline = p.client ? 0 : now + this.limits.graceMs;
    }
    this.broadcast(room);
    this.options.log?.('match', { match: round, points: room.points, rooms: this.rooms.size });
    this.options.createMatch({ id: round, seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1, points: room.points,
      characters: { near: near.character, far: far.character } }).then(match => {
      if (this.rooms.get(room.code) !== room || room.round !== round) return;
      room.match = match;
      this.arm(room);
    }).catch(error => {
      this.options.log?.('match-failed', { match: round, error: String(error) });
      if (room.round === round) this.closeRoom(room, 'error');
    });
  }

  /** Give both players a fresh start with the current state; nothing moves until they answer. */
  private arm(room: Room): void {
    const { match } = room;
    if (room.state !== 'playing' || !match || match.winner || room.players.some(p => !p.client)) return;
    room.running = false;
    room.readyBy = this.options.now() + this.limits.readyMs;
    for (const p of room.players) {
      p.match = match.rejoin(p.side); p.heardAt = 0;
      this.send(p.client!, { type: 'start', match: p.match, side: p.side });
    }
  }

  private away(room: Room, player: Player): void {
    const now = this.options.now();
    player.client = null; player.rematch = false;
    if (room.match?.winner) return this.finish(room);
    if (room.state === 'playing') {
      room.running = false;
      player.awaySince = now;
      player.deadline = now + Math.max(0, Math.min(this.limits.graceMs, player.graceLeft));
    }
    this.broadcast(room);
  }

  /** One room's share of a tick. */
  private advance(room: Room, now: number): void {
    if (room.state !== 'playing') { if (now >= room.deadline) this.closeRoom(room, 'expired'); return; }
    const late = room.players.filter(p => !p.client && now >= p.deadline).sort((a, b) => a.deadline - b.deadline)[0];
    if (late) return this.closeRoom(room, 'forfeit', late.side);
    if (room.running) {
      const silent = room.players.find(p => p.heardAt && now - p.heardAt >= this.limits.silentMs);
      if (silent?.client) return this.hangUp(silent.client, CLOSE.silent, 'silent');
    } else {
      if (!room.match || room.players.some(p => !p.client)) return;
      if (now < room.readyBy && room.players.some(p => !p.heardAt)) return;
      room.running = true; room.next = now;
    }
    if (now - room.next > this.limits.maxStallMs) room.next = now;
    while (room.running && room.next <= now) {
      const match = room.match!;
      for (const { side, snapshot } of match.step()) {
        const client = room.players.find(p => p.side === side)?.client;
        if (client && client.conn.buffered <= this.limits.snapshotBufferBytes) this.send(client, { type: 'snapshot', snapshot });
      }
      room.next += INTERVAL;
      if (!match.winner) continue;
      room.endedAt ||= now;
      if (match.settled || now - room.endedAt >= this.limits.settleMs) return this.finish(room);
    }
  }

  private finish(room: Room): void {
    const { winner, score } = room.match!;
    Object.assign(room, { state: 'over', result: { winner, score: { ...score } }, match: null, running: false,
      deadline: this.options.now() + this.limits.finishedRoomMs });
    this.options.log?.('over', { match: room.round, winner, score });
    this.broadcast(room);
  }

  private closeRoom(room: Room, reason: Extract<LobbyMessage, { type: 'closed' }>['reason'], side?: Side): void {
    if (this.rooms.get(room.code) !== room) return;
    this.rooms.delete(room.code);
    room.running = false; room.match = null;
    for (const p of room.players) this.seats.delete(p.user.id);
    for (const p of room.players) if (p.client) this.send(p.client, { type: 'closed', reason, ...(side && { side }) });
    this.options.log?.('closed', { match: room.round, reason, side, rooms: this.rooms.size });
    this.pair();
  }

  // --- plumbing ---

  private seatOf(client: Client) {
    const seat = client.user ? this.seats.get(client.user.id) : undefined;
    return seat?.player.client === client ? seat : undefined;
  }

  private unqueue(client: Client): void { this.queue = this.queue.filter(w => w.client !== client); }

  private roomMessage(room: Room): LobbyMessage {
    const now = this.options.now(), { code, points, court, state, result } = room;
    return { type: 'room', room: { code, points, court, state, ...(result && { result }), players: room.players.map(p => ({
      id: p.user.id, name: p.user.name, avatar: p.user.avatar, character: p.character, side: p.side,
      connected: p.client !== null, rematch: p.rematch, ...(p.awaySince && { graceMs: Math.max(0, p.deadline - now) }),
    })) } };
  }

  private broadcast(room: Room): void {
    const message = this.roomMessage(room);
    for (const p of room.players) if (p.client) this.send(p.client, message);
  }

  private fail(client: Client, code: LobbyErrorCode): void { this.send(client, { type: 'error', code, message: TEXT[code] }); }

  private send(client: Client, message: LobbyMessage): void {
    if (client.phase === 'gone') return;
    // Left to the ping timer of the transport when the peer is dead; this only bounds memory.
    if (client.conn.buffered > this.limits.maxBufferBytes) return;
    client.conn.send(JSON.stringify(message));
  }

  private hangUp(client: Client, code: number, reason: string): void {
    client.conn.close(code, reason);
    this.drop(client);
  }

  /** Spend from the socket's message budget; false when it has run out. */
  private afford(client: Client, cost: number): boolean {
    const now = this.options.now(), l = this.limits;
    client.budget = Math.min(l.messageBurst, client.budget + (now - client.budgetAt) / 1000 * l.messagesPerSecond);
    client.budgetAt = now;
    if (client.budget >= cost) { client.budget -= cost; return true; }
    if (++client.overBudget > l.maxOverBudget) this.hangUp(client, CLOSE.policy, 'too many messages');
    return false;
  }

  /** Whether this account may try another code; only failed tries are spent. */
  private mayGuess(id: number): boolean {
    const now = this.options.now(), { joinBurst, joinRefillMs } = this.limits;
    const refill = (a: { left: number; at: number }) => { a.left = Math.min(joinBurst, a.left + (now - a.at) / joinRefillMs); a.at = now; return a.left; };
    if (this.attempts.size > 1000) for (const [user, a] of this.attempts) if (refill(a) >= joinBurst) this.attempts.delete(user);
    const own = this.attempts.get(id) ?? { left: joinBurst, at: now };
    this.attempts.set(id, own);
    return refill(own) >= 1;
  }
}

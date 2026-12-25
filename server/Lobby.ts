import type { CourtVisualId } from '../src/court/CourtRegistry';
import { other, type CharacterId, type Side } from '../src/game/types';
import { INVITE_CODE, LOBBY_VERSION, QUICK_PHRASES, ROOM_CODE, type LobbyErrorCode, type LobbyMessage, type LobbyRequest,
  type QuickPhrase, type RoomPlayer, type RoomState, type Switch } from '../src/net/LobbyProtocol';
import type { MatchEnd, MatchResult } from '../src/net/MatchResult';
import { netConfig } from '../src/net/NetConfig';
import { motionStyles } from '../src/player/MotionStyle';
import { lobbyConfig, type LobbyConfig } from './LobbyConfig';
import { pickPair, type Candidate } from './Matchmaking';
import type { MatchRoom } from './MatchRoom';
import { RateWindow } from './RateWindow';

export interface User { id: number; name: string; avatar: string | null }
export type AuthResult = { user: User } | { error: 'auth' | 'auth-unavailable' };
/** One socket, reduced to what the lobby needs. */
export interface Connection {
  send(text: string): void;
  close(code: number, reason: string): void;
  /** Bytes accepted but not yet sent. */
  readonly buffered: number;
  /** Last measured round trip in milliseconds; null or absent until one is known. */
  readonly pingMs?: number | null;
}
export type LobbyMatch = Pick<MatchRoom, 'winner' | 'score' | 'settled' | 'step' | 'receive' | 'rejoin'> & Partial<Pick<MatchRoom, 'stats' | 'rejected'>>;
export interface MatchSetup { id: string; seed: number; points: 11 | 21; characters: Record<Side, CharacterId> }
export interface LobbyOptions {
  /** Milliseconds from any fixed point; must not go backwards. */
  now(): number;
  /** Who a token belongs to, according to Jbam. */
  authenticate(token: string): Promise<AuthResult>;
  createMatch(setup: MatchSetup): Promise<LobbyMatch>;
  limits?: Partial<LobbyConfig>;
  /** Wall clock for result records, in milliseconds since 1970. */
  date?(): number;
  /** Takes the one record of every match that ended. It must not throw; storing it is up to the caller. */
  record?(result: MatchResult, players: readonly User[]): void;
  /** Estimated strength of an account, for pairing strangers only; null when unknown. */
  skill?(userId: number): number | null;
  /** Receives room life-cycle events; never tokens, names or room codes. */
  log?(event: string, detail: Record<string, unknown>): void;
}

/** Why the server closed a socket. A client reconnects by itself only after `silent`, 1001 or a network loss. */
export const CLOSE = { shutdown: 1001, policy: 1008, version: 4000, auth: 4001, unavailable: 4002, replaced: 4003, silent: 4004, busy: 4005 } as const;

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
  ready: boolean; load?: RoomPlayer['load'];
  /** Set while the room waits for this player. */
  awaySince: number; deadline: number; graceLeft: number;
  /** Match id of this player's current NetClient, and when it last spoke (0 = not yet). */
  match: string; heardAt: number;
}
interface Room {
  readonly code: string; readonly quick: boolean; points: 11 | 21; court: CourtVisualId;
  state: RoomState['state']; players: Player[]; result?: RoomState['result'];
  /** Account that may invite and change the rules. */
  host: number;
  /** Changes with everything a player agrees to: rules, players and each loading. */
  rev: number;
  /** Expiry while not playing. */
  deadline: number;
  /** Changes with every match, so a slow createMatch cannot land in the wrong one. */
  round: string; match: LobbyMatch | null; startedAt: number; recorded: boolean;
  running: boolean; readyBy: number; next: number; endedAt: number;
}
interface Waiting extends Candidate { client: Client; court: CourtVisualId; character: CharacterId }
/** Two players out of the queue who have not both agreed yet. No room and no match exist for them. */
interface Offer { readonly id: string; readonly pair: readonly [Waiting, Waiting]; readonly accepted: Set<Client>; until: number }

const COURTS: Record<CourtVisualId, true> = { 'jerry-outdoor': true, 'training-center': true, 'professional-arena': true,
  'school-court': true, 'sunset-park': true, 'rooftop-court': true, 'night-stadium': true, 'championship-arena': true };
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOKEN = /^[\w.~+/=-]{1,4096}$/;
/** 32 letters divide 256 evenly, so every code is equally likely. */
const randomCode = (length: number): string => Array.from(crypto.getRandomValues(new Uint8Array(length)), n => ALPHABET[n % 32]).join('');
/** Free text longer than this, before it is cleaned and cut, is no honest client's. */
const RAW_TEXT_MAX = 2000;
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
  'invite-expired': 'Lời mời đã hết hạn, hãy nhờ bạn mời lại hoặc nhập mã phòng.',
  busy: 'Tài khoản này đang ở trong một phòng hoặc trận trên thiết bị khác.',
  'rate-limited': 'Bạn thử mã quá nhiều lần, hãy đợi một chút.',
  'online-off': 'Chơi online đang tạm tắt.',
  'matchmaking-off': 'Tìm trận đang tạm tắt.',
  'chat-off': 'Quick Chat đang tạm tắt.',
  'text-off': 'Nhắn chữ trong phòng đang tạm tắt.',
};

const isCourt = (v: unknown): v is CourtVisualId => typeof v === 'string' && Object.hasOwn(COURTS, v);
const isPhrase = (v: unknown): v is QuickPhrase => typeof v === 'string' && Object.hasOwn(QUICK_PHRASES, v);
const isCharacter = (v: unknown): v is CharacterId => typeof v === 'string' && Object.hasOwn(motionStyles, v);

/** Free text as others may see it: one line without control, invisible or direction characters, at most `max` characters. */
export function cleanText(text: string, max: number): string {
  // Composed first, so that cutting never tears an accent off its letter; more than two loose marks only smear over other lines.
  const line = text.normalize('NFC').replace(/[\p{Cc}\p{Cs}\u200b\u2028-\u202e\u2060-\u2069\ufeff]+/gu, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim();
  return Array.from(line).slice(0, max).join('').trimEnd();
}

/** Read an untrusted message; null unless every field is what the protocol says. */
export function parseRequest(text: string): LobbyRequest | null {
  let m: Record<string, unknown> | null;
  try { m = JSON.parse(text); } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  const { type, character, court, points, code, rev } = m, rules = (points === 11 || points === 21) && isCourt(court);
  switch (type) {
    case 'hello': return typeof m.v === 'number' && typeof m.token === 'string' ? { type, v: m.v, token: m.token, fresh: m.fresh === true } : null;
    case 'create': return rules && isCharacter(character) ? { type, points, court, character } : null;
    case 'join': return typeof code === 'string' && (ROOM_CODE.test(code) || INVITE_CODE.test(code)) && isCharacter(character) ? { type, code, character } : null;
    case 'quick': return isCourt(court) && isCharacter(character) ? { type, court, character } : null;
    case 'accept': return typeof m.offer === 'string' && m.offer.length <= 64 ? { type, offer: m.offer } : null;
    case 'configure': return rules ? { type, points, court } : null;
    case 'ready': return typeof m.ready === 'boolean' && Number.isSafeInteger(rev) ? { type, ready: m.ready, rev: rev as number } : null;
    case 'loaded': return typeof m.ok === 'boolean' && Number.isSafeInteger(rev) ? { type, ok: m.ok, rev: rev as number } : null;
    case 'chat': return isPhrase(m.phrase) ? { type, phrase: m.phrase } : typeof m.text === 'string' && m.text.length <= RAW_TEXT_MAX ? { type, text: m.text } : null;
    case 'rematch': case 'leave': case 'invite': return { type };
    // The simulation validates the packet's contents itself.
    case 'input': return m.packet && typeof m.packet === 'object' ? { type, packet: m.packet as never } : null;
    default: return null;
  }
}

/**
 * Rooms, invites, queue, offers, seats, reconnects, rematches, results and chat. Has no sockets or timers: the transport hands in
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
  private readonly offers = new Set<Offer>();
  /** Valid invites, oldest first. Only this map knows their room and age. */
  private readonly invites = new Map<string, { room: Room; until: number }>();
  private readonly chats: RateWindow;
  /** Results of matches that ended while the player was away. */
  private readonly missed = new Map<number, { result: MatchResult; until: number }>();
  private readonly attempts = new Map<number, { left: number; at: number }>();
  private checking = 0;
  private stopped = false;
  private tickedAt: number;
  /** When Jbam last could not say who somebody is; 0 once it answers again. */
  private authDownAt = 0;

  constructor(private readonly options: LobbyOptions) {
    this.limits = { ...lobbyConfig, ...options.limits };
    this.chats = new RateWindow(this.limits.chatCount, this.limits.chatWindowMs);
    this.tickedAt = options.now();
  }

  /** Counts for the health page. */
  get stats() { return { sockets: this.clients.size, players: this.online.size, rooms: this.rooms.size, queue: this.queue.length, offers: this.offers.size }; }

  /** Matches without a record yet, as the records they get if the server fails now. */
  get running(): { result: MatchResult; players: User[] }[] {
    return [...this.rooms.values()].filter(room => room.match && !room.recorded).map(room => ({ result: this.describe(room, 'service', null, undefined), players: room.players.map(p => p.user) }));
  }

  /** What the operator has switched off. */
  get off(): Switch[] { return (['online', 'matchmaking', 'chat', 'text'] as const).filter(name => !this.limits[name]); }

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
    const now = this.options.now(), lost = now - this.tickedAt;
    this.tickedAt = now;
    if (lost > this.limits.stallMs) this.forgive(lost);
    for (const client of this.clients) {
      if (client.phase !== 'ready' && now - client.openedAt >= this.limits.authMs) this.hangUp(client, CLOSE.policy, 'hello timeout');
    }
    for (const offer of this.offers) if (now >= offer.until) this.closeOffer(offer, 'expired', client => !offer.accepted.has(client));
    // Waiting alone makes more opponents acceptable.
    this.pair();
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
    for (const offer of this.offers) for (const { client } of offer.pair) this.send(client, { type: 'closed', reason: 'shutdown' });
    this.queue = []; this.offers.clear();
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
      case 'join': return this.join(client, seat, request.code, request.character);
      case 'create': {
        if (seat) return this.fail(client, 'bad-request');
        this.unqueue(client);
        if (this.full) return this.fail(client, 'server-full');
        const room = this.openRoom(request.points, request.court, false);
        this.sit(room, client, request.character);
        return this.broadcast(room);
      }
      case 'quick': {
        if (seat) return this.fail(client, 'bad-request');
        if (!this.limits.matchmaking) return this.fail(client, 'matchmaking-off');
        this.unqueue(client);
        if (this.queue.length >= this.limits.queueCap) return this.fail(client, 'server-full');
        this.queue.push({ client, court: request.court, character: request.character, skill: this.options.skill?.(user.id) ?? null, since: this.options.now() });
        this.send(client, { type: 'queued' });
        return this.pair();
      }
      case 'accept': return this.accept(client, request.offer);
      case 'invite': return this.invite(client, seat);
      case 'configure': return this.configure(client, seat, request);
      case 'ready': return this.ready(client, seat, request);
      case 'loaded': return this.loaded(seat, request);
      case 'chat': return this.chat(client, seat, request);
    }
  }

  private hello(client: Client, request: LobbyRequest | null): void {
    const refuse = (code: LobbyErrorCode, close: number) => { this.fail(client, code); this.hangUp(client, close, code); };
    if (request?.type !== 'hello') return refuse('bad-request', CLOSE.policy);
    if (request.v !== LOBBY_VERSION) return refuse('version', CLOSE.version);
    if (!this.limits.online) return refuse('online-off', CLOSE.unavailable);
    if (!TOKEN.test(request.token)) return refuse('bad-request', CLOSE.policy);
    if (this.checking >= this.limits.maxPendingAuth) return refuse('server-full', CLOSE.unavailable);
    client.phase = 'checking';
    this.checking++;
    this.options.authenticate(request.token).catch((): AuthResult => ({ error: 'auth-unavailable' })).then(result => {
      this.checking--;
      this.authDownAt = 'error' in result && result.error === 'auth-unavailable' ? this.options.now() : 0;
      if (client.phase !== 'checking') return;
      if ('error' in result) return refuse(result.error, result.error === 'auth' ? CLOSE.auth : CLOSE.unavailable);
      // Something new was asked for on another device: the room or match in use there comes first.
      if (request.fresh && this.online.has(result.user.id) && this.seats.has(result.user.id)) return refuse('busy', CLOSE.busy);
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
      // What the older page had loaded or agreed to says nothing about this one.
      player.load = undefined;
      if (seat.room.state === 'waiting') player.ready = false;
    }
    if (older) { this.fail(older, 'replaced'); this.hangUp(older, CLOSE.replaced, 'replaced'); }
    const { off } = this;
    this.send(client, { type: 'welcome', user, seated: Boolean(seat), ...(off.length && { off }) });
    const missed = this.missed.get(user.id);
    this.missed.delete(user.id);
    if (missed && this.options.now() < missed.until) this.send(client, { type: 'result', result: missed.result });
    if (!seat) return;
    this.broadcast(seat.room);
    this.arm(seat.room);
  }

  private leave(client: Client, seat: ReturnType<Lobby['seatOf']>): void {
    this.unqueue(client);
    if (!seat) return this.send(client, { type: 'closed', reason: 'left' });
    const { room, player } = seat;
    if ((room.state === 'waiting' || room.state === 'loading') && !room.quick) return this.unseat(room, player);
    // While it is still being built there is no match to lose.
    this.closeRoom(room, room.match && !room.match.winner ? 'forfeit' : 'left', player.side, 'left');
  }

  private join(client: Client, seat: ReturnType<Lobby['seatOf']>, code: string, character: CharacterId): void {
    const invite = this.invites.get(code), room = invite?.room ?? this.rooms.get(code), user = client.user!;
    if (seat) return seat.room === room ? this.send(client, this.roomMessage(room)) : this.fail(client, 'bad-request');
    if (!this.mayGuess(user.id)) return this.fail(client, 'rate-limited');
    const refuse = (why: LobbyErrorCode) => { this.attempts.get(user.id)!.left--; this.fail(client, why); };
    if (INVITE_CODE.test(code) && !(invite && this.options.now() < invite.until)) return refuse('invite-expired');
    if (!room) return refuse('no-room');
    if (room.state !== 'waiting' || room.players.length > 1) return refuse('room-full');
    this.unqueue(client);
    this.sit(room, client, character);
    this.changed(room);
  }

  private rematch(client: Client, seat: ReturnType<Lobby['seatOf']>): void {
    if (seat?.room.state !== 'over') return this.fail(client, 'bad-request');
    const { room, player } = seat;
    player.rematch = true;
    if (!room.players.every(p => p.rematch)) return this.broadcast(room);
    room.players.reverse();
    room.players.forEach((p, n) => { p.side = n ? 'far' : 'near'; });
    this.load(room);
  }

  // --- waiting room ---

  private invite(client: Client, seat: ReturnType<Lobby['seatOf']>): void {
    if (seat?.room.state !== 'waiting' || seat.room.host !== client.user!.id || seat.room.players.length > 1) return this.fail(client, 'bad-request');
    const now = this.options.now(), { room } = seat, { inviteMs, invitesPerRoom } = this.limits;
    for (const [code, invite] of this.invites) if (now >= invite.until) this.invites.delete(code);
    const own = [...this.invites].filter(([, invite]) => invite.room === room);
    if (own.length >= invitesPerRoom) this.invites.delete(own[0][0]);
    const code = randomCode(12);
    this.invites.set(code, { room, until: now + inviteMs });
    this.send(client, { type: 'invite', code, ms: inviteMs });
  }

  private configure(client: Client, seat: ReturnType<Lobby['seatOf']>, { points, court }: Pick<Room, 'points' | 'court'>): void {
    if (seat?.room.state !== 'waiting' || seat.room.host !== client.user!.id) return this.fail(client, 'bad-request');
    const { room } = seat;
    if (room.points === points && room.court === court) return this.send(client, this.roomMessage(room));
    Object.assign(room, { points, court });
    this.changed(room);
  }

  private ready(client: Client, seat: ReturnType<Lobby['seatOf']>, { ready, rev }: { ready: boolean; rev: number }): void {
    if (!seat || (seat.room.state !== 'waiting' && seat.room.state !== 'loading')) return this.fail(client, 'bad-request');
    const { room, player } = seat;
    if (room.state === 'loading') return ready ? this.send(client, this.roomMessage(room)) : this.stopLoading(room, player.side);
    // The rules or the opponent changed while this was on its way: show them instead.
    if (ready && (rev !== room.rev || room.players.length < 2)) return this.send(client, this.roomMessage(room));
    player.ready = ready;
    room.deadline = this.options.now() + this.limits.waitingRoomMs;
    if (room.players.length > 1 && room.players.every(p => p.ready)) this.load(room); else this.broadcast(room);
  }

  /** Both agreed: the match begins as soon as both clients have court and characters. */
  private load(room: Room): void {
    Object.assign(room, { state: 'loading', rev: room.rev + 1, round: '', result: undefined, deadline: this.options.now() + this.limits.loadMs });
    for (const p of room.players) { p.ready = true; p.rematch = false; p.load = undefined; }
    this.broadcast(room);
  }

  private loaded(seat: ReturnType<Lobby['seatOf']>, { ok, rev }: { ok: boolean; rev: number }): void {
    // An answer to an earlier loading says nothing about this one.
    if (seat?.room.state !== 'loading' || rev !== seat.room.rev) return;
    const { room, player } = seat;
    player.load = ok ? 'done' : 'failed';
    if (room.players.every(p => p.load === 'done')) this.begin(room); else this.broadcast(room);
  }

  /** Back to the waiting room; strangers have none and part. */
  private stopLoading(room: Room, side?: Side): void {
    if (room.quick) return this.closeRoom(room, side ? 'left' : 'expired', side);
    this.changed(room);
  }

  /** Rules or players are different, so everybody has to agree again. */
  private changed(room: Room): void {
    const now = this.options.now(), pair = room.players.length > 1;
    Object.assign(room, { state: 'waiting', rev: room.rev + 1, round: '', result: undefined, deadline: now + this.limits.waitingRoomMs });
    for (const p of room.players) {
      p.ready = p.rematch = false; p.load = undefined;
      // Alone, an absent player blocks nobody and may take until the room closes.
      if (!p.client) { p.awaySince ||= now; p.deadline = pair ? now + this.limits.waitingGraceMs : 0; }
    }
    this.broadcast(room);
  }

  /** Free one seat of a room without a match; the other player keeps the room and its code. */
  private unseat(room: Room, player: Player): void {
    if (room.players.length < 2) return this.closeRoom(room, 'left', player.side);
    this.seats.delete(player.user.id);
    room.players = room.players.filter(p => p !== player);
    if (player.client) this.send(player.client, { type: 'closed', reason: 'left', side: player.side });
    room.host = room.players[0].user.id; room.players[0].side = 'near';
    this.changed(room);
  }

  // --- offers ---

  private get full(): boolean { return this.rooms.size + this.offers.size >= this.limits.roomCap; }

  private pair(): void {
    while (this.queue.length >= 2 && !this.full && !this.stopped) {
      const now = this.options.now(), pair = pickPair(this.queue, now, this.limits);
      if (!pair) return;
      this.queue = this.queue.filter(w => !pair.includes(w));
      const offer: Offer = { id: crypto.randomUUID(), pair, accepted: new Set(), until: now + this.limits.offerMs };
      this.offers.add(offer);
      this.sendOffer(offer);
    }
  }

  private sendOffer({ id, pair, accepted, until }: Offer): void {
    for (const { client } of pair) {
      this.send(client, { type: 'offer', offer: { id, points: 11, court: pair[0].court, ms: Math.max(0, until - this.options.now()),
        accepted: accepted.has(client), opponentAccepted: pair.some(w => w.client !== client && accepted.has(w.client)) } });
    }
  }

  private accept(client: Client, id: string): void {
    const offer = [...this.offers].find(o => o.id === id && o.pair.some(w => w.client === client));
    // It ran out or was declined just before; both have been told.
    if (!offer) return;
    offer.accepted.add(client);
    if (offer.accepted.size < 2) return this.sendOffer(offer);
    this.offers.delete(offer);
    const room = this.openRoom(11, offer.pair[0].court, true);
    for (const w of offer.pair) this.sit(room, w.client, w.character);
    this.load(room);
  }

  /** Let both players go. Nobody is put back into the queue: whoever still wants to play asks again. */
  private closeOffer(offer: Offer, reason: 'declined' | 'expired', blamed: (client: Client) => boolean): void {
    if (!this.offers.delete(offer)) return;
    for (const { client } of offer.pair) this.send(client, { type: 'offer-closed', reason, mine: blamed(client) });
    this.pair();
  }

  /** Pass on to whoever sits in this room now. Nothing of it is stored or logged. */
  private chat(client: Client, seat: ReturnType<Lobby['seatOf']>, request: Extract<LobbyRequest, { type: 'chat' }>): void {
    const said = 'phrase' in request ? { phrase: request.phrase } : { text: cleanText(request.text, this.limits.textMax) };
    if (!seat || ('text' in said && !said.text)) return this.fail(client, 'bad-request');
    const name = 'text' in said ? 'text' : 'chat';
    if (!this.limits[name]) return this.fail(client, `${name}-off`);
    const waitMs = this.chats.take(client.user!.id, this.options.now());
    if (waitMs) return this.send(client, { type: 'chat-refused', waitMs });
    for (const p of seat.room.players) if (p.client) this.send(p.client, { type: 'chat', from: client.user!.id, ...said });
  }

  private input(seat: ReturnType<Lobby['seatOf']>, packet: { match?: unknown }): void {
    if (!seat?.room.match) return;
    if (packet.match === seat.player.match) seat.player.heardAt = this.options.now();
    // Before the clock runs a packet only says "ready": its timing would mislead both ends. The match refuses, and counts, what is not from this seat's client.
    if (seat.room.running) seat.room.match.receive(seat.player.side, packet);
  }

  // --- rooms ---

  private openRoom(points: 11 | 21, court: CourtVisualId, quick: boolean): Room {
    let code: string;
    do code = randomCode(6); while (this.rooms.has(code));
    const room: Room = { code, quick, points, court, state: 'waiting', players: [], host: 0, rev: 1, deadline: this.options.now() + this.limits.waitingRoomMs,
      round: '', match: null, startedAt: 0, recorded: false, running: false, readyBy: 0, next: 0, endedAt: 0 };
    this.rooms.set(code, room);
    return room;
  }

  private sit(room: Room, client: Client, character: CharacterId): void {
    const player: Player = { user: client.user!, character, side: room.players.length ? 'far' : 'near', client, rematch: false, ready: false,
      awaySince: 0, deadline: 0, graceLeft: 0, match: '', heardAt: 0 };
    if (!room.players.length) room.host = player.user.id;
    room.players.push(player);
    this.seats.set(player.user.id, { room, player });
  }

  /** Build a match for the two seated players; play starts when both clients are ready. */
  private begin(room: Room): void {
    const now = this.options.now(), round = room.round = crypto.randomUUID(), [near, far] = room.players;
    Object.assign(room, { state: 'playing', match: null, recorded: false, running: false, result: undefined, endedAt: 0 });
    for (const p of room.players) {
      p.rematch = p.ready = false; p.load = undefined; p.graceLeft = this.limits.graceBudgetMs;
      p.awaySince = p.client ? 0 : now; p.deadline = p.client ? 0 : now + this.limits.graceMs;
    }
    this.broadcast(room);
    this.options.log?.('match', { match: round, points: room.points, rooms: this.rooms.size });
    this.options.createMatch({ id: round, seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1, points: room.points,
      characters: { near: near.character, far: far.character } }).then(match => {
      if (this.rooms.get(room.code) !== room || room.round !== round) return;
      room.match = match; room.startedAt = this.date();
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
    } else if (room.state === 'loading') {
      player.awaySince = now; player.load = undefined;
      player.deadline = now + this.limits.graceMs;
    } else if (room.state === 'waiting') {
      player.ready = false; player.awaySince = now;
      player.deadline = room.players.length > 1 ? now + this.limits.waitingGraceMs : 0;
    }
    this.broadcast(room);
  }

  /** One room's share of a tick. */
  private advance(room: Room, now: number): void {
    const late = room.players.filter(p => !p.client && p.deadline && now >= p.deadline).sort((a, b) => a.deadline - b.deadline)[0];
    if (room.state !== 'playing') {
      if (late) return room.quick ? this.closeRoom(room, 'left', late.side) : this.unseat(room, late);
      if (now < room.deadline) return;
      return room.state === 'loading' ? this.stopLoading(room) : this.closeRoom(room, 'expired');
    }
    // Without Jbam nobody can sign in again, so staying away is no choice then.
    if (late) return this.authDownAt >= late.awaySince ? this.closeRoom(room, 'error') : this.closeRoom(room, 'forfeit', late.side, 'timeout');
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
      this.conclude(room, 'score');
      room.endedAt ||= now;
      if (match.settled || now - room.endedAt >= this.limits.settleMs) return this.finish(room);
    }
  }

  private finish(room: Room): void {
    const { winner, score } = room.match!;
    Object.assign(room, { state: 'over', result: { ...room.result, winner, score: { ...score } }, match: null, running: false,
      deadline: this.options.now() + this.limits.finishedRoomMs });
    this.options.log?.('over', { match: room.round, winner, score });
    this.broadcast(room);
  }

  /**
   * Write the one record of a match. Later calls for the same match do nothing, so the first reason stands:
   * whoever leaves after the last point has still won or lost by score.
   */
  private conclude(room: Room, end: MatchEnd, gone?: Side): void {
    const { match } = room;
    if (!match || room.recorded) return;
    room.recorded = true;
    // Repeated commands are part of the protocol; anything else is worth a line, one for the whole match.
    const { duplicate: _, ...reasons } = match.rejected ?? {};
    if (Object.keys(reasons).length) this.options.log?.('rejected', { match: room.round, reasons });
    const winner = end === 'score' ? match.winner : gone ? other(gone) : null, { score } = match, result = this.describe(room, end, winner, gone);
    if (winner) room.result = { winner, score, record: result };
    try { this.options.record?.(result, room.players.map(p => p.user)); } catch (error) { this.options.log?.('record-failed', { match: room.round, error: String(error) }); }
    for (const p of room.players) if (p.client) this.send(p.client, { type: 'result', result }); else this.keep(p.user.id, result);
  }

  /** The record of a room's match if it ends now. */
  private describe(room: Room, end: MatchEnd, winner: Side | null, gone: Side | undefined): MatchResult {
    const { score, stats } = room.match!, id = (side: Side | null | undefined) => room.players.find(p => p.side === side)?.user.id ?? null;
    return { v: 1, match: room.round, kind: room.quick ? 'quick' : 'private', points: room.points, court: room.court,
      end, winner: id(winner), gone: id(gone),
      players: room.players.map(p => ({ id: p.user.id, side: p.side, character: p.character, score: score[p.side], smashKmh: stats?.smashKmh[p.side] ?? 0 })) as MatchResult['players'],
      longestRally: stats?.longestRally ?? 0, seconds: stats?.seconds ?? 0,
      startedAt: new Date(room.startedAt).toISOString(), endedAt: new Date(this.date()).toISOString() };
  }

  /** Remember a result for a player who is away. */
  private keep(id: number, result: MatchResult): void {
    const now = this.options.now(), { missedResultMs, missedResultCap } = this.limits;
    for (const [user, { until }] of this.missed) if (now >= until || this.missed.size >= missedResultCap) this.missed.delete(user); else break;
    this.missed.delete(id);
    this.missed.set(id, { result, until: now + missedResultMs });
  }

  /** `end`: why a running match stops here; without a player to name it is the server's fault. */
  private closeRoom(room: Room, reason: Extract<LobbyMessage, { type: 'closed' }>['reason'], side?: Side, end: MatchEnd = 'service'): void {
    if (this.rooms.get(room.code) !== room) return;
    this.conclude(room, end, end === 'service' ? undefined : side);
    this.rooms.delete(room.code);
    for (const [code, invite] of this.invites) if (invite.room === room) this.invites.delete(code);
    room.running = false; room.match = null;
    for (const p of room.players) this.seats.delete(p.user.id);
    for (const p of room.players) if (p.client) this.send(p.client, { type: 'closed', reason, ...(side && { side }) });
    this.options.log?.('closed', { match: room.round, reason, side, rooms: this.rooms.size });
    this.pair();
  }

  // --- plumbing ---

  private date(): number { return (this.options.date ?? Date.now)(); }

  /** The process stood still: give everybody the lost time back instead of counting it as absence. */
  private forgive(lost: number): void {
    for (const offer of this.offers) offer.until += lost;
    // Nobody else could join meanwhile. Who asked after the stall has lost nothing, hence the limit.
    for (const w of this.queue) w.since = Math.min(this.tickedAt, w.since + lost);
    for (const invite of this.invites.values()) invite.until += lost;
    for (const room of this.rooms.values()) {
      room.deadline += lost; room.readyBy += lost;
      for (const p of room.players) {
        if (p.awaySince) p.awaySince += lost;
        if (p.deadline) p.deadline += lost;
        if (p.heardAt) p.heardAt += lost;
      }
    }
  }

  private seatOf(client: Client) {
    const seat = client.user ? this.seats.get(client.user.id) : undefined;
    return seat?.player.client === client ? seat : undefined;
  }

  /** Take a player out of the queue; an open offer counts as declined. */
  private unqueue(client: Client): void {
    this.queue = this.queue.filter(w => w.client !== client);
    for (const offer of this.offers) if (offer.pair.some(w => w.client === client)) this.closeOffer(offer, 'declined', c => c === client);
  }

  private roomMessage(room: Room): LobbyMessage {
    const now = this.options.now(), { code, points, court, state, result, quick, round, rev } = room;
    // Until it is over the result is told by the snapshots, in step with the picture.
    return { type: 'room', room: { code, points, court, state, ...(quick && { quick }), ...(round && { match: round }), ...(state === 'over' && result && { result }),
      ...((state === 'waiting' || state === 'loading') && { rev }), players: room.players.map(p => ({
        id: p.user.id, name: p.user.name, avatar: p.user.avatar, character: p.character, side: p.side,
        connected: p.client !== null, rematch: p.rematch, ...(!quick && p.user.id === room.host && { host: true as const }),
        ...(p.ready && { ready: true as const }), ...(p.load && { load: p.load }), ...(p.deadline && { graceMs: Math.max(0, p.deadline - now) }),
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

import type { CourtVisualId } from '../src/court/CourtRegistry';
import type { BotStrength } from '../src/ai/Difficulty';
import type { TeamCall } from '../src/ai/DoublesTactics';
import type { Difficulty } from '../src/game/GameConfig';
import { other, type CharacterId, type SeatId, type Side } from '../src/game/types';
import { INVITE_CODE, LOBBY_VERSION, ROOM_CODE, ROOM_SEATS, seatSide, TEAM_PHRASES, type ChatChannel, type ChatSay, type LobbyErrorCode, type LobbyMessage,
  type LobbyRequest, type RankedRules, type RoomFormat, type RoomPlayer, type RoomState, type SearchState, type SearchStopped, type Switch } from '../src/net/LobbyProtocol';
import type { MatchEnd, MatchResult } from '../src/net/MatchResult';
import type { PlayerKey } from '../src/net/Protocol';
import { netConfig } from '../src/net/NetConfig';
import { motionStyles } from '../src/player/MotionStyle';
import { rankingConfig } from '../src/ranking/Ranking';
import { botLevels } from './botLevels';
import type { BotAccount, Bots } from './Bots';
import type { ReservedRoom } from './game/EventRooms';
import { lobbyConfig, type LobbyConfig } from './LobbyConfig';
import { canPlay, casualRules, fits, pickMatches, rankedRules, slowest, type Entry, type RankedSearch, type Searcher } from './Matchmaking';
import type { DoublesPlayer, MatchRoom } from './MatchRoom';
import { parseChat, RoomChat } from './RoomChat';
import { SeatRequests } from './SeatRequests';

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
export type LobbyMatch = Pick<MatchRoom, 'winner' | 'decided' | 'score' | 'settled' | 'step' | 'receive' | 'rejoin'> & Partial<Pick<MatchRoom, 'stats' | 'rejected' | 'replay' | 'call'>>;
export interface MatchSetup {
  id: string; seed: number; points: 11 | 21; court: CourtVisualId;
  /** Singles. */
  characters?: Record<Side, CharacterId>; names?: Record<Side, string>;
  /** Singles: sides the server plays. */
  bots?: Partial<Record<Side, BotStrength>>;
  /** Doubles: all four seats. */
  doubles?: readonly DoublesPlayer[];
  /** Help all people get, named after the difficulty that has it; 'normal' when absent. */
  aimAssist?: Difficulty;
}
export interface LobbyOptions {
  /** Milliseconds from any fixed point; must not go backwards. */
  now(): number;
  /** Who a token belongs to, according to Jbam. */
  authenticate(token: string): Promise<AuthResult>;
  createMatch(setup: MatchSetup): Promise<LobbyMatch>;
  limits?: Partial<LobbyConfig>;
  /** Wall clock for result records, in milliseconds since 1970. */
  date?(): number;
  /** Takes the one record of every match that ended, and its recording if there is one. It must not throw; storing it is up to the caller. */
  record?(result: MatchResult, players: readonly User[], replay?: string): void;
  /** Estimated strength of an account, for pairing strangers only; null when unknown. */
  skill?(userId: number): number | null;
  /** Whether ranked play can be had now. Asked at every request for it and while anybody waits; without this it is closed. */
  rankedOpen?(): boolean;
  /** Rating of an account, for pairing in ranked play only. It must never be sent to anybody, for it counts before it is public. */
  rating?(userId: number, format: RoomFormat): number;
  /** How ranked play searches; `rankingConfig.search` when absent. */
  rankedSearch?: RankedSearch;
  /** Accounts the server plays when a search finds too few people; without them everybody waits for people. */
  bots?: Pick<Bots, 'fill'> | null;
  /** From 0 up to 1, for how long bots take and what they want. */
  random?(): number;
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
/** Whoever plays under an account, as everybody in the room sees them. */
interface Seated {
  readonly user: User; readonly character: CharacterId;
  seat: SeatId; side: Side; rematch: boolean;
  ready: boolean; load?: RoomPlayer['load'];
}
interface Player extends Seated {
  client: Client | null;
  /** Only while their party searches. */
  skill: number | null;
  /** Since when the room waits for this player, away or just back; 0 when it does not. */
  awaySince: number; deadline: number; graceLeft: number;
  /** Match id of this player's current NetClient, and when it last spoke (0 = not yet). */
  match: string; heardAt: number;
}
interface Bot { readonly character: CharacterId; readonly difficulty: Difficulty }
/** A bot account that a queue put on an empty seat. Players must not be able to tell: whatever they are sent treats it like a person. */
interface StandIn extends Seated { readonly strength: BotStrength; /** When it does the next thing the room waits for; 0 when there is none. */ due: number }
interface Room {
  readonly code: string; readonly quick: boolean; readonly format: RoomFormat; points: 11 | 21; court: CourtVisualId;
  readonly ranked: RankedRules | null;
  /** A room for named accounts only, see `reserve`. It has no host: nobody may change anything about it. */
  readonly reserved: ReservedRoom | null;
  state: RoomState['state'];
  /** People, longest here first. Everything a room waits for concerns only them. */
  players: Player[];
  /** Doubles: seats the host gave to the server. */
  readonly bots: Map<SeatId, Bot>; readonly requests: SeatRequests;
  /** Only in rooms that came of a queue. */
  readonly standIns: StandIn[];
  /** Whether they want another match; settled anew after each one. */
  again: boolean;
  /** Accounts the host sent out: only a new invite brings them back. */
  readonly removed: Set<number>;
  result?: RoomState['result'];
  stopped?: SearchStopped;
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
/** One person of a queue; the members of a party are the players of its room. */
interface Member extends Searcher { readonly user: User; readonly character: CharacterId; readonly client: Client | null }
interface Waiting extends Entry {
  readonly format: RoomFormat; readonly ranked: boolean; readonly court: CourtVisualId;
  readonly members: readonly Member[];
  /** From when on bots may take the places nobody else wants; Infinity when there are none. */
  botAt: number;
  /** A party searches from its room, which stays until the match begins. */
  readonly room?: Room;
  /** What the members were told last about a connection that is too slow. */
  slow?: SearchState['slow'];
}
/** People out of the queue who have not all agreed yet. No match exists for them. The first of `groups` waited longest; they fill the seats in this order, and `bots` those left. */
interface Offer {
  readonly id: string; readonly groups: readonly Waiting[]; readonly format: RoomFormat; readonly ranked: RankedRules | null; readonly points: 11 | 21; readonly court: CourtVisualId;
  /** Bots by seat, and when each one accepts. */
  readonly bots: ReadonlyMap<SeatId, { readonly account: BotAccount; at: number }>;
  /** Account ids. */
  readonly accepted: Set<number>; until: number;
}

const COURTS: Record<CourtVisualId, true> = { 'jerry-outdoor': true, 'training-center': true, 'professional-arena': true,
  'school-court': true, 'sunset-park': true, 'rooftop-court': true, 'night-stadium': true, 'championship-arena': true };
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOKEN = /^[\w.~+/=-]{1,4096}$/;
/** 32 letters divide 256 evenly, so every code is equally likely. */
const randomCode = (length: number): string => Array.from(crypto.getRandomValues(new Uint8Array(length)), n => ALPHABET[n % 32]).join('');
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
  'ranked-off': 'Xếp hạng đang đóng.',
  'room-searching': 'Phòng này đang tìm trận nên chưa vào được.',
};

const isCourt = (v: unknown): v is CourtVisualId => typeof v === 'string' && Object.hasOwn(COURTS, v);
const isSeat = (v: unknown): v is SeatId => ROOM_SEATS.doubles.includes(v as SeatId);
const DIFFICULTIES: readonly unknown[] = ['easy', 'normal', 'hard'] satisfies Difficulty[];
const CHARACTERS = Object.keys(motionStyles) as CharacterId[];
const BOT_NAME = 'Máy';
/** What the simulation calls a player. */
const keyOf = (room: Room, p: Seated): PlayerKey => room.format === 'doubles' ? p.seat : p.side;
/** Everybody with an account, people or not, in seat order. */
const everyone = (room: Room): Seated[] => [...room.players, ...room.standIns].sort((a, b) => a.seat.localeCompare(b.seat));
/** People and the host's bots together. */
const filled = (room: Room): number => room.players.length + room.bots.size;
const isPerson = (p: Seated): p is Player => 'client' in p;
/** Friends in a doubles room stay together when a match ends or one of them goes. */
const stays = (room: Room): boolean => room.format === 'doubles' && !room.quick && !room.reserved;
/** Two friends on one side of a doubles room and nobody else: they can look for opponents. */
const isParty = ({ format, players, bots, reserved }: Room): boolean => !reserved && format === 'doubles' && players.length === 2 && !bots.size && players[0].side === players[1].side;
const isFormat = (v: unknown): v is RoomFormat | undefined => v === undefined || v === 'singles' || v === 'doubles';
const membersOf = (offer: Offer): Member[] => offer.groups.flatMap(g => g.members);
/** Casual singles is played as it always was: whoever is let down there asks again. */
const goesOn = ({ format, ranked }: Pick<Offer, 'format'> & { ranked: unknown }): boolean => Boolean(ranked) || format === 'doubles';
const isCharacter = (v: unknown): v is CharacterId => typeof v === 'string' && Object.hasOwn(motionStyles, v);

/** Read an untrusted message; null unless every field is what the protocol says. */
export function parseRequest(text: string): LobbyRequest | null {
  let m: Record<string, unknown> | null;
  try { m = JSON.parse(text); } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  const { type, character, court, points, code, rev } = m, rules = (points === 11 || points === 21) && isCourt(court);
  switch (type) {
    case 'hello': return typeof m.v === 'number' && typeof m.token === 'string' ? { type, v: m.v, token: m.token, fresh: m.fresh === true } : null;
    case 'create': return rules && isCharacter(character) && isFormat(m.format)
      ? { type, format: m.format, points, court, character } : null;
    case 'join': return typeof code === 'string' && (ROOM_CODE.test(code) || INVITE_CODE.test(code)) && isCharacter(character) ? { type, code, character } : null;
    case 'quick': return isCourt(court) && isCharacter(character) && isFormat(m.format) && (m.ranked === undefined || typeof m.ranked === 'boolean')
      ? { type, court, character, format: m.format, ranked: m.ranked } : null;
    case 'search': return typeof m.ranked === 'boolean' ? { type, ranked: m.ranked } : null;
    case 'accept': return typeof m.offer === 'string' && m.offer.length <= 64 ? { type, offer: m.offer } : null;
    case 'configure': return rules ? { type, points, court } : null;
    case 'ready': return typeof m.ready === 'boolean' && Number.isSafeInteger(rev) ? { type, ready: m.ready, rev: rev as number } : null;
    case 'loaded': return typeof m.ok === 'boolean' && Number.isSafeInteger(rev) ? { type, ok: m.ok, rev: rev as number } : null;
    case 'seat': return isSeat(m.seat) ? { type, seat: m.seat } : null;
    case 'seat-answer': return Number.isSafeInteger(m.from) && typeof m.ok === 'boolean' ? { type, from: m.from as number, ok: m.ok } : null;
    case 'bot': return isSeat(m.seat) && (m.difficulty === null || DIFFICULTIES.includes(m.difficulty)) ? { type, seat: m.seat, difficulty: m.difficulty as Difficulty | null } : null;
    case 'kick': return Number.isSafeInteger(m.id) ? { type, id: m.id as number } : null;
    case 'chat': { const said = parseChat(m); return said && { type, ...said }; }
    case 'rematch': case 'leave': case 'invite': return { type };
    // The simulation validates the packet's contents itself.
    case 'input': return m.packet && typeof m.packet === 'object' ? { type, packet: m.packet as never } : null;
    default: return null;
  }
}

/**
 * Rooms, invites, queues, parties, offers, seats, bots, reconnects, rematches, results and chat. Has no sockets or timers: the transport hands in
 * messages and calls tick(); the clock, Jbam and the simulation are injected.
 */
export class Lobby {
  private readonly limits: LobbyConfig;
  private readonly clients = new Set<Client>();
  /** The one live connection of each account. */
  private readonly online = new Map<number, Client>();
  private readonly rooms = new Map<string, Room>();
  /** Reserved rooms by their key. */
  private readonly reserved = new Map<string, Room>();
  private readonly seats = new Map<number, { room: Room; player: Player }>();
  /** All queues together, the longest wait first. */
  private queue: Waiting[] = [];
  private pairedAt = -Infinity;
  private readonly offers = new Set<Offer>();
  /** Valid invites, oldest first. Only this map knows their room and age. */
  private readonly invites = new Map<string, { room: Room; until: number }>();
  private readonly chats: RoomChat;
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
    this.chats = new RoomChat(this.limits);
    this.tickedAt = options.now();
  }

  /** Counts for the health page. */
  get stats() { return { sockets: this.clients.size, players: this.online.size, rooms: this.rooms.size, queue: this.queue.reduce((sum, w) => sum + w.members.length, 0), offers: this.offers.size }; }

  /** Matches without a record yet, as the records they get if the server fails now. */
  get running(): { result: MatchResult; players: User[] }[] {
    return [...this.rooms.values()].filter(room => room.match && !room.recorded).map(room => {
      const won = room.match!.decided;
      return { result: this.describe(room, won ? 'score' : 'service', won), players: everyone(room).map(p => p.user) };
    });
  }

  /** What cannot be had now. Ranked play is named only by a server that knows about it. */
  get off(): Switch[] {
    const off: Switch[] = (['online', 'matchmaking', 'chat', 'text'] as const).filter(name => !this.limits[name]);
    return this.options.rankedOpen && !this.rankedOpen ? [...off, 'ranked'] : off;
  }
  private get rankedOpen(): boolean {
    try { return this.limits.matchmaking && this.options.rankedOpen?.() === true; }
    catch (error) { this.options.log?.('ranked-failed', { error: String(error) }); return false; }
  }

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
    for (const offer of this.offers) if (now >= offer.until) this.closeOffer(offer, 'expired', membersOf(offer).map(m => m.user.id).filter(id => !offer.accepted.has(id)));
    for (const offer of this.offers) for (const bot of offer.bots.values()) if (this.offers.has(offer) && now >= bot.at && !offer.accepted.has(bot.account.id)) this.agree(offer, bot.account.id);
    if (now - this.pairedAt >= this.limits.matchEveryMs) this.pair();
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
    // Parties hear it from their room.
    for (const group of [...this.queue, ...[...this.offers].flatMap(o => o.groups)]) if (!group.room) this.tell(group, { type: 'closed', reason: 'shutdown' });
    this.queue = []; this.offers.clear();
    for (const room of this.rooms.values()) this.closeRoom(room, 'shutdown');
    for (const client of this.clients) this.hangUp(client, CLOSE.shutdown, 'shutdown');
  }

  // --- reserved rooms ---

  /**
   * A waiting room for the named accounts only, each in the named seat; the same key gives the same code while the room exists.
   * Throws when there is no room free or online play is off. Like any waiting room it closes `waitingRoomMs` after its last change, so that
   * matches nobody comes to cannot fill the server; asking again counts as a change, and after it closed the caller's next request makes a new one.
   */
  reserve(spec: ReservedRoom): string {
    let room = this.reserved.get(spec.key);
    if (!room) {
      if (this.stopped || !this.limits.online || this.full) throw new Error(this.stopped || !this.limits.online ? 'online play is off' : 'server full');
      room = this.openRoom(spec.points, 'jerry-outdoor', false, spec.format, null, spec);
      this.reserved.set(spec.key, room);
    } else if (room.state === 'waiting') room.deadline = this.options.now() + this.limits.waitingRoomMs;
    return room.code;
  }

  /** Close the reserved room of this key, unless a match is running in it. */
  release(key: string): void {
    const room = this.reserved.get(key);
    if (room && room.state !== 'playing') this.closeRoom(room, 'expired');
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
        const room = this.openRoom(request.points, request.court, false, request.format);
        this.sit(room, client, request.character);
        return this.broadcast(room);
      }
      case 'quick': {
        if (seat) return this.fail(client, 'bad-request');
        const { court, character, format = 'singles', ranked = false } = request;
        this.unqueue(client);
        if (!this.mayQueue(client, format, ranked, 1)) return;
        return this.enqueue({ format, ranked, court, members: [{ user, client, character, skill: this.skillOf(user.id, format, ranked) }], since: this.options.now(), botAt: this.botAt() });
      }
      case 'search': return this.search(client, seat, request.ranked);
      case 'accept': return this.accept(client, request.offer);
      case 'invite': return this.invite(client, seat);
      case 'configure': return this.configure(client, seat, request);
      case 'ready': return this.ready(client, seat, request);
      case 'loaded': return this.loaded(seat, request);
      case 'seat': return this.moveTo(client, seat, request.seat);
      case 'seat-answer': return this.answerSeat(client, seat, request);
      case 'bot': return this.setBot(client, seat, request);
      case 'kick': return this.kick(client, seat, request.id);
      case 'chat': return this.chat(client, seat, request.channel, request);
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
      const { room, player } = seat, now = this.options.now();
      player.client = client;
      this.charge(player, now);
      player.deadline = 0;
      if (room.state === 'playing') {
        player.graceLeft -= this.limits.returnCostMs;
        // Play stands still until all have started afresh, and that is on this player too, unless somebody else is missing anyway.
        if (room.players.every(p => p.client)) player.awaySince = now;
      }
      // What the older page had loaded or agreed to says nothing about this one.
      player.load = undefined;
      if (room.state === 'waiting') player.ready = false;
      this.offerOf(room)?.accepted.delete(user.id);
    }
    if (older) { this.fail(older, 'replaced'); this.hangUp(older, CLOSE.replaced, 'replaced'); }
    const { off } = this;
    this.send(client, { type: 'welcome', user, seated: Boolean(seat), ...(off.length && { off }) });
    const missed = this.missed.get(user.id);
    this.missed.delete(user.id);
    if (missed && this.options.now() < missed.until) this.send(client, { type: 'result', result: missed.result });
    if (!seat) return;
    if (seat.room.state === 'playing' && seat.player.graceLeft <= 0) return this.giveUp(seat.room, seat.player, 'timeout');
    this.broadcast(seat.room);
    const offer = this.offerOf(seat.room);
    if (offer) this.sendOffer(offer);
    this.arm(seat.room);
  }

  /** Take the time the room has waited for a player from their budget. */
  private charge(player: Player, now: number): void {
    if (player.awaySince) player.graceLeft -= now - player.awaySince;
    player.awaySince = 0;
  }

  private leave(client: Client, seat: ReturnType<Lobby['seatOf']>): void {
    this.unqueue(client);
    if (!seat) return this.send(client, { type: 'closed', reason: 'left' });
    const { room, player } = seat;
    if (room.state === 'searching') return this.leaveSearch(room, player, 'left');
    if ((room.state === 'waiting' || room.state === 'loading') && !room.quick) return this.unseat(room, player);
    this.giveUp(room, player, 'left');
  }

  /** A player is gone from a match that has begun: their side loses it unless the last point was played. */
  private giveUp(room: Room, player: Player, end: 'left' | 'timeout'): void {
    // Only its announcement was still to come: they leave a finished match.
    if (room.match?.decided) this.finish(room);
    // While it is still being built there is no match to lose.
    const reason = room.match ? 'forfeit' : 'left';
    if (!stays(room) || room.players.length < 2) return this.closeRoom(room, reason, player, end);
    this.conclude(room, end, player);
    room.running = false; room.match = null;
    this.unseat(room, player, reason);
  }

  private join(client: Client, seat: ReturnType<Lobby['seatOf']>, code: string, character: CharacterId): void {
    const invite = this.invites.get(code), room = invite?.room ?? this.rooms.get(code), user = client.user!;
    if (seat) return seat.room === room ? this.send(client, this.roomMessage(room)) : this.fail(client, 'bad-request');
    if (!this.mayGuess(user.id)) return this.fail(client, 'rate-limited');
    const refuse = (why: LobbyErrorCode) => { this.attempts.get(user.id)!.left--; this.fail(client, why); };
    if (INVITE_CODE.test(code) && !(invite && this.options.now() < invite.until)) return refuse('invite-expired');
    // Whoever is not named learns nothing, not even that there is such a room.
    if (!room || !invite && room.removed.has(user.id) || room.reserved && !Object.values(room.reserved.seats).includes(user.id)) return refuse('no-room');
    if (room.state === 'searching') return refuse('room-searching');
    if (room.state !== 'waiting' || room.players.length >= ROOM_SEATS[room.format].length) return refuse('room-full');
    this.unqueue(client);
    room.removed.delete(user.id);
    this.sit(room, client, character);
    this.changed(room);
  }

  private rematch(client: Client, seat: ReturnType<Lobby['seatOf']>): void {
    if (seat?.room.state !== 'over' || seat.room.ranked || seat.room.reserved) return this.fail(client, 'bad-request');
    const { room, player } = seat;
    player.rematch = true;
    this.playAgain(room);
  }
  /** Begin the next match once everybody wants it; singles changes ends. */
  private playAgain(room: Room): void {
    const all = everyone(room);
    if (!all.every(p => p.rematch)) return this.broadcast(room);
    if (room.format === 'singles') { all.reverse().forEach((p, n) => this.place(room, p, ROOM_SEATS.singles[n])); room.players.sort((a, b) => a.seat.localeCompare(b.seat)); }
    this.load(room);
  }

  // --- waiting room ---

  private invite(client: Client, seat: ReturnType<Lobby['seatOf']>): void {
    if (seat?.room.state !== 'waiting' || seat.room.host !== client.user!.id || seat.room.players.length >= ROOM_SEATS[seat.room.format].length) return this.fail(client, 'bad-request');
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
    // After a match the host may bring the whole room back to change seats.
    if (seat?.room.state === 'over' && !ready && stays(seat.room) && seat.room.host === client.user!.id) return this.changed(seat.room);
    if (!seat || (seat.room.state !== 'waiting' && seat.room.state !== 'searching' && seat.room.state !== 'loading')) return this.fail(client, 'bad-request');
    const { room, player } = seat, full = filled(room) === ROOM_SEATS[room.format].length;
    if (room.state === 'searching') return ready ? this.send(client, this.roomMessage(room)) : this.cancelSearch(room, player);
    if (room.state === 'loading') return ready ? this.send(client, this.roomMessage(room)) : this.stopLoading(room, player);
    // The rules or the opponent changed while this was on its way: show them instead.
    if (ready && (rev !== room.rev || !full && !isParty(room))) return this.send(client, this.roomMessage(room));
    player.ready = ready;
    room.deadline = this.options.now() + this.limits.waitingRoomMs;
    if (ready && full && room.players.every(p => p.ready)) this.load(room); else this.broadcast(room);
  }

  /** All agreed: the match begins as soon as every client has court and characters. */
  private load(room: Room): void {
    room.requests.clear();
    Object.assign(room, { state: 'loading', rev: room.rev + 1, round: '', result: undefined, deadline: this.options.now() + this.limits.loadMs });
    for (const p of everyone(room)) { p.ready = true; p.rematch = false; p.load = undefined; }
    for (const bot of room.standIns) bot.due = this.soon(this.limits.botLoadMs);
    this.broadcast(room);
  }

  private loaded(seat: ReturnType<Lobby['seatOf']>, { ok, rev }: { ok: boolean; rev: number }): void {
    // An answer to an earlier loading says nothing about this one.
    if (seat?.room.state !== 'loading' || rev !== seat.room.rev) return;
    const { room, player } = seat;
    player.load = ok ? 'done' : 'failed';
    this.beginLoaded(room);
  }
  private beginLoaded(room: Room): void {
    if (everyone(room).every(p => p.load === 'done')) this.begin(room); else this.broadcast(room);
  }

  /** Back to the waiting room; strangers have none and part. */
  private stopLoading(room: Room, player?: Player): void {
    if (room.quick) return this.closeRoom(room, player ? 'left' : 'expired', player);
    this.changed(room);
  }

  /** Rules or players are different, so everybody has to agree again. */
  private changed(room: Room, stopped?: SearchStopped): void {
    const now = this.options.now(), pair = room.players.length > 1, waited = room.state !== 'playing';
    Object.assign(room, { state: 'waiting', rev: room.rev + 1, round: '', stopped, result: stays(room) ? room.result : undefined, deadline: now + this.limits.waitingRoomMs });
    for (const p of room.players) {
      p.ready = p.rematch = false; p.load = undefined;
      // Alone, an absent player blocks nobody and may take until the room closes.
      if (!p.client) { p.awaySince ||= now; p.deadline = pair ? waited && p.deadline || now + this.limits.waitingGraceMs : 0; }
    }
    this.broadcast(room);
  }

  /** Free one seat of a room without a match; the others keep the room and its code. */
  private unseat(room: Room, player: Player, reason: 'left' | 'forfeit' | 'removed' = 'left', stopped?: SearchStopped): void {
    if (room.players.length < 2 && !room.reserved) return this.closeRoom(room, 'left', player);
    this.seats.delete(player.user.id);
    room.players = room.players.filter(p => p !== player);
    room.requests.forget(player.user.id);
    if (player.client) this.send(player.client, { type: 'closed', reason, side: player.side });
    if (!room.reserved && !room.players.some(p => p.user.id === room.host)) room.host = (room.players.find(p => p.client) ?? room.players[0]).user.id;
    if (!room.reserved && room.format === 'singles') this.place(room, room.players[0], 's1');
    this.changed(room, stopped);
  }

  // --- doubles seats ---

  /** The waiting doubles room this client sits in, and as its host if that is needed; otherwise the request is refused. */
  private waitingDoubles(client: Client, seat: ReturnType<Lobby['seatOf']>, host = false) {
    if (seat?.room.state === 'waiting' && seat.room.format === 'doubles' && !seat.room.reserved && (!host || seat.room.host === client.user!.id)) return seat;
    this.fail(client, 'bad-request');
    return null;
  }

  private moveTo(client: Client, own: ReturnType<Lobby['seatOf']>, to: SeatId): void {
    const seat = this.waitingDoubles(client, own);
    if (!seat || seat.player.seat === to) return;
    const { room, player } = seat, taken = room.players.find(p => p.seat === to), now = this.options.now();
    if (taken) {
      if (!room.requests.ask(player.user.id, taken.user.id, now + this.limits.seatRequestMs)) return this.broadcast(room);
      return this.swap(room, player, taken);
    }
    const bot = room.bots.get(to);
    if (bot) { room.bots.delete(to); room.bots.set(player.seat, bot); }
    this.place(room, player, to);
    room.requests.forget(player.user.id);
    this.changed(room);
  }

  private answerSeat(client: Client, own: ReturnType<Lobby['seatOf']>, { from, ok }: { from: number; ok: boolean }): void {
    const seat = this.waitingDoubles(client, own);
    if (!seat) return;
    const { room, player } = seat, asker = room.players.find(p => p.user.id === from);
    room.requests.expire(this.options.now());
    // Nothing to agree to any more: show how it stands.
    if (asker && room.requests.answer(from, player.user.id, ok)) this.swap(room, asker, player); else this.broadcast(room);
  }

  private swap(room: Room, a: Player, b: Player): void {
    const seat = a.seat;
    this.place(room, a, b.seat); this.place(room, b, seat);
    room.requests.forget(a.user.id, b.user.id);
    this.changed(room);
  }

  private setBot(client: Client, own: ReturnType<Lobby['seatOf']>, { seat: id, difficulty }: { seat: SeatId; difficulty: Difficulty | null }): void {
    const seat = this.waitingDoubles(client, own, true);
    if (!seat) return;
    const { room } = seat, bot = room.bots.get(id);
    if (room.players.some(p => p.seat === id)) return this.fail(client, 'bad-request');
    if (difficulty === (bot?.difficulty ?? null)) return this.send(client, this.roomMessage(room));
    if (difficulty === null) room.bots.delete(id);
    else {
      const used = [...room.players, ...room.bots.values()].map(p => p.character);
      room.bots.set(id, { difficulty, character: bot?.character ?? CHARACTERS.find(c => !used.includes(c)) ?? CHARACTERS[0] });
    }
    this.changed(room);
  }

  private kick(client: Client, seat: ReturnType<Lobby['seatOf']>, id: number): void {
    const player = seat?.room.players.find(p => p.user.id === id);
    if (seat?.room.state !== 'waiting' || seat.room.host !== client.user!.id || !player || player === seat.player) return this.fail(client, 'bad-request');
    const { room } = seat;
    room.removed.add(id);
    // They may know one; the host makes new ones for the others.
    this.dropInvites(room);
    this.unseat(room, player, 'removed');
  }

  private place(room: Room, player: Seated, seat: SeatId): void { player.seat = seat; player.side = seatSide(room.format, seat); }
  private dropInvites(room: Room): void { for (const [code, invite] of this.invites) if (invite.room === room) this.invites.delete(code); }

  // --- queues and offers ---

  private skillOf(id: number, format: RoomFormat, ranked: boolean): number | null { return (ranked ? this.options.rating?.(id, format) : this.options.skill?.(id)) ?? null; }

  /** Whether so many more people may wait in this queue; the client is told why not. */
  private mayQueue(client: Client, format: RoomFormat, ranked: boolean, people: number): boolean {
    const waiting = this.queue.filter(w => w.format === format && w.ranked === ranked).reduce((sum, w) => sum + w.members.length, 0);
    const problem = !this.limits.matchmaking ? 'matchmaking-off' : ranked && !this.rankedOpen ? 'ranked-off' : waiting + people > this.limits.queueCap ? 'server-full' : null;
    if (problem) this.fail(client, problem);
    return !problem;
  }

  /** Two friends in their room look for opponents. The host asks; the other one has agreed by being ready. */
  private search(client: Client, own: ReturnType<Lobby['seatOf']>, ranked: boolean): void {
    const seat = this.waitingDoubles(client, own, true);
    if (!seat) return;
    const { room, player } = seat, { format, court, players } = room;
    if (!isParty(room) || !players.every(p => p.client && (p === player || p.ready))) return this.fail(client, 'bad-request');
    if (!this.mayQueue(client, format, ranked, players.length)) return;
    for (const p of players) { p.ready = true; p.skill = this.skillOf(p.user.id, format, ranked); }
    Object.assign(room, { state: 'searching', stopped: undefined, deadline: this.options.now() + this.limits.searchMs });
    room.requests.clear();
    this.enqueue({ format, ranked, court, members: players, room, since: this.options.now(), botAt: this.botAt() });
  }

  private enqueue(...groups: Waiting[]): void {
    this.queue = [...this.queue, ...groups].sort((a, b) => a.since - b.since);
    for (const group of groups) { group.slow = this.slowOf(group); this.tellSearch(group); }
    this.pair();
  }

  private tell(group: Waiting, message: LobbyMessage): void { for (const { client } of group.members) if (client) this.send(client, message); }
  private tellSearch(group: Waiting): void {
    if (group.room) this.broadcast(group.room);
    else this.tell(group, goesOn(group) ? { type: 'queued', search: this.searchState(group) } : { type: 'queued' });
  }
  private searchState({ format, ranked, since, slow }: Waiting): SearchState {
    return { format, ...(ranked && { ranked }), ms: this.options.now() - since, ...(slow && { slow }) };
  }
  /** Who in this group is too far away for ranked play. No wait changes that, so they have to hear it. */
  private slowOf({ ranked, members }: Waiting): SearchState['slow'] {
    const maxMs = this.options.rankedSearch?.maxPingMs ?? rankingConfig.search.maxPingMs, slow = ranked && slowest(members, maxMs);
    return slow ? { id: slow.member.user.id, pingMs: Math.round(slow.pingMs), maxMs } : undefined;
  }

  /** Whether there is no place for one more match. That of a party takes the place of its room. */
  private get full(): boolean { return this.freeRooms < 1; }
  private get freeRooms(): number { return this.limits.roomCap - this.rooms.size - [...this.offers].filter(o => !o.groups.some(g => g.room)).length; }

  /** Make offers to all who fit each other now. */
  private pair(): void {
    if (this.stopped) return;
    const now = this.pairedAt = this.options.now(), { rankedSearch } = this.options;
    if ([...this.queue, ...this.offers].some(w => w.ranked) && !this.rankedOpen) this.closeRanked();
    const found = (['singles', 'doubles'] as const).flatMap(format => [false, true].flatMap(ranked => {
      const queue = this.queue.filter(w => w.format === format && w.ranked === ranked);
      return queue.length < 2 ? [] : pickMatches(queue, now, format === 'singles' ? 1 : 2, ranked ? rankedRules(format, rankedSearch, this.limits) : casualRules(this.limits));
    })).sort((a, b) => a.near[0].since - b.near[0].since);
    for (const { near, far } of found) {
      // shortcut: on a full server these single people may be chosen again and again before a party that needs no new room; pair once more without them when full servers get common.
      this.offer([...near, ...far]);
    }
    if (this.options.bots) for (const group of [...this.queue]) if (now >= group.botAt && this.queue.includes(group)) this.fill(group, now);
    for (const group of this.queue) {
      const slow = this.slowOf(group);
      if (slow?.id !== group.slow?.id) { group.slow = slow; this.tellSearch(group); }
    }
  }

  /** Ask these people, out of one queue and in seat order, whether they want to play each other. Without a free room they go on waiting. */
  private offer(groups: readonly Waiting[], bots: ReadonlyMap<SeatId, BotAccount> = new Map()): void {
    const [{ format, ranked, court }] = groups, rules = rankingConfig.queues[format];
    if (this.full && !groups.some(g => g.room)) return;
    this.queue = this.queue.filter(w => !groups.includes(w));
    const offer: Offer = { id: crypto.randomUUID(), groups, format, accepted: new Set(), until: this.options.now() + this.limits.offerMs,
      bots: new Map([...bots].map(([seat, account]) => [seat, { account, at: this.soon(this.limits.botAcceptMs) }])),
      ...(ranked ? { ranked: { ranked, aimAssist: rules.aimAssist }, points: rules.points, court: rules.court } : { ranked: null, points: 11, court }) };
    this.offers.add(offer);
    this.sendOffer(offer);
  }

  /** This group has waited long enough: whoever may play with it does so now, and bots take what is left. */
  private fill(first: Waiting, now: number): void {
    const { format, ranked } = first, size = ROOM_SEATS[format].length, others = this.queue.filter(w => w !== first && w.format === format && w.ranked === ranked);
    const rules = ranked ? rankedRules(format, this.options.rankedSearch, this.limits) : { ...casualRules(this.limits), allowed: () => Infinity };
    if (!ranked) {
      const [found] = pickMatches([first, ...others], now, format === 'singles' ? 1 : 2, rules);
      if (found?.near.includes(first)) return this.offer([...found.near, ...found.far]);
    }
    if (this.freeRooms < this.limits.botSpareRooms || !canPlay(first, rules)) return;
    const groups = [first];
    if (format === 'doubles') for (const w of others) {
      if (groups.reduce((sum, g) => sum + g.members.length, w.members.length) < size && groups.every(g => fits(g, w, now, rules))) groups.push(w);
    }
    // Two who came together share a side, so they are seated first.
    groups.sort((a, b) => b.members.length - a.members.length);
    const bots = this.options.bots!.fill(format, groups.flatMap(g => g.members.map(m => ({ id: m.user.id, skill: m.skill }))), this.busyBots);
    if (bots) this.offer(groups, bots);
  }
  /** Accounts of the bots that play or are about to. */
  private get busyBots(): Set<number> {
    return new Set([...[...this.rooms.values()].flatMap(room => room.standIns.map(b => b.user.id)), ...[...this.offers].flatMap(o => [...o.bots.values()].map(b => b.account.id))]);
  }
  /** A moment within this many milliseconds from now, at random. */
  private soon([least, most]: readonly [number, number]): number { return this.options.now() + least + (this.options.random ?? Math.random)() * (most - least); }
  private botAt(): number { return this.options.bots ? this.soon(this.limits.botWaitMs) : Infinity; }

  private sendOffer(offer: Offer): void {
    const { id, format, ranked, points, court, accepted, until } = offer, members = membersOf(offer);
    for (const { client, user } of members) {
      if (client) this.send(client, { type: 'offer', offer: { id, format, points, court, ...ranked, ms: Math.max(0, until - this.options.now()),
        accepted: accepted.has(user.id), opponentAccepted: accepted.size > Number(accepted.has(user.id)), ready: accepted.size, of: members.length + offer.bots.size } });
    }
  }

  private accept(client: Client, id: string): void {
    const offer = [...this.offers].find(o => o.id === id), members = offer ? membersOf(offer) : [];
    // It ran out or was declined just before; everybody has been told.
    if (!offer || !members.some(m => m.client === client)) return;
    this.agree(offer, client.user!.id);
  }
  /** One more account accepts; the last one starts the match. */
  private agree(offer: Offer, id: number): void {
    const members = membersOf(offer);
    offer.accepted.add(id);
    if (offer.accepted.size < members.length + offer.bots.size) return this.sendOffer(offer);
    if (offer.ranked && !this.rankedOpen) return this.closeRanked();
    this.offers.delete(offer);
    for (const { since } of offer.groups) this.options.log?.('waited', { ms: this.options.now() - since });
    // shortcut: the match takes the place of the party's room, so friends make a new one afterwards; keep the room when friends ask to search again together.
    for (const { room } of offer.groups) if (room) {
      this.rooms.delete(room.code); this.dropInvites(room);
      for (const p of room.players) this.seats.delete(p.user.id);
    }
    const room = this.openRoom(offer.points, offer.court, true, offer.format, offer.ranked);
    // Whoever has lost the connection is not among those who accepted.
    for (const m of members) this.sit(room, m.client!, m.character);
    for (const [seat, { account }] of offer.bots) room.standIns.push({ user: { id: account.id, name: account.name, avatar: null }, character: account.character, strength: botLevels[account.level - 1],
      seat, side: seatSide(room.format, seat), rematch: false, ready: false, due: 0 });
    this.load(room);
  }

  /**
   * No match comes of an offer; `by`: the accounts that did not want it or did not answer. They are out of the queue, a party as a whole, and stand in
   * its room again. The others go on searching with the time they had, except in casual singles, where whoever still wants to play asks again.
   */
  private closeOffer(offer: Offer, reason: 'declined' | 'expired', by: readonly number[]): void {
    if (!this.offers.delete(offer)) return;
    const again: Waiting[] = [];
    for (const group of offer.groups) {
      const mine = by.filter(id => group.members.some(m => m.user.id === id)), stays = !mine.length && goesOn(offer);
      for (const { client, user } of group.members) if (client) this.send(client, { type: 'offer-closed', reason, mine: mine.includes(user.id), ...(stays && { again: true }) });
      if (stays) again.push({ ...group, botAt: this.botAt() }); else if (group.room) this.changed(group.room, { reason, by: mine });
    }
    this.enqueue(...again);
  }

  /** Ranked play has just closed: everybody who waits for it is told and let go. Nobody is put back when it opens again. */
  private closeRanked(): void {
    const offers = [...this.offers].filter(o => o.ranked), groups = [...this.queue.filter(w => w.ranked), ...offers.flatMap(o => o.groups)];
    for (const offer of offers) this.offers.delete(offer);
    this.queue = this.queue.filter(w => !w.ranked);
    for (const group of groups) {
      if (group.room) this.changed(group.room, { reason: 'ranked-off', by: [] });
      else for (const { client } of group.members) if (client) this.fail(client, 'ranked-off');
    }
  }

  // --- searching parties ---

  private offerOf(room: Room): Offer | undefined { return [...this.offers].find(o => o.groups.some(g => g.room === room)); }

  /** One of the two no longer wants to: both stay in their room. */
  private cancelSearch(room: Room, player: Player): void {
    const offer = this.offerOf(room), by = [player.user.id];
    if (offer) return this.closeOffer(offer, 'declined', by);
    this.dropSearch(room, by);
    this.changed(room, { reason: 'cancelled', by });
  }
  private leaveSearch(room: Room, player: Player, reason: 'left' | 'lost'): void {
    const by = [player.user.id];
    this.dropSearch(room, by);
    this.unseat(room, player, 'left', { reason, by });
  }
  /** Take a party out of its queue or offer; what becomes of the room is up to the caller. */
  private dropSearch(room: Room, by: readonly number[]): void {
    this.queue = this.queue.filter(w => w.room !== room);
    const offer = this.offerOf(room);
    if (offer) this.closeOffer(offer, 'declined', by);
  }

  /** Pass on to whoever may hear it in this room now. Nothing of it is stored or logged. */
  private chat(client: Client, seat: ReturnType<Lobby['seatOf']>, channel: ChatChannel, said: ChatSay): void {
    if (!seat || channel === 'team' && seat.room.format !== 'doubles') return this.fail(client, 'bad-request');
    const { room, player } = seat, call = said.phrase && Object.hasOwn(TEAM_PHRASES, said.phrase) ? said.phrase as TeamCall : null;
    // A call also steers a bot partner. That is play, not chat, so neither the switch nor the limit of messages holds it back.
    const heard = Boolean(call && room.running && room.match?.call?.(keyOf(room, player), call));
    const name = said.phrase ? 'chat' : 'text';
    if (!this.limits[name]) return heard ? undefined : this.fail(client, `${name}-off`);
    // Both reach everybody here; which one it is depends on what is going on when it arrives.
    if (channel !== 'team') channel = room.state === 'playing' ? 'match' : 'room';
    const message = this.chats.say(player.user.id, channel, said, this.options.now());
    if (message.type === 'chat-refused') return this.send(client, message);
    for (const p of room.players) if (p.client && (channel !== 'team' || p.side === player.side)) this.send(p.client, message);
  }

  private input(seat: ReturnType<Lobby['seatOf']>, packet: { match?: unknown }): void {
    if (!seat?.room.match) return;
    if (packet.match === seat.player.match) seat.player.heardAt = this.options.now();
    // Before the clock runs a packet only says "ready": its timing would mislead both ends. The match refuses, and counts, what is not from this seat's client.
    if (seat.room.running) seat.room.match.receive(keyOf(seat.room, seat.player), packet);
  }

  // --- rooms ---

  private openRoom(points: 11 | 21, court: CourtVisualId, quick: boolean, format: RoomFormat = 'singles', ranked: RankedRules | null = null, reserved: ReservedRoom | null = null): Room {
    let code: string;
    do code = randomCode(6); while (this.rooms.has(code));
    const room: Room = { code, quick, format, ranked, reserved, points, court, state: 'waiting', players: [], bots: new Map(), standIns: [], again: false, requests: new SeatRequests(), removed: new Set(), host: 0, rev: 1, deadline: this.options.now() + this.limits.waitingRoomMs,
      round: '', match: null, startedAt: 0, recorded: false, running: false, readyBy: 0, next: 0, endedAt: 0 };
    this.rooms.set(code, room);
    return room;
  }

  /** Seat somebody new: on their named seat, else on an empty seat first, then in place of a bot. The room must have either. */
  private sit(room: Room, client: Client, character: CharacterId): void {
    const free = ROOM_SEATS[room.format].filter(s => !everyone(room).some(p => p.seat === s)), seat = free.find(s => room.reserved?.seats[s] === client.user!.id) ?? free.find(s => !room.bots.has(s)) ?? free[0];
    room.bots.delete(seat);
    const player: Player = { user: client.user!, character, seat, side: seatSide(room.format, seat), client, rematch: false, ready: false, skill: null,
      awaySince: 0, deadline: 0, graceLeft: 0, match: '', heardAt: 0 };
    if (!room.players.length && !room.reserved) room.host = player.user.id;
    room.players.push(player);
    // Named seats fill in any order, and a singles match takes the first as the near side.
    if (room.reserved) room.players.sort((a, b) => a.seat.localeCompare(b.seat));
    this.seats.set(player.user.id, { room, player });
  }

  /** Build a match for everybody seated; play starts when all clients are ready. */
  private begin(room: Room): void {
    const now = this.options.now(), round = room.round = crypto.randomUUID(), [near, far] = everyone(room);
    const lineup = room.format === 'doubles' ? { doubles: this.lineup(room) }
      : { characters: { near: near.character, far: far.character }, names: { near: near.user.name, far: far.user.name },
        ...(room.standIns.length && { bots: Object.fromEntries(room.standIns.map(b => [b.side, b.strength])) }) };
    Object.assign(room, { state: 'playing', match: null, recorded: false, running: false, result: undefined, endedAt: 0 });
    for (const p of everyone(room)) { p.rematch = p.ready = false; p.load = undefined; }
    for (const p of room.players) {
      p.graceLeft = this.limits.graceBudgetMs;
      p.awaySince = p.client ? 0 : now; p.deadline = p.client ? 0 : now + this.limits.graceMs;
    }
    this.broadcast(room);
    this.options.log?.('match', { match: round, points: room.points, rooms: this.rooms.size });
    this.options.createMatch({ id: round, seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1, points: room.points, court: room.court, aimAssist: room.ranked?.aimAssist, ...lineup }).then(match => {
      if (this.rooms.get(room.code) !== room || room.round !== round) return;
      room.match = match; room.startedAt = this.date();
      this.arm(room);
    }).catch(error => {
      this.options.log?.('match-failed', { match: round, error: String(error) });
      if (room.round === round) this.closeRoom(room, 'error');
    });
  }

  /** The four of a doubles room, in seat order. */
  private lineup(room: Room): DoublesPlayer[] {
    return ROOM_SEATS.doubles.map(id => {
      const p = room.players.find(p => p.seat === id), standIn = room.standIns.find(p => p.seat === id), bot = room.bots.get(id)!;
      return p ? { id, character: p.character, name: p.user.name } : standIn ? { id, character: standIn.character, name: standIn.user.name, bot: standIn.strength } : { id, character: bot.character, name: BOT_NAME, bot: bot.difficulty };
    });
  }

  /** Give all players a fresh start with the current state; nothing moves until they answer. */
  private arm(room: Room): void {
    const { match } = room;
    if (room.state !== 'playing' || !match || match.winner || room.players.some(p => !p.client)) return;
    room.running = false;
    room.readyBy = this.options.now() + this.limits.readyMs;
    for (const p of room.players) {
      p.match = match.rejoin(keyOf(room, p)); p.heardAt = 0;
      this.send(p.client!, { type: 'start', match: p.match, side: p.side, ...(room.format === 'doubles' && { seat: p.seat }) });
    }
  }

  private away(room: Room, player: Player): void {
    const now = this.options.now();
    // Whoever has just come back does not pay for this absence.
    if (room.state === 'playing') for (const p of room.players) if (p.client) this.charge(p, now);
    player.client = null; player.rematch = false;
    if (room.match?.decided) return this.finish(room);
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
      room.requests.forget(player.user.id);
    } else if (room.state === 'searching') {
      // Nobody is found for an incomplete party, and what this page had accepted has to be accepted again.
      player.awaySince = now; player.deadline = now + this.limits.waitingGraceMs;
      const offer = this.offerOf(room);
      if (offer?.accepted.delete(player.user.id)) this.sendOffer(offer);
    } else this.awaitReturn(room, now);
    this.broadcast(room);
  }

  /** After a match friends do not wait for an absent one longer than in the waiting room. */
  private awaitReturn(room: Room, now: number): void {
    if (stays(room)) for (const p of room.players) if (!p.client) { p.awaySince ||= now; p.deadline ||= now + this.limits.waitingGraceMs; }
  }

  /** One room's share of a tick. */
  private advance(room: Room, now: number): void {
    const late = room.players.filter(p => !p.client && p.deadline && now >= p.deadline).sort((a, b) => a.deadline - b.deadline)[0];
    if (room.state !== 'playing') {
      if (late && room.state === 'searching') return this.leaveSearch(room, late, 'lost');
      // A finished reserved room must not turn into a waiting one again: that would be a rematch.
      if (late) return room.quick || room.reserved && room.state === 'over' ? this.closeRoom(room, 'left', late) : this.unseat(room, late);
      if (room.requests.expire(now)) this.broadcast(room);
      const bot = room.standIns.find(b => b.due && now >= b.due);
      if (bot) return this.act(room, bot);
      if (now < room.deadline) return;
      if (room.state === 'searching') {
        // An offer is for the others too, and over within seconds.
        if (this.offerOf(room)) return;
        this.dropSearch(room, []);
        return this.changed(room, { reason: 'too-long', by: [] });
      }
      if (room.state === 'over' && stays(room)) return this.changed(room);
      return room.state === 'loading' ? this.stopLoading(room) : this.closeRoom(room, 'expired');
    }
    // Without Jbam nobody can sign in again, so staying away is no choice then.
    if (late) return this.authDownAt >= late.awaySince ? this.closeRoom(room, 'error') : this.giveUp(room, late, 'timeout');
    if (room.running) {
      const silent = room.players.find(p => p.heardAt && now - p.heardAt >= this.limits.silentMs);
      if (silent?.client) return this.hangUp(silent.client, CLOSE.silent, 'silent');
    } else {
      if (!room.match || room.players.some(p => !p.client)) return;
      if (now < room.readyBy && room.players.some(p => !p.heardAt)) return;
      for (const p of room.players) this.charge(p, now);
      room.running = true; room.next = now;
    }
    if (now - room.next > this.limits.maxStallMs) room.next = now;
    while (room.running && room.next <= now) {
      const match = room.match!;
      for (const { side, seat, snapshot } of match.step()) {
        const client = room.players.find(p => keyOf(room, p) === (seat ?? side))?.client;
        if (client && client.conn.buffered <= this.limits.snapshotBufferBytes) this.send(client, { type: 'snapshot', snapshot });
      }
      room.next += INTERVAL;
      if (!match.winner) continue;
      this.conclude(room, 'score');
      room.endedAt ||= now;
      if (match.settled || now - room.endedAt >= this.limits.settleMs) return this.finish(room);
    }
  }

  /** A bot does what the room waits for; the next one has its turn in a later tick. */
  private act(room: Room, bot: StandIn): void {
    bot.due = 0;
    if (room.state === 'loading') { bot.load = 'done'; return this.beginLoaded(room); }
    if (!room.again) return this.closeRoom(room, 'left', bot);
    bot.rematch = true;
    this.playAgain(room);
  }

  private finish(room: Room): void {
    this.conclude(room, 'score');
    const { decided: winner, score } = room.match!;
    Object.assign(room, { state: 'over', result: { ...room.result, winner, score: { ...score } }, match: null, running: false,
      deadline: this.options.now() + this.limits.finishedRoomMs });
    room.again = !room.ranked && (this.options.random ?? Math.random)() < this.limits.botRematch;
    for (const bot of room.standIns) bot.due = this.soon(this.limits.botAfterMs);
    this.awaitReturn(room, this.options.now());
    this.options.log?.('over', { match: room.round, winner, score });
    this.broadcast(room);
  }

  /**
   * Write the one record of a match. Later calls for the same match do nothing, so the first reason stands:
   * whoever leaves after the last point has still won or lost by score, and so has everybody when the server stops then.
   */
  private conclude(room: Room, end: MatchEnd, gone?: Seated): void {
    const { match } = room;
    if (!match || room.recorded) return;
    if (match.decided) { end = 'score'; gone = undefined; }
    room.recorded = true;
    // Repeated commands are part of the protocol; anything else is worth a line, one for the whole match.
    const { duplicate: _, ...reasons } = match.rejected ?? {};
    if (Object.keys(reasons).length) this.options.log?.('rejected', { match: room.round, reasons });
    const winner = end === 'score' ? match.decided : gone ? other(gone.side) : null, { score } = match, result = this.describe(room, end, winner, gone);
    if (winner) room.result = { winner, score, record: result };
    // Without its recording a match still counts.
    let replay: string | undefined;
    try { replay = match.replay?.() || undefined; } catch (error) { this.options.log?.('replay-failed', { match: room.round, error: String(error) }); }
    try { this.options.record?.(result, everyone(room).map(p => p.user), replay); } catch (error) { this.options.log?.('record-failed', { match: room.round, error: String(error) }); }
    for (const p of room.players) if (p.client) this.send(p.client, { type: 'result', result }); else this.keep(p.user.id, result);
  }

  /** The record of a room's match if it ends now. */
  private describe(room: Room, end: MatchEnd, winner: Side | null, gone?: Seated): MatchResult {
    const { score, stats } = room.match!, doubles = room.format === 'doubles';
    const played = [...everyone(room).map(p => ({ id: p.user.id, seat: p.seat, character: p.character, key: keyOf(room, p) })),
      ...[...room.bots].map(([seat, b]) => ({ id: 0, seat, character: b.character, key: seat, bot: true as const }))];
    if (doubles) played.sort((a, b) => a.seat.localeCompare(b.seat));
    return { v: 2, match: room.round, kind: room.reserved?.kind ?? (room.ranked ? 'ranked' : room.quick ? 'quick' : 'private'), ...(room.reserved && { event: room.reserved.key }), points: room.points, court: room.court,
      end, won: winner, winner: doubles ? null : everyone(room).find(p => p.side === winner)?.user.id ?? null, gone: gone?.user.id ?? null,
      players: played.map(({ key, ...p }) => { const side = seatSide(room.format, p.seat); return { ...p, side, score: score[side], smashKmh: stats?.smashKmh[key] ?? 0 }; }),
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
  private closeRoom(room: Room, reason: Extract<LobbyMessage, { type: 'closed' }>['reason'], player?: Seated, end: MatchEnd = 'service'): void {
    if (this.rooms.get(room.code) !== room) return;
    if (room.state === 'searching') this.dropSearch(room, room.players.map(p => p.user.id));
    this.conclude(room, end, end === 'service' ? undefined : player);
    const side = player?.side;
    this.rooms.delete(room.code);
    if (room.reserved) this.reserved.delete(room.reserved.key);
    this.dropInvites(room);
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
    for (const offer of this.offers) { offer.until += lost; for (const bot of offer.bots.values()) bot.at += lost; }
    for (const w of this.queue) w.botAt += lost;
    // Nobody else could join meanwhile. Who asked after the stall has lost nothing, hence the limit.
    for (const w of [...this.queue, ...[...this.offers].flatMap(o => o.groups)]) w.since = Math.min(this.tickedAt, w.since + lost);
    for (const invite of this.invites.values()) invite.until += lost;
    for (const room of this.rooms.values()) {
      room.deadline += lost; room.readyBy += lost; room.requests.forgive(lost);
      for (const bot of room.standIns) if (bot.due) bot.due += lost;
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

  /** Take a player who searches alone out of the queue; an open offer counts as declined. A party is stopped by its room. */
  private unqueue(client: Client): void {
    const theirs = (w: Waiting) => !w.room && w.members[0].client === client;
    this.queue = this.queue.filter(w => !theirs(w));
    for (const offer of this.offers) if (offer.groups.some(theirs)) this.closeOffer(offer, 'declined', [client.user!.id]);
  }

  private roomMessage(room: Room): LobbyMessage {
    const now = this.options.now(), { code, format, ranked, points, court, state, stopped, result, quick, round, rev } = room, requests = room.requests.list(now);
    const group = state === 'searching' ? [...this.queue, ...[...this.offers].flatMap(o => o.groups)].find(w => w.room === room) : undefined;
    const people = everyone(room).map((p): RoomPlayer => ({
      seat: p.seat, id: p.user.id, name: p.user.name, avatar: p.user.avatar, character: p.character, side: p.side,
      connected: !isPerson(p) || p.client !== null, rematch: p.rematch, ...(!quick && p.user.id === room.host && { host: true as const }),
      ...(p.ready && { ready: true as const }), ...(p.load && { load: p.load }), ...(isPerson(p) && p.deadline && { graceMs: Math.max(0, p.deadline - now) }),
    }));
    const bots = [...room.bots].map(([seat, b]): RoomPlayer => ({ seat, id: 0, name: BOT_NAME, avatar: null, character: b.character, side: seatSide(format, seat),
      bot: b.difficulty, connected: true, rematch: false }));
    // Until it is over the result is told by the snapshots, in step with the picture.
    return { type: 'room', room: { code, format, points, court, ...ranked, state, ...(quick && { quick }), ...(room.reserved && { event: room.reserved.kind }), ...(round && { match: round }), ...(group && { search: this.searchState(group) }), ...(stopped && { stopped }),
      ...((state === 'over' || state === 'waiting') && result && { result }), ...((state === 'waiting' || state === 'searching' || state === 'loading') && { rev }), ...(requests.length && { requests }),
      players: format === 'doubles' ? [...people, ...bots].sort((a, b) => a.seat.localeCompare(b.seat)) : people } };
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

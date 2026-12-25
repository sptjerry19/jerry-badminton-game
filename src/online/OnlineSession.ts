import type { TeamCall } from '../ai/DoublesTactics';
import type { Difficulty } from '../game/GameConfig';
import type { CharacterId, SeatId, Side } from '../game/types';
import type { CourtVisualId } from '../court/CourtRegistry';
import { INVITE_CODE, LOBBY_VERSION, type ChatChannel, type ChatSay, type LobbyErrorCode, type LobbyMessage, type LobbyRequest, type MatchOffer, type QuickPhrase,
  type RoomFormat, type RoomState, type SearchState } from '../net/LobbyProtocol';
import type { MatchResult } from '../net/MatchResult';
import { NetClient, type NetView } from '../net/NetClient';
import { netConfig } from '../net/NetConfig';
import type { ClientPacket } from '../net/Protocol';
import { MATCH_PATH, type Service } from './service';

/** Client-side times (milliseconds) and limits. */
export const onlineConfig = {
  /** Time for the token, the socket and its welcome, and for the answer to a request. */
  answerMs: 10_000,
  /** How long a first connection keeps trying. */
  connectMs: 12_000,
  /** How long a lost seat is worth returning to; the server's own times for each room state. */
  graceMs: { playing: 30_000, loading: 30_000, waiting: 10 * 60_000, searching: 60_000, over: 2 * 60_000 },
  /** First wait before reconnecting; doubles up to the longest one. */
  retryMs: 500,
  maxRetryMs: 5_000,
  /** The simulation's timer. Messages and `pump()` calls move it as well. */
  pumpMs: 8,
  /** The server gives up on a client after 5 s of silence, so more never has to be caught up. */
  maxCatchUpTicks: 5 * netConfig.tickRate,
  /** No word from the server for this long during play means the connection is dead. */
  silentMs: 5_000,
  /** The same between `start` and the first snapshot: the server waits up to 5 s for the other player. */
  silentStartMs: 12_000,
  /** One wake-up counts for at most this much silence, so a blocked or sleeping page is not blamed on the server. */
  silentStepMs: 250,
  /** Inputs are skipped while this much is still unsent; later packets repeat them. */
  maxBufferedBytes: 64 * 1024,
  /** Ids of recent chat messages, so that a repeated one is not shown again. */
  chatMemory: 200,
};
const TICK_MS = 1000 / netConfig.tickRate;
const SEAT_KEY = 'jb-online-seat';

export type OnlineStatus = 'idle' | 'connecting' | 'lobby' | 'queued' | 'offered' | 'room' | 'reconnecting' | 'failed';
/** `lost`: no connection. `signed-out`: there is no token. `policy`: the server refused this client's messages. */
export type OnlineProblem = LobbyErrorCode | 'lost' | 'signed-out' | 'policy';
type Closed = Extract<LobbyMessage, { type: 'closed' }>;
export interface OnlineEnd {
  /** `gone`: the seat no longer existed when this player came back. `declined`, `unanswered`: a found opponent, but no match. */
  readonly reason: Closed['reason'] | 'gone' | 'declined' | 'unanswered';
  /** Whether this player's side is the one that left; null when nobody did. */
  readonly mine: boolean | null;
  /** The room as it last was. */
  readonly room: RoomState | null;
  /** How the match counted, when there was one. */
  readonly result?: MatchResult;
  /** After `declined` and `unanswered`: the search goes on by itself. */
  readonly again?: true;
}
/** What the chat shows. `refused`: the own message was not passed on, and none will be for this many milliseconds more. */
export type ChatEvent = { readonly id: string; readonly from: number; readonly channel: ChatChannel; readonly name: string; readonly mine: boolean } & ChatSay | { readonly refused: number };
/** Getting the court ready on this device. */
export type LoadState = 'idle' | 'busy' | 'failed';
export interface OnlineState {
  readonly status: OnlineStatus;
  readonly user: { readonly id: number; readonly name: string; readonly avatar: string | null } | null;
  /** Kept while reconnecting. */
  readonly room: RoomState | null;
  /** Own side; a rematch swaps it. */
  readonly side: Side | null;
  /** Own seat; its side is `side`. */
  readonly seat: SeatId | null;
  /** Accounts whose messages are not shown on this device. */
  readonly muted: readonly number[];
  /** The side a stopped match is waiting for, with several people missing the one whose time runs out first; own connection loss shows as `reconnecting` instead. */
  readonly away: Side | null;
  /** The match on offer; `offerMs` counts down. A party has its room as well. */
  readonly offer: MatchOffer | null;
  /** The queue this player waits in, or was found in: alone, or with their party. */
  readonly search: SearchState | null;
  readonly load: LoadState;
  /** As last heard from the server, by `check()` or on signing in. */
  readonly service: Service;
  /** A request is on its way. */
  readonly busy: boolean;
  /** Why `failed`, or why the last request was refused. */
  readonly problem: OnlineProblem | null;
  /** How the last room ended, until the next request. */
  readonly ended: OnlineEnd | null;
  /** Counts matches: changes at each new match and rematch, before its `start`. */
  readonly matchNo: number;
  /** Counts `start` messages: changes with every new `client`, also when play resumes. */
  readonly startNo: number;
}

/** What the session uses of a WebSocket. */
export interface SocketLike {
  readonly readyState: number;
  readonly bufferedAmount: number;
  onopen: ((event: never) => void) | null;
  onmessage: ((event: never) => void) | null;
  onclose: ((event: never) => void) | null;
  onerror: ((event: never) => void) | null;
  send(text: string): void;
  close(code?: number, reason?: string): void;
}
export interface OnlineSessionOptions {
  url: string;
  /**
   * The Jbam token, or null when signed out. Called with null for the stored one, and with a token the
   * server refused to get a renewed one. Rejecting means "not now" (offline) and is tried again.
   */
  token(refused: string | null): Promise<string | null>;
  open?(url: string): SocketLike;
  /** Ask what is switched off, without a connection; see `check()`. */
  service?(): Promise<Service>;
  /** Get court and characters ready before the server hears that this player is. False when that failed; `reload()` tries again. */
  prepare?(room: RoomState, side: Side): Promise<boolean | void>;
  /** Milliseconds that never go backwards. */
  now?(): number;
  /** Run once after a delay; returns how to cancel it. */
  later?(ms: number, run: () => void): () => void;
  /** Source of `online`, `focus` and `visibilitychange`: the window. */
  events?: EventTarget;
  /** Per-tab storage, so that a reloaded page can return to its seat. */
  memory?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}
type Wish = Extract<LobbyRequest, { type: 'create' | 'join' | 'quick' }>;

/** Address of the match server on this origin. */
export const matchUrl = (page: { protocol: string; host: string }): string =>
  `${page.protocol === 'https:' ? 'wss' : 'ws'}://${page.host}${MATCH_PATH}`;

const IDLE: OnlineState = { status: 'idle', user: null, room: null, side: null, seat: null, muted: [], away: null, offer: null, search: null, load: 'idle', service: [], busy: false, problem: null, ended: null, matchNo: 0, startNo: 0 };
const startTimer = (ms: number, run: () => void) => { const id = setTimeout(run, ms); return () => clearTimeout(id); };

/**
 * One player's connection to the match server: signing in, rooms, queue, reconnects, and the clock of the
 * current NetClient. It draws nothing; the menu reads `state`, the game reads `client` and `picture()`.
 */
export class OnlineSession {
  state: OnlineState = IDLE;
  /** The running match's client. Take it afresh every frame: each `start` replaces it. */
  client: NetClient | null = null;
  private readonly options: OnlineSessionOptions;
  private readonly now: () => number;
  private readonly later: (ms: number, run: () => void) => () => void;
  private readonly listeners = new Set<(state: OnlineState) => void>();
  private readonly events = new AbortController();
  private socket: SocketLike | null = null;
  /** The server has welcomed this socket. */
  private ready = false;
  /** Changes with every connection, so answers meant for an older one are dropped. */
  private turn = 0;
  private wish: Wish | null = null;
  /** The search whose offer was accepted: it may go on. */
  private searched: Wish | null = null;
  /** The wish went out and was not answered: a seat found on reconnecting may well be its result. */
  private asked = false;
  /** Invites that lead to the current room. */
  private readonly codes = new Set<string>();
  private inviting: ((code: string | null) => void)[] = [];
  private readonly chatters = new Set<(event: ChatEvent) => void>();
  private readonly heard = new Set<string>();
  /** Changes with every loading, so a slow one cannot answer for a later one. */
  private loadNo = 0;
  /** Only the newest `check()` counts, and none from before a welcome. */
  private checks = 0;
  private offerUntil = 0;
  /** Result of a match whose end this player has not been shown yet. */
  private result: MatchResult | null = null;
  /** `leave` was sent; everything before its `closed` belongs to the room just left. */
  private leaving = false;
  private renewed = false;
  /** The next `room` is a seat from before, not the answer to `wish`. */
  private reseated = false;
  private refusal: LobbyErrorCode | null = null;
  private attempt = 0;
  /** When to stop trying to connect. */
  private deadline = 0;
  private awayUntil = 0;
  private queuedAt = 0;
  /** Set while waiting for the next attempt. */
  private stopRetry: (() => void) | null = null;
  private stopGuard = () => {};
  private stopPump = () => {};
  private running = false;
  /** Starts the clock of a client that is still waiting for `prepare`. */
  private go: (() => void) | null = null;
  /** The first snapshot of a new client is still to come. */
  private fresh = false;
  private menuOpen = false;
  private begun = 0;
  private ticks = 0;
  private silence = 0;
  private pumpedAt = 0;
  private batch: { last: ClientPacket | null } | null = null;
  private last: NetView | null = null;

  constructor(options: OnlineSessionOptions) {
    this.options = options;
    this.now = options.now ?? (() => performance.now());
    this.later = options.later ?? startTimer;
    for (const name of ['online', 'focus', 'visibilitychange']) options.events?.addEventListener(name, () => this.wake(), { signal: this.events.signal });
  }

  /** Called after every change of `state`. */
  subscribe(listener: (state: OnlineState) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  /** Milliseconds left for the missing player, or for this one while reconnecting; null when nobody is awaited. */
  get graceMs(): number | null {
    const { status, room, away } = this.state;
    if (status === 'reconnecting' && room) return Math.max(0, this.deadline - this.now());
    return away ? Math.max(0, this.awayUntil - this.now()) : null;
  }
  /** Called once for every message in the room, also the own ones, and when an own one was refused. */
  onChat(listener: (event: ChatEvent) => void): () => void {
    this.chatters.add(listener);
    return () => { this.chatters.delete(listener); };
  }
  /** Milliseconds left to accept the match on offer. */
  get offerMs(): number { return this.state.offer ? Math.max(0, this.offerUntil - this.now()) : 0; }
  /** Milliseconds spent waiting for an opponent, alone or as a party. */
  get queuedMs(): number { return this.state.search ? this.now() - this.queuedAt : 0; }

  // --- requests ---

  /** Learn once what the operator has switched off. A connection tells it by itself, so nothing is asked while there is one. */
  async check(): Promise<void> {
    if (this.ready || !this.options.service) return;
    const check = ++this.checks, service = await this.options.service();
    if (!this.ready && check === this.checks) this.patch({ service });
  }

  /** Connect without asking for anything; a seat still held is taken up again. */
  connect(): void {
    if (this.socket || this.state.status === 'connecting' || this.state.status === 'reconnecting') return;
    this.attempt = 0; this.renewed = false; this.deadline = this.now() + onlineConfig.connectMs;
    this.patch({ status: 'connecting', problem: null });
    this.dial(null);
  }
  /** After a page load: return to the seat this tab held. False when it held none. */
  resume(): boolean {
    if (!this.remembered()) return false;
    this.connect();
    return true;
  }
  /** Try again after `failed`, with the request that failed. */
  retry(): void {
    // The player chose to go on here instead of on the other device.
    if (this.state.problem === 'busy') this.wish = null;
    if (this.state.status === 'failed') { this.connect(); this.patch({ busy: this.wish !== null }); }
  }
  /** Open a private room and wait in it; singles unless told otherwise. */
  create(room: { format?: RoomFormat; points: 11 | 21; court: CourtVisualId; character: CharacterId }): void { this.ask({ type: 'create', ...room }); }
  /** Enter a room by its code (upper case, see `roomCode`). */
  join(code: string, character: CharacterId): void { this.ask({ type: 'join', code, character }); }
  /** Wait alone for any opponent; casual singles unless told otherwise. */
  quick(choice: { court: CourtVisualId; character: CharacterId; format?: RoomFormat; ranked?: boolean }): void { this.ask({ type: 'quick', ...choice }); }
  /** Host of a doubles waiting room with one ready friend on the same side: look for two opponents. */
  search(ranked: boolean): void { this.inWaiting({ type: 'search', ranked }); }
  /** Stop searching, or decline the match on offer. A party stops as a whole and stays in its room. */
  cancelSearch(): void { if (this.state.room?.state === 'searching') this.setReady(false); else this.leave(); }
  /** Whether this code, or invite, leads to the room this player is in. */
  leadsHere(code: string): boolean { return this.state.room?.code === code || this.codes.has(code); }
  /** A new invite to the waiting room for one friend; null when there is none to be had. */
  invite(): Promise<string | null> {
    if (!this.ready || this.state.room?.state !== 'waiting') return Promise.resolve(null);
    return new Promise(resolve => {
      const stop = this.later(onlineConfig.answerMs, () => this.invited(null));
      this.inviting.push(code => { stop(); resolve(code); });
      this.send({ type: 'invite' });
    });
  }
  /** Agree to the match on offer; `cancelSearch()` declines it. */
  accept(): void {
    const { offer } = this.state;
    if (!offer || offer.accepted) return;
    // From here on a lost connection may have left a seat behind, never a place in the queue.
    this.searched = this.wish; this.wish = null;
    this.send({ type: 'accept', offer: offer.id });
    this.patch({ offer: { ...offer, accepted: true } });
  }
  /** Host only: change the rules of the waiting room. Both players have to be ready again. */
  configure(rules: { points: 11 | 21; court: CourtVisualId }): void { if (this.state.room?.state === 'waiting') this.send({ type: 'configure', ...rules }); }
  /** Agree to the room as it is shown now, or take that back; false also calls off the loading. */
  setReady(ready: boolean): void {
    const { room } = this.state;
    if (room?.rev !== undefined) this.send({ type: 'ready', ready, rev: room.rev });
  }
  /** Try again after `load` failed. */
  reload(): void {
    const { room, side, load } = this.state;
    if (load === 'failed' && room && side) this.prepare(room, side);
  }
  /** Take another seat of a doubles waiting room; a person sitting there is asked first. */
  moveTo(seat: SeatId): void { this.inWaiting({ type: 'seat', seat }); }
  /** Answer somebody who asked for the own seat. */
  answerSeat(from: number, ok: boolean): void { this.inWaiting({ type: 'seat-answer', from, ok }); }
  /** Host only: a bot of this difficulty for a seat without a person, or none. */
  setBot(seat: SeatId, difficulty: Difficulty | null): void { this.inWaiting({ type: 'bot', seat, difficulty }); }
  /** Host only: send a person out of the waiting room. */
  kick(id: number): void { this.inWaiting({ type: 'kick', id }); }
  private inWaiting(request: LobbyRequest): void { if (this.state.room) this.send(request); }
  /** Host of a finished doubles match: bring everybody back to the waiting room, to change seats or rules. */
  toWaiting(): void { if (this.state.room?.state === 'over') this.send({ type: 'ready', ready: false, rev: 0 }); }

  /** Say one of the phrases to the others in the room, or to the own team. */
  chat(phrase: QuickPhrase | TeamCall, channel: ChatChannel = 'room'): void { if (this.state.room) this.send({ type: 'chat', channel, phrase }); }
  /** Say something in own words. The server cleans the text and has the last word on its length. */
  say(text: string, channel: ChatChannel = 'room'): void { if (this.state.room) this.send({ type: 'chat', channel, text }); }
  /** Hide what this account says from now on, or show it again; only here, and nobody is told. */
  mute(id: number, on: boolean): void { this.patch({ muted: [...this.state.muted.filter(m => m !== id), ...(on ? [id] : [])] }); }
  /** Leave the queue or the room, or drop a request. During a match this concedes. */
  leave(): void {
    const asked = this.state.room || this.state.busy || this.state.status === 'queued' || this.state.offer;
    this.wish = null;
    if (this.ready) {
      if (asked) { this.leaving = true; this.send({ type: 'leave' }); }
      this.empty({ status: 'lobby', ended: null });
    } else { this.hangUp(1000); this.empty({ status: 'idle', ended: null }); }
  }
  /** Agree to another match once this one is over. */
  rematch(): void { if (this.ready && this.state.room?.state === 'over') this.send({ type: 'rematch' }); }
  /** Send one input packet; dropped when it cannot go out now. */
  sendPacket(packet: ClientPacket): void {
    if (this.ready && this.socket!.bufferedAmount <= onlineConfig.maxBufferedBytes) this.send({ type: 'input', packet });
  }
  /** Give up any seat and disconnect: signing out, another account, or leaving the online menu. */
  close(): void {
    this.leave();
    this.hangUp(1000);
    this.state = { ...this.state, user: null };
    this.empty({ status: 'idle', ended: null, problem: null });
  }
  /** The page is going away. The seat is kept, so a reload can `resume()`. */
  dispose(): void { this.events.abort(); this.listeners.clear(); this.hangUp(1000); }

  // --- the running match ---

  /** Bring the client's clock up to now. Also worth calling at the start of a frame, after feeding input. */
  pump(): void {
    const { client } = this, now = this.now();
    if (!this.running || !client) return;
    let due = Math.floor((now - this.begun) / TICK_MS) - this.ticks;
    if (due > onlineConfig.maxCatchUpTicks) {
      this.begun += (due - onlineConfig.maxCatchUpTicks) * TICK_MS;
      due = onlineConfig.maxCatchUpTicks;
    }
    if (due > 0) this.advance(client, due);
    this.silence += Math.min(now - this.pumpedAt, onlineConfig.silentStepMs);
    this.pumpedAt = now;
    if (this.silence > (client.latest ? onlineConfig.silentMs : onlineConfig.silentStartMs)) this.lost();
  }
  /** Share of the next tick that has passed, for drawing between ticks. */
  get alpha(): number { return this.running ? Math.min(1, Math.max(0, (this.now() - this.begun) / TICK_MS - this.ticks)) : 1; }
  /** What to draw: the client's view, or the last one of this match until a new client has its first snapshot. */
  picture(): NetView | null {
    if (this.client?.latest) this.last = this.client.view();
    return this.last;
  }
  /** Open or close the game menu for this and every later client of the match. */
  setMenuOpen(open: boolean): void {
    this.menuOpen = open;
    if (open) this.client?.openMenu(); else this.client?.closeMenu();
  }

  /** Several ticks at once send only their last packet: it repeats the others, and a burst would mislead the clock estimate. */
  private advance(client: NetClient, count: number): void {
    const batch = this.batch = { last: null as ClientPacket | null };
    this.ticks += count;
    while (count-- > 0) client.advance();
    this.batch = null;
    if (batch.last) this.sendPacket(batch.last);
  }
  private begin({ match, side, seat }: Extract<LobbyMessage, { type: 'start' }>): void {
    const character = this.state.room?.players.find(p => seat ? p.seat === seat : p.side === side)?.character;
    const client = this.client = new NetClient({ match, side, seat, character,
      send: packet => { if (this.batch) this.batch.last = packet; else this.sendPacket(packet); } });
    if (this.menuOpen) client.openMenu();
    this.fresh = true;
    this.halt();
    const go = this.go = () => {
      if (this.go !== go) return;
      this.go = null; this.running = true;
      this.begun = this.pumpedAt = this.now(); this.ticks = 0; this.silence = 0;
      // The first packet tells the server that this player is ready.
      this.advance(client, netConfig.client.sendEveryTicks);
      this.begun -= this.ticks * TICK_MS;
      this.beat();
    };
    this.patch({ status: 'room', side, away: null, startNo: this.state.startNo + 1 });
    const { room } = this.state;
    if (this.options.prepare && room) this.prepare(room, side); else go();
  }
  /** Get the court ready, then tell the server or start the clock of the waiting client. */
  private prepare(room: RoomState, side: Side): void {
    const no = ++this.loadNo, { prepare } = this.options;
    const done = (ok: boolean) => {
      if (no !== this.loadNo) return;
      this.patch({ load: ok ? 'idle' : 'failed' });
      if (room.state === 'loading') this.send({ type: 'loaded', ok, rev: room.rev! });
      else if (ok) this.go?.();
    };
    if (!prepare) return done(true);
    this.patch({ load: 'busy' });
    prepare(room, side).then(ok => done(ok !== false), () => done(false));
  }
  private beat(): void {
    this.stopPump();
    this.stopPump = this.later(onlineConfig.pumpMs, () => { if (this.running) { this.beat(); this.pump(); } });
  }
  private halt(): void { this.running = false; this.go = null; this.stopPump(); }

  // --- connection ---

  private ask(wish: Wish): void {
    if (this.state.room || this.state.busy || this.state.offer || this.state.status === 'queued') return;
    this.wish = wish; this.asked = false; this.result = null;
    this.patch({ busy: true, problem: null, ended: null });
    if (this.ready) this.askNow(wish); else this.connect();
  }
  private askNow(wish: Wish): void { this.asked = true; this.send(wish); this.expect(); }
  /** Drop the connection unless an answer comes in time. */
  private expect(): void { this.stopGuard(); this.stopGuard = this.later(onlineConfig.answerMs, () => this.lost()); }

  private async dial(refused: string | null): Promise<void> {
    this.hangUp();
    const turn = this.turn, current = () => turn === this.turn;
    this.refusal = null;
    this.expect();
    let token: string | null;
    try { token = await this.options.token(refused); } catch { if (current()) this.lost(); return; }
    if (!current()) return;
    if (!token) return this.fail('signed-out');
    if (token === refused) return this.fail('auth');
    let socket: SocketLike;
    try { socket = (this.options.open ?? (url => new WebSocket(url) as SocketLike))(this.options.url); } catch { return this.lost(); }
    this.socket = socket;
    socket.onopen = () => { if (current()) this.send({ type: 'hello', v: LOBBY_VERSION, token, ...(this.wish && !this.asked && { fresh: true }) }); };
    socket.onmessage = ({ data }: { data: unknown }) => { if (current()) this.read(data); };
    socket.onclose = ({ code }: { code: number }) => { if (current()) this.closed(code, token); };
    // An error is always followed by a close.
    socket.onerror = () => {};
  }
  /** Forget the current connection; nothing it still says will be heard. */
  private hangUp(code?: number): void {
    this.turn++;
    this.stopRetry?.(); this.stopRetry = null; this.stopGuard(); this.halt(); this.invited(null);
    const { socket } = this;
    this.socket = null; this.ready = false; this.leaving = false;
    try { socket?.close(code); } catch { /* It never opened. */ }
  }
  private closed(code: number, token: string): void {
    const { status, room } = this.state;
    switch (code) {
      case 4000: return this.fail('version');
      case 4003: return this.fail('replaced');
      case 4005: return this.fail('busy');
      case 1003: case 1008: case 1009: return this.fail('policy');
      case 4001:
        if (this.renewed) return this.fail('auth');
        this.renewed = true;
        return void this.dial(token);
      case 4002:
        if (this.refusal === 'online-off') return this.fail('online-off');
        if (status !== 'reconnecting' && !room) return this.fail(this.refusal === 'server-full' ? 'server-full' : 'auth-unavailable');
        return this.lost();
      default: return this.lost();
    }
  }
  /** The connection is gone for a reason that may pass. */
  private lost(): void {
    this.hangUp();
    const { status, room } = this.state, now = this.now();
    if (status === 'lobby' && !this.wish) return this.empty({ status: 'idle', service: [] });
    if (status !== 'connecting' && status !== 'reconnecting') {
      this.attempt = 0; this.renewed = false;
      this.deadline = now + (room ? onlineConfig.graceMs[room.state] : onlineConfig.connectMs);
      this.loadNo++;
      this.patch({ status: 'reconnecting', away: null, offer: null, load: 'idle' });
    }
    if (now >= this.deadline) return this.fail('lost');
    const wait = Math.min(onlineConfig.retryMs * 2 ** this.attempt++, onlineConfig.maxRetryMs, this.deadline - now);
    this.stopRetry = this.later(wait, () => void this.dial(null));
  }
  private fail(problem: OnlineProblem): void {
    const seat = this.remembered();
    this.hangUp();
    this.empty({ status: 'failed', problem });
    // The seat may still be there when the network returns.
    if (seat && problem === 'lost') this.remember(true);
  }
  /** The network or the page is back: do not sit out a long wait. */
  private wake(): void {
    const { status, problem } = this.state;
    if (status === 'failed' && problem === 'lost' && this.remembered()) this.connect();
    else if (this.stopRetry) void this.dial(null);
    this.pump();
  }

  // --- messages ---

  private read(data: unknown): void {
    let m: LobbyMessage | null = null;
    try { if (typeof data === 'string') m = JSON.parse(data); } catch { /* Not ours. */ }
    if (!m || typeof m !== 'object') return;
    this.silence = 0;
    this.pump();
    if (this.leaving && m.type !== 'closed' && m.type !== 'error') return;
    switch (m.type) {
      case 'welcome': return this.welcome(m);
      case 'queued': {
        const { search = { format: 'singles', ms: 0 } } = m;
        this.stopGuard(); this.asked = false; this.queuedAt = this.now() - search.ms;
        return this.patch({ status: 'queued', search, busy: false });
      }
      case 'offer':
        this.stopGuard();
        this.offerUntil = this.now() + m.offer.ms;
        return this.patch({ status: 'offered', offer: m.offer, busy: false, problem: null, ended: null });
      case 'offer-closed': {
        if (!this.state.offer) return;
        const { room } = this.state, ended: OnlineEnd = { reason: m.reason === 'declined' ? 'declined' : 'unanswered', mine: m.mine, room: null, ...(m.again && { again: true }) };
        // How the search goes on, or what became of the party's room, follows at once.
        if (room) return this.patch({ status: 'room', offer: null, ended });
        if (m.again) { this.wish ??= this.searched; return this.patch({ status: 'queued', offer: null, ended }); }
        this.wish = null;
        return this.empty({ status: 'lobby', ended });
      }
      case 'invite': this.codes.add(m.code); return this.invited(m.code);
      case 'result': return this.concluded(m.result);
      case 'chat': {
        const from = this.state.room?.players.find(p => p.id === m.from);
        if (!from || this.heard.has(m.id)) return;
        this.heard.add(m.id);
        if (this.heard.size > onlineConfig.chatMemory) this.heard.delete(this.heard.values().next().value!);
        if (this.state.muted.includes(from.id)) return;
        const { type: _, ...said } = m;
        return this.tell({ ...said, name: from.name, mine: from.id === this.state.user?.id });
      }
      case 'chat-refused': return this.tell({ refused: m.waitMs });
      case 'room': return this.room(m.room);
      case 'start': return this.begin(m);
      case 'snapshot':
        // The match did not wait any longer.
        this.go?.();
        this.client?.receive(m.snapshot);
        // A new client cannot tell how old these are; they were played before.
        if (this.fresh && this.client?.latest) { this.fresh = false; this.client.effects.length = 0; }
        return;
      case 'closed': return this.end(m);
      case 'error': return this.refused(m.code);
    }
  }
  private welcome({ user, seated, off = [] }: Extract<LobbyMessage, { type: 'welcome' }>): void {
    this.stopGuard();
    this.ready = true; this.attempt = 0; this.renewed = false;
    const { room } = this.state, gone = !seated && (room !== null || this.remembered());
    this.checks++;
    this.state = { ...this.state, user, service: off };
    const { wish } = this;
    this.reseated = Boolean(seated);
    if (seated) { this.expect(); return this.patch({ problem: null }); }
    this.empty({ status: 'lobby', busy: wish !== null, problem: null, ...(gone && !wish && { ended: { reason: 'gone', mine: null, room } }) });
    if (wish) this.askNow(wish);
  }
  private room(room: RoomState): void {
    const { room: before, user, matchNo } = this.state;
    const { side = null, seat = null } = room.players.find(p => p.id === user?.id) ?? {};
    const away = room.state === 'playing' ? room.players.filter(p => !p.connected).sort((a, b) => (a.graceMs ?? 0) - (b.graceMs ?? 0))[0] : undefined;
    const next = room.state === 'playing' && (before?.state !== 'playing' || before.code !== room.code);
    const { wish, reseated } = this, load = room.state === 'loading' && (before?.state !== 'loading' || before.rev !== room.rev || reseated);
    this.stopGuard();
    this.reseated = false;
    if (reseated && wish && !this.asked && room.state !== 'playing' && !(wish.type === 'join' && wish.code === room.code)) {
      // A room forgotten elsewhere must not swallow a new invite; only a running match may.
      this.leaving = true; this.send({ type: 'leave' });
      this.empty({ status: 'lobby', busy: true, problem: null });
      return this.askNow(wish);
    }
    if (before?.code !== room.code) this.codes.clear();
    if (wish?.type === 'join' && INVITE_CODE.test(wish.code)) this.codes.add(wish.code);
    this.wish = null;
    if (room.state !== 'waiting') this.invited(null);
    if (room.state !== 'loading' && before?.state === 'loading') this.loadNo++;
    // Its record was shown with the room; what comes later has nothing to do with it.
    if (room.state === 'waiting' || room.state === 'loading') this.result = null;
    if (next || room.state === 'waiting') { this.client = null; this.last = null; }
    if (room.state !== 'playing' || away) this.halt();
    if (away) this.awayUntil = this.now() + (away.graceMs ?? 0);
    this.remember(true);
    const { search = null } = room, offer = search && this.state.offer;
    if (search) this.queuedAt = this.now() - search.ms;
    this.patch({ status: offer ? 'offered' : 'room', room, side, seat, away: away?.side ?? null, offer, search, busy: false, problem: null, ended: search && this.state.ended, matchNo: matchNo + (next ? 1 : 0),
      ...((room.state === 'waiting' || room.state === 'over') && { load: 'idle' }) });
    if (load && side) this.prepare(room, side);
  }
  private end({ reason, side }: Closed): void {
    if (this.leaving) { this.leaving = false; return; }
    const { room, side: own, status } = this.state;
    // Also the answer to a `leave` that crossed the end of the room.
    if (!room && status !== 'queued' && status !== 'offered') return;
    // A page reloaded after the match knows its result only from the room.
    const result = this.result ?? (room?.state === 'over' ? room.result?.record : undefined);
    this.wish = null;
    this.empty({ status: 'lobby', ended: { reason, mine: side ? side === own : null, room, ...(result && { result }) } });
    this.result = null;
  }
  /** Comes before the `closed` of a match that stopped, and right after the welcome for one that ended meanwhile. */
  private concluded(result: MatchResult): void {
    const { ended, room } = this.state;
    if (ended?.reason === 'gone') this.patch({ ended: { ...ended, result } }); else if (room) this.result = result;
  }
  private invited(code: string | null): void {
    const waiting = this.inviting;
    this.inviting = [];
    for (const answer of waiting) answer(code);
  }
  private tell(event: ChatEvent): void {
    for (const listener of [...this.chatters]) listener(event);
  }
  private refused(code: LobbyErrorCode): void {
    this.refusal = code;
    // Before the welcome the close code that follows decides.
    if (!this.ready || this.leaving || code === 'replaced') return;
    this.stopGuard(); this.invited(null);
    this.wish = null;
    const { room, offer } = this.state;
    this.patch(room ? { status: offer ? 'offered' : 'room', busy: false, problem: code } : { status: 'lobby', busy: false, problem: code, offer: null, search: null });
  }

  // --- plumbing ---

  /** No room any more. */
  private empty(change: Partial<OnlineState>): void {
    this.halt();
    this.client = null; this.last = null; this.menuOpen = false;
    this.loadNo++; this.codes.clear(); this.invited(null);
    this.remember(false);
    this.patch({ room: null, side: null, seat: null, away: null, offer: null, search: null, load: 'idle', busy: false, ...change });
  }
  private patch(change: Partial<OnlineState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of [...this.listeners]) listener(this.state);
  }
  private send(message: LobbyRequest): void { if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(message)); }
  private remembered(): boolean { try { return this.options.memory?.getItem(SEAT_KEY) === '1'; } catch { return false; } }
  private remember(seat: boolean): void {
    try { if (seat) this.options.memory?.setItem(SEAT_KEY, '1'); else this.options.memory?.removeItem(SEAT_KEY); } catch { /* Storage is blocked. */ }
  }
}

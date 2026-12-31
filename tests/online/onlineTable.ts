import modelUrl from '../../public/models/athlete.glb?url&inline';
import type { Group } from 'three';
import { mulberry32 } from '../../src/core/rng';
import { AutoPlayer } from '../../prototypes/match-server/AutoPlayer';
import { Lobby, type Client, type LobbyOptions } from '../../server/Lobby';
import type { LobbyConfig } from '../../server/LobbyConfig';
import { MatchRoom } from '../../server/MatchRoom';
import type { CharacterId, SeatId, Side } from '../../src/game/types';
import type { Difficulty } from '../../src/game/GameConfig';
import type { LobbyMessage, RoomState } from '../../src/net/LobbyProtocol';
import type { MatchResult } from '../../src/net/MatchResult';
import type { NetClient } from '../../src/net/NetClient';
import { netConfig } from '../../src/net/NetConfig';
import { NetworkSim, type NetworkProfile } from '../../src/net/NetworkSim';
import { OnlineSession, type ChatEvent, type SocketLike } from '../../src/online/OnlineSession';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';

export const SEED = 42, TICK_MS = 1000 / netConfig.tickRate, SIDES = ['near', 'far'] as const;
export const PERFECT: NetworkProfile = { rttMs: 0, jitterMs: 0, lossPercent: 0 };
/** Let promises that are already settled run their callbacks. */
export const flush = async () => { for (let n = 0; n < 8; n++) await Promise.resolve(); };
// Loaded before any test, as server/main.ts does before it opens: unpacking takes real time, which the virtual clock does not wait for.
const template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
export const athlete = async (): Promise<Group> => template;

/** `datagram`: play packets may be lost, doubled or overtaken. `stream`: like the real WebSocket, a loss only holds everything behind it back. */
export type LinkMode = 'datagram' | 'stream';
/** One direction of a connection. Lobby messages are never lost: without them there is no match to measure. */
class Link {
  private readonly packets: NetworkSim<string>;
  private readonly rng: () => number;
  private queue: { at: number; text: string }[] = [];
  private last = 0;
  bytes = 0; delayed = 0;
  constructor(public profile: NetworkProfile, seed: number, private readonly mode: LinkMode) { this.packets = new NetworkSim(profile, seed); this.rng = mulberry32(seed + 1000); }
  send(now: number, text: string): void {
    this.bytes += text.length;
    const { rttMs, jitterMs, lossPercent } = this.profile, play = text.startsWith('{"type":"input"') || text.startsWith('{"type":"snapshot"');
    this.packets.profile = this.profile;
    if (play && this.mode === 'datagram') { this.packets.send(now, text); return; }
    const lost = this.rng() * 100 < lossPercent;
    if (lost) this.delayed++;
    // Sent again one round trip later; whatever follows waits for it.
    this.last = Math.max(this.last, now + (rttMs + (this.rng() * 2 - 1) * jitterMs) / 2 + (lost ? rttMs : 0));
    this.queue.push({ at: this.last, text });
  }
  poll(now: number): string[] {
    const due = [...this.queue.filter(m => m.at <= now).map(m => m.text), ...this.packets.poll(now)];
    this.queue = this.queue.filter(m => m.at > now);
    return due;
  }
}

/** A socket between a session and the lobby, across two links. */
class Wire implements SocketLike {
  bufferedAmount = 0; readyState = 0;
  onopen: ((event: never) => void) | null = null; onmessage: ((event: never) => void) | null = null;
  onclose: ((event: never) => void) | null = null; onerror: ((event: never) => void) | null = null;
  readonly up: Link; readonly down: Link;
  client: Client | null = null;
  /** Closing by either end, told to the other one after what was sent before it. */
  private ends: { at: number; run: () => void }[] = [];
  constructor(readonly table: OnlineTable, readonly seat: Seat, profile: NetworkProfile, mode: LinkMode, seed: number) {
    this.up = new Link(profile, seed, mode); this.down = new Link(profile, seed + 10, mode);
  }
  send(text: string) { this.seat.sent.push(text); this.up.send(this.table.now, text); }
  close() { if (this.readyState === 3) return; this.readyState = 3; this.ends.push({ at: this.table.now, run: () => this.gone() }); }
  /** The network fails without either end being told by the other. */
  cut() { if (this.readyState === 3) return; this.readyState = 3; this.gone(); this.onclose?.({ code: 1006 } as never); }
  private gone() { if (this.client) this.table.lobby.drop(this.client); }
  move() {
    const { now, lobby } = this.table;
    if (this.readyState === 0 && this.seat.online) {
      this.readyState = 1;
      const { seat } = this;
      this.client = lobby.open({ send: text => this.down.send(this.table.now, text), get buffered() { return 0; }, get pingMs() { return seat.ping; },
        close: code => { this.ends.push({ at: this.table.now + 1, run: () => { if (this.readyState !== 3) { this.readyState = 3; this.onclose?.({ code } as never); } } }); } });
      this.onopen?.({} as never);
    }
    for (const text of this.up.poll(now)) if (this.client) lobby.receive(this.client, text);
    for (const text of this.down.poll(now)) {
      if (this.readyState !== 1) continue;
      if (this.seat.held && text.startsWith('{"type":"snapshot"')) { this.seat.held.push(text); continue; }
      this.seat.got.push(JSON.parse(text)); this.onmessage?.({ data: text } as never);
    }
    const due = this.ends.filter(e => e.at <= now);
    this.ends = this.ends.filter(e => e.at > now);
    for (const e of due) e.run();
  }
  deliver(text: string) { this.onmessage?.({ data: text } as never); }
}

/** One member at one screen: the game's own OnlineSession, and a player that can play by itself. */
export class Seat {
  readonly session: OnlineSession;
  readonly wires: Wire[] = [];
  readonly got: LobbyMessage[] = [];
  readonly sent: string[] = [];
  /** Set to keep snapshots back; `release` delivers them. */
  held: string[] | null = null;
  online = true;
  auto = true;
  /** What the server measures for this player; null is not known. */
  ping: number | null = null;
  /** Rallies as this screen was told, over all NetClients of the match. */
  readonly clients: NetClient[] = [];
  private bot: { client: NetClient; player: AutoPlayer } | null = null;
  readonly heard: ChatEvent[] = [];
  readonly memory = new Map<string, string>();
  constructor(readonly table: OnlineTable, readonly id: number, readonly prepare?: (room: RoomState, side: Side) => Promise<boolean>, memory?: Map<string, string>) {
    if (memory) this.memory = memory;
    this.session = new OnlineSession({
      url: 'wss://jbam.test/badminton/ws', token: async () => 'user-' + id, now: () => table.now, ...(prepare && { prepare }),
      later: (ms, run) => { const t = { at: table.now + ms, run }; table.timers.add(t); return () => table.timers.delete(t); },
      open: () => { const w = new Wire(table, this, table.profile, table.mode, SEED + id * 100 + this.wires.length); this.wires.push(w); return w; },
      memory: { getItem: k => this.memory.get(k) ?? null, setItem: (k, v) => void this.memory.set(k, v), removeItem: k => void this.memory.delete(k) },
    });
    this.session.onChat(event => this.heard.push(event));
    table.seats.push(this);
  }
  get state() { return this.session.state; }
  get room(): RoomState | null { return this.session.state.room; }
  get wire(): Wire { return this.wires.at(-1)!; }
  of<T extends LobbyMessage['type']>(type: T) { return this.got.filter(m => m.type === type) as Extract<LobbyMessage, { type: T }>[]; }
  /** Lose the network until `online` is set again. */
  lose() { this.online = false; this.wire.cut(); }
  release() { const texts = this.held ?? []; this.held = null; for (const text of texts) this.wire.deliver(text); }
  think() {
    const { client } = this.session, { side, seat, room } = this.state;
    if (!client || !side) return;
    if (client !== this.bot?.client) { this.bot = { client, player: room?.format === 'doubles' ? new AutoPlayer(client, side, this.table.botSeed + this.id, seat!)
      : new AutoPlayer(client, side, this.table.botSeed + (side === 'near' ? 0 : 1)) }; this.clients.push(client); }
    if (this.auto) this.bot.player.think();
  }
}

/** The real lobby, simulation and client sessions on one virtual clock. Only sockets, timers and Jbam are stand-ins. */
export class OnlineTable {
  now = 1000;
  readonly timers = new Set<{ at: number; run: () => void }>();
  readonly seats: Seat[] = [];
  readonly matches: MatchRoom[] = [];
  readonly records: MatchResult[] = [];
  readonly logged: [string, Record<string, unknown>][] = [];
  lobby: Lobby;
  profile: NetworkProfile = PERFECT;
  mode: LinkMode = 'datagram';
  /** What the self-playing seats like to do; the match itself always uses SEED. */
  botSeed = SEED;
  private due = 0;
  constructor(limits: Partial<LobbyConfig> = {}, options: Partial<LobbyOptions> = {}) {
    this.lobby = new Lobby({ now: () => this.now, limits, date: () => Date.UTC(2026, 11, 24) + this.now, record: result => { this.records.push(result); }, log: (event, detail) => this.logged.push([event, detail]),
      authenticate: async token => ({ user: { id: Number(token.slice(5)), name: 'Tên ' + token.slice(5), avatar: null } }),
      createMatch: async setup => { const m = await MatchRoom.create(await athlete(), { ...setup, seed: SEED }); this.matches.push(m); return m; }, ...options });
  }
  get match(): MatchRoom { return this.matches.at(-1)!; }
  /** One 1/120 s of the whole world. */
  step(before?: () => void) {
    this.now += TICK_MS;
    for (const seat of this.seats) for (const wire of seat.wires) wire.move();
    for (const t of [...this.timers].filter(t => t.at <= this.now).sort((a, b) => a.at - b.at)) if (this.timers.delete(t)) t.run();
    before?.();
    for (const seat of this.seats) { seat.think(); seat.session.pump(); }
    if (this.now >= this.due) this.due = this.now + this.lobby.tick();
  }
  async run(seconds: number, before?: () => void) { for (let n = Math.round(seconds * netConfig.tickRate); n > 0; n--) { this.step(before); await flush(); } }
  async until(done: () => boolean, limitSeconds: number, before?: () => void) {
    for (let n = 0; n < limitSeconds * netConfig.tickRate; n++) { if (done()) return; this.step(before); await flush(); }
    throw new Error(`Not reached in ${limitSeconds} s: ${JSON.stringify(this.seats.map(s => [s.id, s.state.status, s.state.problem, s.state.room?.state]))}`);
  }
}

/** Two members in one waiting room, `a` its host. */
export async function waitingRoom(table: OnlineTable, points: 11 | 21 = 11, prepare?: Seat['prepare']) {
  const a = new Seat(table, 1), b = new Seat(table, 2, prepare);
  a.session.create({ points, court: 'jerry-outdoor', character: 'kai' });
  await table.until(() => a.room !== null, 5);
  b.session.join(a.room!.code, 'mai');
  await table.until(() => a.room!.players.length === 2 && b.room !== null, 5);
  return { a, b };
}
/** Two members in one private match, both clients playing. */
export async function privateMatch(table: OnlineTable, points: 11 | 21 = 11) {
  const { a, b } = await waitingRoom(table, points);
  a.session.setReady(true); b.session.setReady(true);
  await table.until(() => Boolean(a.session.client?.latest && b.session.client?.latest), 10);
  return { a, b, match: table.match };
}

/** `people` members in one doubles waiting room, member 1 its host, in seats s1, s2, …; the host fills the rest with bots unless told not to. */
export async function doublesRoom(table: OnlineTable, people: number, { bots = true, difficulty = 'normal' as Difficulty, prepare = undefined as Seat['prepare'], characters = ['kai', 'mai', 'jerry', 'bona'] as CharacterId[] } = {}) {
  const seats = Array.from({ length: people }, (_, n) => new Seat(table, n + 1, prepare)), [host, ...guests] = seats;
  host.session.create({ format: 'doubles', points: 11, court: 'jerry-outdoor', character: characters[0] });
  await table.until(() => host.room !== null, 5);
  for (const [n, guest] of guests.entries()) {
    guest.session.join(host.room!.code, characters[n + 1]);
    await table.until(() => guest.room !== null, 5);
  }
  if (bots) for (const seat of (['s1', 's2', 's3', 's4'] as SeatId[]).slice(people)) host.session.setBot(seat, difficulty);
  await table.run(.1);
  return seats;
}
/** The same people playing. */
export async function doublesMatch(table: OnlineTable, people: number, options: Parameters<typeof doublesRoom>[2] = {}) {
  const seats = await doublesRoom(table, people, options);
  for (const seat of seats) seat.session.setReady(true);
  await table.until(() => seats.every(s => s.session.client?.latest), 10);
  return { seats, match: table.match };
}

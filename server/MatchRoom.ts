import type { Group } from 'three';
import type { TeamCall } from '../src/ai/DoublesTactics';
import type { BotStrength } from '../src/ai/Difficulty';
import type { Difficulty } from '../src/game/GameConfig';
import { MatchRoster } from '../src/game/MatchRoster';
import type { CourtVisualId } from '../src/court/CourtRegistry';
import type { CharacterId, PlayerIntent, SeatId, Side } from '../src/game/types';
import { seatSide } from '../src/net/LobbyProtocol';
import { netConfig } from '../src/net/NetConfig';
import { encodeMotion, encodeStroke } from '../src/net/FigureWire';
import {
  BUTTON, CommandTimeline, encodePlayer, neutralInput, parsePacket, PROTOCOL_VERSION, toIntent, type BodyWire, type MatchEvent, type PlayerKey, type Snapshot,
} from '../src/net/Protocol';
import { ReplayRecorder } from '../src/replay/ReplayRecorder';
import { HeadlessDoubles } from '../src/simulation/HeadlessDoubles';
import { HeadlessSingles } from '../src/simulation/HeadlessSingles';
import { oneClickServe } from '../src/shots/OneClickServe';

/** Why a packet or command was not used. `rally`: a stroke meant for a rally that is over. `turn`: one while this seat may neither serve nor play. */
export type Rejection = 'seat' | 'malformed' | 'match' | 'rate' | 'queue' | 'gap' | 'order' | 'future' | 'duplicate' | 'rally' | 'turn';
export interface Outgoing { side: Side; /** Doubles only. */ seat?: SeatId; snapshot: Snapshot }
/** One seat of a doubles match; the server plays those with a strength in `bot`. */
export interface DoublesPlayer { readonly id: SeatId; readonly character: CharacterId; readonly name: string; readonly bot?: BotStrength }
type EventBody = MatchEvent extends infer E ? E extends MatchEvent ? Omit<E, 'id' | 'tick'> : never : never;

interface Seat {
  readonly key: PlayerKey; readonly side: Side;
  timeline: CommandTimeline;
  received: number; lastTick: number; lastPacketAt: number; seenEvent: number;
  commandBudget: number; packetBudget: number;
  echoes: [number, number][];
  /** Match id this seat's client uses; a new one shuts out packets from the client it replaced. */
  match: string;
  /** Events numbered for this client: 1, 2, 3… */
  events: MatchEvent[];
  /** Let go of a stroke the previous client was holding. */
  cancel: boolean;
  /** Ticks this seat has held the shuttle to serve. */
  holding: number;
}
export interface MatchRoomOptions {
  id: string;
  seed: number;
  points?: 11 | 21;
  /** Decides the motion style (and racket hand) only; every character uses the same skeleton. */
  characters?: Readonly<Record<Side, CharacterId>>;
  /** Only for the recording. */
  court?: CourtVisualId;
  names?: Readonly<Record<Side, string>>;
  /** Singles: the sides the server plays, and how well. */
  bots?: Readonly<Partial<Record<Side, BotStrength>>>;
  /** All four seats of a doubles match, in place of `characters` and `names`. */
  doubles?: readonly DoublesPlayer[];
  /** Help all people get, named after the difficulty that has it. */
  aimAssist?: Difficulty;
}
const STROKES = BUTTON.powerPressed | BUTTON.softPressed | BUTTON.smashPressed;
const centi = (n: number): number => Math.round(n * 100) / 100 || 0;
const round = (v: { toArray(): number[] }): number[] => v.toArray().map(n => Math.round(n * 1e5) / 1e5);

/**
 * The authority for one match: clock, shuttle, contacts, service and score. It has no sockets or
 * timers; the caller delivers packets, calls step() at 120 Hz and sends what it returns.
 * Players are named by side in singles and by seat in doubles.
 */
export class MatchRoom {
  tick = 0;
  /** Everything that happened, in order. */
  readonly log: MatchEvent[] = [];
  readonly rejected: Partial<Record<Rejection, number>> = {};
  private rally = 0;
  private placement = 0;
  private urgent = false;
  private joins = 0;
  /** Seats played by people. */
  private readonly seats: Partial<Record<PlayerKey, Seat>> = {};
  /** Set in doubles. */
  readonly doubles: HeadlessDoubles | null;

  private readonly recorder: ReplayRecorder;

  private constructor(readonly id: string, private readonly game: HeadlessSingles | HeadlessDoubles, { seed, points = 11, court = 'jerry-outdoor' }: MatchRoomOptions, roster: MatchRoster) {
    this.doubles = game instanceof HeadlessDoubles ? game : null;
    const seat = (key: PlayerKey, side: Side): Seat => ({
      key, side, timeline: new CommandTimeline([], neutralInput(side === 'near' ? 0 : Math.PI)),
      received: 0, lastTick: 0, lastPacketAt: 0, seenEvent: 0,
      commandBudget: netConfig.server.commandBurst, packetBudget: netConfig.server.packetBurst, echoes: [],
      match: id, events: [], cancel: false, holding: 0,
    });
    for (const s of roster.seats) if (s.inputSource !== 'bot') { const key = this.doubles ? s.id : s.side; this.seats[key] = seat(key, s.side); }
    const { events, flow: { rules } } = game;
    events.on('serveReady', () => { this.placement++; this.urgent = true; });
    events.on('shuttleHit', e => this.record({ type: 'hit', owner: e.owner, ...(this.doubles && e.seatId && { seat: e.seatId }), shot: e.shot, grade: e.grade,
      pos: e.pos.toArray().map(centi), speed: Math.round(e.speed * 10) / 10, ms: Math.round(e.errorMs) }));
    events.on('shuttleNet', () => this.record({ type: 'net' }));
    events.on('rallyEnded', ({ result }) => {
      this.record({ type: 'rally', rally: ++this.rally, winner: result.winner, call: result.call, score: { ...rules.score }, server: rules.server,
        ...(result.fault && { fault: result.fault }), ...(result.pos && { at: [centi(result.pos.x), centi(result.pos.z)] }) });
    });
    events.on('gameOver', ({ winner }) => this.record({ type: 'over', winner, score: { ...rules.score } }));
    this.recorder = new ReplayRecorder({ match: id, points, court, tickRate: netConfig.tickRate, seed,
      seats: roster.seats.map(s => ({ id: s.id, team: s.teamId, side: s.side, character: s.characterId, name: s.displayName })) }, {
      events, flow: game.flow, shuttle: game.shuttle, serverSeat: () => this.doubles?.rules.serverSeat() ?? (rules.server === 'near' ? 's1' : 's2'),
      seats: roster.seats.map(s => ({ id: s.id, ...this.body(this.doubles ? s.id : s.side) })) });
  }

  /** The simulation; `players` and `figures` exist in singles only, see `doubles`. */
  get match(): HeadlessSingles { return this.game as HeadlessSingles; }

  /** Build the shared headless match with its remote seats and enter the first service. */
  static async create(template: Group, options: MatchRoomOptions): Promise<MatchRoom> {
    const { seed, points = 11, doubles, aimAssist: difficulty = 'normal' } = options;
    if (doubles) {
      const roster = new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: doubles.map(p => {
        const side = seatSide('doubles', p.id);
        return { id: p.id, teamId: side === 'near' ? 'A' : 'B', side, characterId: p.character, displayName: p.name, inputSource: p.bot ? 'bot' : 'remote' };
      }) });
      const room = new MatchRoom(options.id, await HeadlessDoubles.create(template, { seed, points, difficulty, roster, characterMotion: true,
        difficulties: Object.fromEntries(doubles.map(p => [p.id, p.bot])), firstServer: 's1', firstReceiver: 's3' }), options, roster);
      room.game.start();
      return room;
    }
    const { near, far } = options.characters ?? { near: 'kai', far: 'mai' }, names = options.names ?? { near: 'A', far: 'B' }, { bots = {} } = options;
    const roster = new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: [
      { id: 's1', teamId: 'A', side: 'near', characterId: near, displayName: names.near, inputSource: bots.near ? 'bot' : 'remote' },
      { id: 's2', teamId: 'B', side: 'far', characterId: far, displayName: names.far, inputSource: bots.far ? 'bot' : 'remote' },
    ] });
    const room = new MatchRoom(options.id, await HeadlessSingles.create(template,
      { seed, points, difficulty, roster, bots }), options, roster);
    room.game.start();
    return room;
  }

  /** All players have received every event of a finished match. */
  get settled(): boolean {
    return this.game.stage === 'result' && this.people.every(s => s.seenEvent === s.events.length);
  }

  /** The side that has won by the score, from the deciding point on; `winner` follows when the result is announced. */
  get decided(): Side | null { return this.game.flow.rules.winner(); }

  /** The winning side once the match has ended. */
  get winner(): Side | null {
    const last = this.log.at(-1);
    return last?.type === 'over' ? last.winner : null;
  }

  /** Performance so far, for the result record. */
  get stats(): { longestRally: number; smashKmh: Partial<Record<PlayerKey, number>>; seconds: number } {
    const { flow } = this.game, smash = (id: SeatId) => Math.round(flow.fastestSmashForSeat(id));
    return { longestRally: flow.stats.longestRally, seconds: Math.round(this.tick / netConfig.tickRate),
      smashKmh: this.doubles ? { s1: smash('s1'), s2: smash('s2'), s3: smash('s3'), s4: smash('s4') } : { near: smash('s1'), far: smash('s2') } };
  }

  /** The recording as JSON, for a match that goes no further; empty when no point was played. */
  replay(): string {
    // A point is told one tick after the score has it.
    this.game.events.flush();
    return this.rally ? this.recorder.text() : '';
  }

  /** Points of each side now. */
  get score(): Record<Side, number> { return { ...this.game.flow.rules.score }; }

  /** A doubles call from a person: directs a bot partner until the rally ends; false when it changes nothing. */
  call(key: PlayerKey, call: TeamCall): boolean { return Boolean(this.doubles && this.seats[key] && this.doubles.tactics.call(key as SeatId, call)); }

  /**
   * Give a seat to a client that starts from nothing (sequence numbers from 1, no events seen) and
   * return the match id it must use. The body, shuttle and score stay as they are.
   */
  rejoin(key: PlayerKey): string {
    const seat = this.seats[key]!, { commandBurst, packetBurst } = netConfig.server;
    Object.assign(seat, {
      timeline: new CommandTimeline([], neutralInput(this.body(key).player.facingYaw)),
      received: 0, lastTick: 0, lastPacketAt: this.tick, seenEvent: 0,
      commandBudget: commandBurst, packetBudget: packetBurst, echoes: [],
      match: `${this.id}.${++this.joins}`, cancel: this.tick > 0, holding: 0,
      // Past hits and net touches no longer matter to a new client; the course of the score does.
      events: this.log.filter(e => e.type === 'rally' || e.type === 'over').map((e, n) => ({ ...e, id: n + 1 })),
    });
    this.urgent = true;
    return seat.match;
  }

  /** Last command applied for a seat, and how many are still waiting. */
  commandState(key: PlayerKey): { ack: number; waiting: number } {
    const { ack, pending } = this.seats[key]!.timeline;
    return { ack, waiting: pending.length };
  }

  /** Take one untrusted packet. `key` must come from the connection, never from the packet. */
  receive(key: PlayerKey | undefined, raw: unknown): void {
    const seat = key && this.seats[key];
    if (!seat) return this.reject('seat');
    if (seat.packetBudget < 1) return this.reject('rate');
    seat.packetBudget--;
    const packet = parsePacket(raw), limits = netConfig.server;
    if (!packet) return this.reject('malformed');
    if (packet.match !== seat.match) return this.reject('match');
    seat.lastPacketAt = this.tick;
    seat.seenEvent = Math.max(seat.seenEvent, Math.min(packet.event, seat.events.length));
    seat.echoes.push([packet.id, this.tick]);
    if (seat.echoes.length > limits.echoesPerSnapshot) seat.echoes.shift();
    const { pending } = seat.timeline;
    for (const c of packet.commands) {
      if (c.seq <= seat.received) { this.reject('duplicate'); continue; }
      // Anything refused below stays unacknowledged, so an honest client sends it again.
      if (c.seq !== seat.received + 1) return this.reject('gap');
      if (c.tick < seat.lastTick) return this.reject('order');
      if (c.tick > this.tick + limits.maxLeadTicks) return this.reject('future');
      if (pending.length >= limits.maxPendingCommands) return this.reject('queue');
      if (seat.commandBudget < 1) return this.reject('rate');
      seat.commandBudget--;
      seat.received = c.seq; seat.lastTick = c.tick;
      pending.push(c);
    }
  }

  /** Advance the match by one fixed step and return the snapshots due now. */
  step(): Outgoing[] {
    this.tick++;
    const inputs: Partial<Record<PlayerKey, PlayerIntent>> = {};
    for (const seat of this.people) inputs[seat.key] = this.intent(seat);
    this.game.step(1 / netConfig.tickRate, inputs);
    this.recorder.step();
    if (!this.urgent && this.tick % netConfig.snapshotEveryTicks) return [];
    this.urgent = false;
    return this.people.map(seat => ({ side: seat.side, ...(this.doubles && { seat: seat.key as SeatId }), snapshot: this.snapshot(seat) }));
  }

  private get people(): Seat[] { return Object.values(this.seats); }
  private body(key: PlayerKey) {
    if (this.doubles) return this.doubles.seat(key as SeatId);
    const { players, figures } = this.match;
    return { player: players[key as Side], figure: figures[key as Side] };
  }
  /** Whether this seat, and in doubles not only its team, serves now. */
  private serves(seat: Seat): boolean {
    const { flow } = this.game;
    return flow.state === 'serving' && (this.doubles ? this.doubles.rules.serverSeat() : flow.rules.server) === seat.key;
  }

  private reject(why: Rejection): void { this.rejected[why] = (this.rejected[why] ?? 0) + 1; }

  private record(e: EventBody): void {
    const add = (list: MatchEvent[]) => list.push({ id: list.length + 1, tick: this.tick, ...e } as MatchEvent);
    add(this.log); for (const seat of this.people) add(seat.events);
    this.urgent = true;
  }

  private intent(seat: Seat): PlayerIntent {
    const l = netConfig.server, { timeline } = seat;
    seat.commandBudget = Math.min(l.commandBurst, seat.commandBudget + l.commandsPerSecond / netConfig.tickRate);
    seat.packetBudget = Math.min(l.packetBurst, seat.packetBudget + l.packetsPerSecond / netConfig.tickRate);
    if (this.tick - seat.lastPacketAt > l.inputTimeoutTicks) timeline.held = neutralInput(timeline.held.yaw);
    for (const c of timeline.pending) if (c.tick <= this.tick && c.rally !== this.rally && c.buttons & STROKES) this.reject('rally');
    const intent = toIntent(timeline.take(this.tick, this.rally)), { flow } = this.game, serving = this.serves(seat);
    // The simulation ignores these by itself; here they only get their reason.
    if ((intent.powerPressed || intent.softPressed || intent.smashPressed) && !(flow.state === 'rally' || serving)) this.reject('turn');
    if (seat.cancel) { intent.cancel = true; seat.cancel = false; }
    if (serving) {
      const { serve } = this.body(seat.key).figure;
      seat.holding = serve.state === 'holding' ? seat.holding + 1 : 0;
      if (seat.holding >= l.serveLimitTicks) { intent.powerPressed = true; intent.lungePressed = false; }
      // The doubles step has the one-click service built in, but knows only one button for it.
      if (this.doubles) { intent.powerPressed ||= intent.softPressed; intent.softPressed = false; }
      else oneClickServe(intent, flow.rules.receiverBox(), serve, this.game.shuttle);
    } else seat.holding = 0;
    return intent;
  }

  private snapshot(seat: Seat): Snapshot {
    const { shuttle, flow } = this.game, { score, server } = flow.rules, { doubles } = this;
    const own = this.body(seat.key), across: PlayerKey = seat.side === 'near' ? doubles ? 's3' : 'far' : doubles ? 's1' : 'near', { player: foe, figure } = this.body(across);
    const ownStroke = encodeStroke(own.figure.swing.view, this.tick, false), foeStroke = encodeStroke(figure.swing.view, this.tick, true);
    const place = (p: typeof foe) => [...round(p.pos), Math.round(p.facingYaw * 1e3) / 1e3] as Snapshot['foe'];
    const pair = (): Partial<Snapshot> => {
      const { rules, tactics, seats } = doubles!, taker = tactics.responsible(), team = seats.filter(s => s.side === seat.side).map(s => s.id);
      const call = team.flatMap(id => { const c = tactics.called(id); return c ? [[id, c] as [SeatId, TeamCall]] : []; })[0];
      return { serverSeat: rules.serverSeat(), receiverSeat: rules.receiverSeat(), ...(taker && team.includes(taker) && { taker }), ...(call && { call }),
        others: seats.filter(s => s.id !== seat.key && s.id !== across).map(({ id, player, figure }): BodyWire => {
          const stroke = encodeStroke(figure.swing.view, this.tick, true);
          return { seat: id, at: place(player), move: encodeMotion(player), ...(stroke && { stroke }) };
        }) };
    };
    const echoes = seat.echoes; seat.echoes = [];
    return {
      v: PROTOCOL_VERSION, match: seat.match, tick: this.tick, ack: seat.timeline.ack,
      phase: flow.state, rally: this.rally, score: { ...score }, server, winner: this.winner,
      placement: this.placement, own: encodePlayer(own.player),
      foe: place(foe),
      foeMove: encodeMotion(foe), ...(ownStroke && { ownStroke }), ...(foeStroke && { foeStroke }),
      shuttle: { pos: round(shuttle.state.pos), vel: round(shuttle.state.vel), hitter: shuttle.lastHitter, ...(doubles && shuttle.lastHitterSeat && { seat: shuttle.lastHitterSeat }), live: shuttle.inPlay, held: shuttle.held },
      events: seat.events.slice(seat.seenEvent), echoes, ...(doubles && pair()),
    };
  }
}

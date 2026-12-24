import type { Group } from 'three';
import { MatchRoster } from '../src/game/MatchRoster';
import type { CourtVisualId } from '../src/court/CourtRegistry';
import type { CharacterId, PlayerIntent, Side } from '../src/game/types';
import { netConfig } from '../src/net/NetConfig';
import { encodeMotion, encodeStroke } from '../src/net/FigureWire';
import {
  BUTTON, CommandTimeline, encodePlayer, neutralInput, parsePacket, PROTOCOL_VERSION, toIntent, type MatchEvent, type Snapshot,
} from '../src/net/Protocol';
import { ReplayRecorder } from '../src/replay/ReplayRecorder';
import { HeadlessSingles } from '../src/simulation/HeadlessSingles';
import { oneClickServe } from '../src/shots/OneClickServe';

/** Why a packet or command was not used. `rally`: a stroke meant for a rally that is over. `turn`: one while this seat may neither serve nor play. */
export type Rejection = 'seat' | 'malformed' | 'match' | 'rate' | 'queue' | 'gap' | 'order' | 'future' | 'duplicate' | 'rally' | 'turn';
export interface Outgoing { side: Side; snapshot: Snapshot }
type EventBody = MatchEvent extends infer E ? E extends MatchEvent ? Omit<E, 'id' | 'tick'> : never : never;

interface Seat {
  readonly side: Side;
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
}
const SIDES = ['near', 'far'] as const;
const STROKES = BUTTON.powerPressed | BUTTON.softPressed | BUTTON.smashPressed;
const centi = (n: number): number => Math.round(n * 100) / 100 || 0;
const round = (v: { toArray(): number[] }): number[] => v.toArray().map(n => Math.round(n * 1e5) / 1e5);

/**
 * The authority for one 1v1 match: clock, shuttle, contacts, service and score. It has no sockets or
 * timers; the caller delivers packets, calls tick() at 120 Hz and sends what tick() returns.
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
  private readonly seats: Record<Side, Seat>;

  private readonly recorder: ReplayRecorder;

  private constructor(readonly id: string, readonly match: HeadlessSingles, { seed, points = 11, court = 'jerry-outdoor' }: MatchRoomOptions, roster: MatchRoster) {
    const seat = (side: Side): Seat => ({
      side, timeline: new CommandTimeline([], neutralInput(side === 'near' ? 0 : Math.PI)),
      received: 0, lastTick: 0, lastPacketAt: 0, seenEvent: 0,
      commandBudget: netConfig.server.commandBurst, packetBudget: netConfig.server.packetBurst, echoes: [],
      match: id, events: [], cancel: false, holding: 0,
    });
    this.seats = { near: seat('near'), far: seat('far') };
    const { events, flow: { rules } } = match;
    events.on('serveReady', () => { this.placement++; this.urgent = true; });
    events.on('shuttleHit', e => this.record({ type: 'hit', owner: e.owner, shot: e.shot, grade: e.grade,
      pos: e.pos.toArray().map(centi), speed: Math.round(e.speed * 10) / 10, ms: Math.round(e.errorMs) }));
    events.on('shuttleNet', () => this.record({ type: 'net' }));
    events.on('rallyEnded', ({ result }) => {
      this.record({ type: 'rally', rally: ++this.rally, winner: result.winner, call: result.call, score: { ...rules.score }, server: rules.server,
        ...(result.fault && { fault: result.fault }), ...(result.pos && { at: [centi(result.pos.x), centi(result.pos.z)] }) });
    });
    events.on('gameOver', ({ winner }) => this.record({ type: 'over', winner, score: { ...rules.score } }));
    this.recorder = new ReplayRecorder({ match: id, points, court, tickRate: netConfig.tickRate, seed,
      seats: roster.seats.map(s => ({ id: s.id, team: s.teamId, side: s.side, character: s.characterId, name: s.displayName })) }, {
      events, flow: match.flow, shuttle: match.shuttle, serverSeat: () => rules.server === 'near' ? 's1' : 's2',
      seats: SIDES.map(side => ({ id: side === 'near' ? 's1' as const : 's2' as const, player: match.players[side], figure: match.figures[side] })) });
  }

  /** Build the shared headless match with two remote seats and enter the first service. */
  static async create(template: Group, options: MatchRoomOptions): Promise<MatchRoom> {
    const { near, far } = options.characters ?? { near: 'kai', far: 'mai' }, names = options.names ?? { near: 'A', far: 'B' };
    const roster = new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: [
      { id: 's1', teamId: 'A', side: 'near', characterId: near, displayName: names.near, inputSource: 'remote' },
      { id: 's2', teamId: 'B', side: 'far', characterId: far, displayName: names.far, inputSource: 'remote' },
    ] });
    const room = new MatchRoom(options.id, await HeadlessSingles.create(template,
      { seed: options.seed, points: options.points ?? 11, difficulty: 'normal', roster }), options, roster);
    room.match.start();
    return room;
  }

  /** Both players have received every event of a finished match. */
  get settled(): boolean {
    return this.match.stage === 'result' && SIDES.every(s => this.seats[s].seenEvent === this.seats[s].events.length);
  }

  /** The winning side once the match has ended. */
  get winner(): Side | null {
    const last = this.log.at(-1);
    return last?.type === 'over' ? last.winner : null;
  }

  /** Performance so far, for the result record. */
  get stats(): { longestRally: number; smashKmh: Record<Side, number>; seconds: number } {
    const { flow } = this.match;
    return { longestRally: flow.stats.longestRally, seconds: Math.round(this.tick / netConfig.tickRate),
      smashKmh: { near: Math.round(flow.fastestSmashForSeat('s1')), far: Math.round(flow.fastestSmashForSeat('s2')) } };
  }

  /** The recording as JSON, for a match that goes no further; empty when no point was played. */
  replay(): string {
    // A point is told one tick after the score has it.
    this.match.events.flush();
    return this.rally ? this.recorder.text() : '';
  }

  /** Points of each side now. */
  get score(): Record<Side, number> { return { ...this.match.flow.rules.score }; }

  /**
   * Give a seat to a client that starts from nothing (sequence numbers from 1, no events seen) and
   * return the match id it must use. The body, shuttle and score stay as they are.
   */
  rejoin(side: Side): string {
    const seat = this.seats[side], { commandBurst, packetBurst } = netConfig.server;
    Object.assign(seat, {
      timeline: new CommandTimeline([], neutralInput(this.match.players[side].facingYaw)),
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
  commandState(side: Side): { ack: number; waiting: number } {
    const { ack, pending } = this.seats[side].timeline;
    return { ack, waiting: pending.length };
  }

  /** Take one untrusted packet. `side` must come from the connection, never from the packet. */
  receive(side: Side | undefined, raw: unknown): void {
    const seat = side && this.seats[side];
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
    const inputs = { near: this.intent(this.seats.near), far: this.intent(this.seats.far) };
    this.match.step(1 / netConfig.tickRate, inputs);
    this.recorder.step();
    if (!this.urgent && this.tick % netConfig.snapshotEveryTicks) return [];
    this.urgent = false;
    return SIDES.map(side => ({ side, snapshot: this.snapshot(this.seats[side]) }));
  }

  private reject(why: Rejection): void { this.rejected[why] = (this.rejected[why] ?? 0) + 1; }

  private record(e: EventBody): void {
    const add = (list: MatchEvent[]) => list.push({ id: list.length + 1, tick: this.tick, ...e } as MatchEvent);
    add(this.log); SIDES.forEach(side => add(this.seats[side].events));
    this.urgent = true;
  }

  private intent(seat: Seat): PlayerIntent {
    const l = netConfig.server, { timeline } = seat;
    seat.commandBudget = Math.min(l.commandBurst, seat.commandBudget + l.commandsPerSecond / netConfig.tickRate);
    seat.packetBudget = Math.min(l.packetBurst, seat.packetBudget + l.packetsPerSecond / netConfig.tickRate);
    if (this.tick - seat.lastPacketAt > l.inputTimeoutTicks) timeline.held = neutralInput(timeline.held.yaw);
    for (const c of timeline.pending) if (c.tick <= this.tick && c.rally !== this.rally && c.buttons & STROKES) this.reject('rally');
    const intent = toIntent(timeline.take(this.tick, this.rally)), { flow } = this.match;
    // The simulation ignores these by itself; here they only get their reason.
    if ((intent.powerPressed || intent.softPressed || intent.smashPressed) && !(flow.state === 'rally' || (flow.state === 'serving' && flow.rules.server === seat.side))) this.reject('turn');
    if (seat.cancel) { intent.cancel = true; seat.cancel = false; }
    if (flow.state === 'serving' && flow.rules.server === seat.side) {
      const { serve } = this.match.figures[seat.side];
      seat.holding = serve.state === 'holding' ? seat.holding + 1 : 0;
      if (seat.holding >= l.serveLimitTicks) { intent.powerPressed = true; intent.lungePressed = false; }
      oneClickServe(intent, flow.rules.receiverBox(), serve, this.match.shuttle);
    } else seat.holding = 0;
    return intent;
  }

  private snapshot(seat: Seat): Snapshot {
    const { players, shuttle, flow } = this.match, { score, server } = flow.rules;
    const other = seat.side === 'near' ? 'far' : 'near', foe = players[other], { figures } = this.match;
    const ownStroke = encodeStroke(figures[seat.side].swing.view, this.tick, false), foeStroke = encodeStroke(figures[other].swing.view, this.tick, true);
    const echoes = seat.echoes; seat.echoes = [];
    return {
      v: PROTOCOL_VERSION, match: seat.match, tick: this.tick, ack: seat.timeline.ack,
      phase: flow.state, rally: this.rally, score: { ...score }, server, winner: this.winner,
      placement: this.placement, own: encodePlayer(players[seat.side]),
      foe: [...round(foe.pos), Math.round(foe.facingYaw * 1e3) / 1e3] as Snapshot['foe'],
      foeMove: encodeMotion(foe), ...(ownStroke && { ownStroke }), ...(foeStroke && { foeStroke }),
      shuttle: { pos: round(shuttle.state.pos), vel: round(shuttle.state.vel), hitter: shuttle.lastHitter, live: shuttle.inPlay, held: shuttle.held },
      events: seat.events.slice(seat.seenEvent), echoes,
    };
  }
}

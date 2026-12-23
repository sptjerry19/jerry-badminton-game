import type { Group } from 'three';
import { config } from '../game/GameConfig';
import { MatchRoster } from '../game/MatchRoster';
import type { PlayerIntent, Side } from '../game/types';
import { netConfig } from '../net/NetConfig';
import {
  CommandTimeline, encodePlayer, neutralInput, parsePacket, PROTOCOL_VERSION, toIntent, type MatchEvent, type Snapshot,
} from '../net/Protocol';
import { HeadlessSingles } from '../simulation/HeadlessSingles';
import { serveKindForAim } from '../shots/ServeSystem';
import { simulateUntil } from '../shuttle/ShuttlePhysics';

/** Why a packet or command was not used. */
export type Rejection = 'seat' | 'malformed' | 'match' | 'rate' | 'queue' | 'gap' | 'order' | 'future' | 'duplicate';
export interface Outgoing { side: Side; snapshot: Snapshot }
type EventBody = MatchEvent extends infer E ? E extends MatchEvent ? Omit<E, 'id' | 'tick'> : never : never;

interface Seat {
  readonly side: Side;
  timeline: CommandTimeline;
  received: number; lastTick: number; lastPacketAt: number; seenEvent: number;
  commandBudget: number; packetBudget: number;
  echoes: [number, number][];
}
const SIDES = ['near', 'far'] as const;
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
  private readonly seats: Record<Side, Seat>;

  private constructor(readonly id: string, readonly match: HeadlessSingles) {
    const seat = (side: Side): Seat => ({
      side, timeline: new CommandTimeline([], neutralInput(side === 'near' ? 0 : Math.PI)),
      received: 0, lastTick: 0, lastPacketAt: 0, seenEvent: 0,
      commandBudget: netConfig.server.commandBurst, packetBudget: netConfig.server.packetBurst, echoes: [],
    });
    this.seats = { near: seat('near'), far: seat('far') };
    const { events, flow: { rules } } = match;
    events.on('serveReady', () => { this.placement++; this.urgent = true; });
    events.on('shuttleHit', e => this.record({ type: 'hit', owner: e.owner, shot: e.shot, grade: e.grade }));
    events.on('shuttleNet', () => this.record({ type: 'net' }));
    events.on('rallyEnded', ({ result }) => {
      this.record({ type: 'rally', rally: ++this.rally, winner: result.winner, call: result.call, score: { ...rules.score }, server: rules.server });
    });
    events.on('gameOver', ({ winner }) => this.record({ type: 'over', winner, score: { ...rules.score } }));
  }

  /** Build the shared headless match with two remote seats and enter the first service. */
  static async create(template: Group, options: { id: string; seed: number; points?: 11 | 21 }): Promise<MatchRoom> {
    const roster = new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: [
      { id: 's1', teamId: 'A', side: 'near', characterId: 'kai', displayName: 'A', inputSource: 'remote' },
      { id: 's2', teamId: 'B', side: 'far', characterId: 'mai', displayName: 'B', inputSource: 'remote' },
    ] });
    const room = new MatchRoom(options.id, await HeadlessSingles.create(template,
      { seed: options.seed, points: options.points ?? 11, difficulty: 'normal', roster }));
    room.match.start();
    return room;
  }

  /** Both players have received every event of a finished match. */
  get settled(): boolean {
    return this.over && SIDES.every(s => this.seats[s].seenEvent === this.log.length);
  }

  /** The last point has been played, whether or not both players know it yet. */
  get over(): boolean { return this.match.stage === 'result'; }

  /** A new client takes the seat: it numbers its commands from one and has seen no events. */
  rejoin(side: Side): void {
    const seat = this.seats[side];
    seat.timeline = new CommandTimeline([], neutralInput(this.match.players[side].facingYaw));
    seat.received = seat.lastTick = seat.seenEvent = 0;
    seat.lastPacketAt = this.tick; seat.echoes = [];
    this.urgent = true;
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
    if (packet.match !== this.id) return this.reject('match');
    seat.lastPacketAt = this.tick;
    seat.seenEvent = Math.max(seat.seenEvent, Math.min(packet.event, this.log.length));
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
    if (!this.urgent && this.tick % netConfig.snapshotEveryTicks) return [];
    this.urgent = false;
    return SIDES.map(side => ({ side, snapshot: this.snapshot(this.seats[side]) }));
  }

  private reject(why: Rejection): void { this.rejected[why] = (this.rejected[why] ?? 0) + 1; }

  private record(e: EventBody): void {
    this.log.push({ id: this.log.length + 1, tick: this.tick, ...e } as MatchEvent);
    this.urgent = true;
  }

  private intent(seat: Seat): PlayerIntent {
    const l = netConfig.server, { timeline } = seat;
    seat.commandBudget = Math.min(l.commandBurst, seat.commandBudget + l.commandsPerSecond / netConfig.tickRate);
    seat.packetBudget = Math.min(l.packetBurst, seat.packetBudget + l.packetsPerSecond / netConfig.tickRate);
    if (this.tick - seat.lastPacketAt > l.inputTimeoutTicks) timeline.held = neutralInput(timeline.held.yaw);
    const intent = toIntent(timeline.take(this.tick, this.rally));
    const { flow } = this.match;
    if (flow.state === 'serving' && flow.rules.server === seat.side) this.oneClickServe(seat.side, intent);
    return intent;
  }

  /** Same service as offline: one click tosses towards a legal target and the stroke times itself. */
  private oneClickServe(side: Side, i: PlayerIntent): void {
    const box = this.match.flow.rules.receiverBox(), inset = config.serve.targetInset;
    const inside = (v: number, lo: number, hi: number) => Math.min(hi - inset, Math.max(lo + inset, v));
    i.aim.set(inside(i.aim.x, box.minX, box.maxX), 0, inside(i.aim.z, box.minZ, box.maxZ));
    const { serve } = this.match.figures[side], { shuttle } = this.match;
    const pressed = i.powerPressed || i.softPressed;
    i.powerPressed = i.softPressed = i.powerReleased = i.softReleased = false;
    if (serve.state === 'holding' && pressed) {
      if (serveKindForAim(i.aim.z) === 'short') i.softPressed = true; else i.powerPressed = true;
    } else if (serve.state === 'tossed') {
      const s = config.swing, windup = (serve.kind === 'short' ? s.softDuration : s.powerDuration) * s.idealPhase;
      const contact = simulateUntil(shuttle.state, config.shuttle, (p, v) => v.y < 0 && p.y < config.serve.idealContactY, 2);
      if (contact && contact.t <= windup) i.powerReleased = i.softReleased = true;
    }
  }

  private snapshot(seat: Seat): Snapshot {
    const { players, shuttle, flow } = this.match, { score, server } = flow.rules;
    const foe = players[seat.side === 'near' ? 'far' : 'near'];
    const echoes = seat.echoes; seat.echoes = [];
    const over = this.log.at(-1);
    return {
      v: PROTOCOL_VERSION, match: this.id, tick: this.tick, ack: seat.timeline.ack,
      phase: flow.state, rally: this.rally, score: { ...score }, server, winner: over?.type === 'over' ? over.winner : null,
      placement: this.placement, own: encodePlayer(players[seat.side]),
      foe: [...round(foe.pos), Math.round(foe.facingYaw * 1e3) / 1e3] as Snapshot['foe'],
      shuttle: { pos: round(shuttle.state.pos), vel: round(shuttle.state.vel), hitter: shuttle.lastHitter, live: shuttle.inPlay, held: shuttle.held },
      events: this.log.slice(seat.seenEvent), echoes,
    };
  }
}

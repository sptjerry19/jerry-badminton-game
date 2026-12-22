/**
 * Four-player match step (roadmap E02, E03), beside the singles path in MatchTick/SinglesLifecycle.
 * No renderer or DOM. HeadlessDoubles is the reference wiring:
 *
 * 1. Build one `DoublesSeat` per roster seat with `createDoublesSeat`, giving its PlayerController the seat ID.
 * 2. Build `new DoublesTactics(seats)` and a MatchFlow over `DoublesRules`; together they form a `DoublesContext`.
 * 3. Bind events: serveReady -> `setupDoublesServe`; shuttleHit -> `registerDoublesHit`;
 *    rallyEnded -> `tactics.endRally`; shuttleNet, shuttleLanded, shuttleBody and shuttleOutOfHall -> MatchFlow, as in singles.
 * 4. Every fixed tick call `stepDoublesTick`; its `intent` callback returns the human, remote or `doublesBotIntent` command.
 * 5. Send a team call with `tactics.call(seatId, 'mine' | 'defend' | 'net')`.
 */
import { Vector3 } from 'three';
import { BotBrain } from '../ai/BotBrain';
import { BotPerception } from '../ai/BotPerception';
import { difficultyParams } from '../ai/Difficulty';
import type { DoublesTactics, TacticsSeat } from '../ai/DoublesTactics';
import { COURT, doublesServiceBox } from '../court/CourtGeometry';
import { config, type Difficulty } from '../game/GameConfig';
import type { GameEventMap, GameEvents } from '../game/GameEvents';
import { emptyIntent, type PlayerIntent, type SeatId, type Side } from '../game/types';
import type { DoublesRules } from '../match/DoublesRules';
import type { MatchFlow } from '../match/MatchFlow';
import type { PlayerController } from '../player/PlayerController';
import type { BodyCapsule, ShuttleController } from '../shuttle/ShuttleController';
import { zeroSwing } from './AdvanceFigure';
import type { SimulationFigure } from './SimulationFigure';
import { placeSinglesPlayer } from './SinglesLifecycle';

/** One player on court. Humans keep a brain and perception so a bot can judge or replace them. */
export interface DoublesSeat extends TacticsSeat {
  figure: SimulationFigure;
  readonly sense: BotPerception;
  /** A fresh brain for each service, as in singles. */
  newBrain(): BotBrain;
}
/** Match-owned state shared by every doubles function. */
export interface DoublesContext {
  readonly flow: MatchFlow;
  readonly rules: DoublesRules;
  readonly shuttle: ShuttleController;
  readonly tactics: DoublesTactics;
  readonly seats: readonly DoublesSeat[];
}
/** A fixed tick's inputs; the adapter supplies commands and the figure update options. */
export interface DoublesTick extends DoublesContext {
  readonly events: GameEvents;
  readonly bodies: BodyCapsule[];
  /** Bot seats time their own toss; every other seat serves with one click. */
  isBot(id: SeatId): boolean;
  /** This tick's command for a seat; not called while a point is being reset. */
  intent(seat: DoublesSeat, dt: number, serving: boolean): PlayerIntent;
  /** Usually `advanceSimulationFigure`; must append this player's body capsules to `bodies`. */
  advanceFigure(seat: DoublesSeat, intent: PlayerIntent, dt: number, server: Side | null, waiting: boolean): void;
}

const mid = (a: number, b: number): number => (a + b) * 0.5;
const bySeat = (a: DoublesSeat, b: DoublesSeat): number => a.id.localeCompare(b.id);

/** Join a seat's body and figure with the AI that plays it, or judges its reach when a human does. */
export function createDoublesSeat(player: PlayerController, figure: SimulationFigure, difficulty: Difficulty, rng: () => number): DoublesSeat {
  if (!player.seatId) throw new Error('A doubles player requires a seat ID');
  const newBrain = (): BotBrain => new BotBrain(difficulty, rng, { rallyAssist: true, doubles: true });
  return { id: player.seatId, side: player.side, player, figure, newBrain, brain: newBrain(),
    sense: new BotPerception(difficultyParams(difficulty), rng, difficulty === 'normal' ? config.bot.rallyAssist.coarseReaction : undefined) };
}

/** Put all four in the courts DoublesRules gives them and hold them there until the serve is struck. */
export function setupDoublesServe(x: DoublesContext): void {
  const spots: Partial<Record<SeatId, Vector3>> = {}, server = x.rules.serverSeat();
  for (const seat of [...x.seats].sort(bySeat)) {
    const { player, figure, side, id } = seat, box = doublesServiceBox(side, x.rules.courtOf(id));
    player.facingYaw = side === 'near' ? 0 : Math.PI; player.restrictTo(box);
    placeSinglesPlayer(player, figure, mid(box.minX, box.maxX), mid(box.minZ, box.maxZ));
    figure.serve.reset(); figure.swing.reset();
    if (id !== server) figure.serve.state = 'done'; // Only the server may hold, toss or strike the serve.
    seat.brain = seat.newBrain(); spots[id] = player.pos.clone();
  }
  x.tactics.beginService(x.rules.receiverSeat(), spots);
  x.shuttle.hold(spots[server]!.clone().setY(config.serve.tossHandY));
}

/** Register a hit with the flow, the tactics and every player's perception; the serve frees all four. */
export function registerDoublesHit(x: DoublesContext, e: GameEventMap['shuttleHit'], time: number): void {
  const { flow, rules } = x;
  if (flow.state === 'serving' && e.seatId === rules.serverSeat() && (e.shot === 'serveLong' || e.shot === 'serveShort')) {
    flow.onServeOutcome('served'); for (const seat of x.seats) seat.player.restrictTo(null);
  }
  flow.onHit(e.owner, e.shot, e.speed, e.grade, e.errorMs, e.seatId);
  x.tactics.onHit(e, x.shuttle);
  for (const seat of [...x.seats].sort(bySeat)) seat.sense.onShuttleHit(x.shuttle.state, time);
}

/** A bot seat's command: play the shuttle if responsible for it, otherwise cover. */
export function doublesBotIntent(x: DoublesContext, seat: DoublesSeat, dt: number, serving: boolean): PlayerIntent {
  const { shuttle, tactics } = x, { player, side, sense } = seat;
  const [a, b] = x.seats.filter(s => s.side !== side);
  sense.update(dt, shuttle.state, player.pos);
  const i = seat.brain.think(dt, { self: player, opponentPos: a!.player.pos.clone().lerp(b!.player.pos, 0.5), shuttle: shuttle.state,
    shuttleInPlay: shuttle.inPlay, lastHitter: shuttle.lastHitter, serving, racketReady: seat.figure.swing.state === 'ready',
    home: tactics.home(seat.id), yields: tactics.responsible() !== seat.id }, sense);
  if (serving) {
    const box = x.rules.receiverBox(), short = i.softHeld || i.softPressed || i.softReleased;
    i.aim.set(mid(box.minX, box.maxX), 0, (side === 'near' ? -1 : 1) * (short ? COURT.shortService + 0.7 : COURT.doublesLongService - 0.55));
    i.facingYaw = side === 'near' ? 0 : Math.PI;
  }
  return i;
}

/**
 * Play at most one racket contact per tick: the earliest wins, ties go to the smaller seat ID.
 * A body, the net or the floor met first cancels the contact; a partner's losing swing in the same tick is void.
 */
export function resolveDoublesContact(dt: number, shuttle: ShuttleController, bodies: readonly BodyCapsule[], seats: readonly DoublesSeat[]): void {
  const probes = [...seats].sort(bySeat).map(seat => ({ seat, hit: seat.figure.swing.probeContact(shuttle) }));
  let first: (typeof probes)[number] | null = null;
  for (const p of probes) if (p.hit && (!first || p.hit.t < first.hit!.t)) first = p;
  if (first && shuttle.firstObstacle(dt, bodies) < first.hit!.t) first = null;
  for (const p of probes) {
    if (first && p !== first && p.hit && p.seat.side === first.seat.side) p.seat.figure.swing.forfeit();
    p.seat.figure.swing.commitContact(shuttle, p === first ? p.hit : null);
  }
}

/** Perform one authoritative doubles step; the caller owns time supply, pausing and frame-rate policy. */
export function stepDoublesTick(dt: number, x: DoublesTick): void {
  const { flow, rules, events, shuttle, bodies, tactics } = x, seats = [...x.seats].sort(bySeat);
  flow.update(dt / Math.max(0.01, flow.requestTimeScale()));
  events.flush(); // Reset service before sampling input for the next point.
  if (flow.state === 'gameOver') { events.flush(); return; }
  const serving = flow.state === 'serving', waiting = flow.state === 'interval' || flow.state === 'pointEnd';
  const serverSide = serving ? rules.server : null, serverSeat = serving ? rules.serverSeat() : null;
  tactics.update(dt, shuttle);
  const commands = seats.map(seat => {
    const intent = waiting ? { ...emptyIntent(), facingYaw: seat.player.facingYaw } : x.intent(seat, dt, seat.id === serverSeat);
    return { seat, intent };
  });
  for (const { seat, intent } of commands) {
    if (seat.id !== serverSeat) { if (!serving) tactics.noteIntent(seat.id, intent); continue; }
    const human = !x.isBot(seat.id), { serve } = seat.figure;
    if (human) {
      const b = rules.receiverBox(), m = config.serve.targetInset;
      const clamp = (v: number, lo: number, hi: number): number => Math.min(hi - m, Math.max(lo + m, v));
      intent.aim.set(clamp(intent.aim.x, b.minX, b.maxX), 0, clamp(intent.aim.z, b.minZ, b.maxZ));
      serve.copyLockedAim(intent.aim);
    }
    const result = serve.update(dt, seat.player.lungeDive.state === 'none' ? intent : zeroSwing(intent), human);
    if (result !== 'none') flow.onServeOutcome(result === 'miss' ? 'fault' : result);
  }
  bodies.length = 0;
  for (const { seat, intent } of commands) {
    const from = bodies.length;
    x.advanceFigure(seat, intent, dt, serverSide, waiting);
    for (let k = from; k < bodies.length; k++) bodies[k]!.seatId = seat.id;
  }
  resolveDoublesContact(dt, shuttle, bodies, seats);
  shuttle.step(dt, bodies);
  events.flush();
}

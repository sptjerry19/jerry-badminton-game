import { Quaternion, Vector3 } from 'three';
import { wrapAngle } from '../core/math';
import { Feedback, type FeedbackHooks } from '../game/Feedback';
import { config } from '../game/GameConfig';
import { GameEvents } from '../game/GameEvents';
import { emptyIntent, type SeatId, type Side } from '../game/types';
import type { FlowState } from '../match/MatchFlow';
import { decodeStroke, playMotion, strokeAt } from '../net/FigureWire';
import type { PlayerController } from '../player/PlayerController';
import type { BodyCapsule, ShuttleController } from '../shuttle/ShuttleController';
import { poseSimulationFigure, restFigure } from '../simulation/AdvanceFigure';
import type { SimulationFigure } from '../simulation/SimulationFigure';
import type { Replay } from './Replay';
import { PHASES, type FrameWire, type ReplayEvent, type Score, type SeatWire } from './ReplayFormat';

/** What a replay is drawn with; nothing else may step it meanwhile. Seats in the order of the recording. */
export interface ReplayStage {
  readonly seats: readonly { readonly id: SeatId; readonly player: PlayerController; readonly figure: SimulationFigure }[];
  readonly shuttle: ShuttleController;
  readonly effects: FeedbackHooks;
}
/** What the picture shows now. `point` counts from 0; its number stays until the next service. */
export interface ReplayScene { phase: FlowState; point: number; score: Score; server: SeatId }

/** After a jump the poses are run in over this many ticks, so that a figure is not caught between two of them. */
const WARM_TICKS = 24;
/** Longest pause between two pictures that is caught up with, in seconds. */
const MAX_FRAME = .1;
const UP = new Vector3(0, 1, 0), HELD = 1, LIVE = 2;

/**
 * Shows a recording on figures. Every place comes from the recording itself: nothing is simulated, no rule is applied and
 * nothing is told to the game, so watching can neither come out differently nor count as a match.
 */
export class ReplayPlayer {
  playing = false;
  /** Tick on show. */
  tick = 0;
  readonly scene: ReplayScene;
  private rest = 0;
  /** Last frame at or before `tick`, and the first event after it. */
  private frameAt = 0;
  private eventAt = 0;
  private placement = -1;
  private time = 0;
  private hitAt = -Infinity;
  private won: { side: Side; at: number } | null = null;
  private readonly breaks: Set<number>;
  private readonly fx = new GameEvents();
  private readonly feedback: Feedback;
  private readonly bodies: BodyCapsule[] = [];
  private readonly target = new Quaternion();
  private leapt = false;

  constructor(private readonly replay: Replay, private readonly stage: ReplayStage) {
    this.feedback = new Feedback(this.fx, stage.effects);
    this.breaks = new Set(replay.events.map(e => e.tick));
    this.scene = { phase: 'serving', point: 0, score: { near: 0, far: 0 }, server: replay.points[0]!.server };
    this.seek(0);
  }

  /** The figures it moves. */
  get seats(): ReplayStage['seats'] { return this.stage.seats; }
  /** True once after a jump: nothing leads from the last picture to this one. */
  get jumped(): boolean { const { leapt } = this; this.leapt = false; return leapt; }
  /** Draw the next picture; returns the share of a tick to draw between. */
  frame(seconds: number): number {
    if (!this.playing) return 1;
    for (this.rest += Math.min(seconds, MAX_FRAME) * this.replay.head.tickRate; this.rest >= 1 && this.playing; this.rest--) {
      this.step(this.tick + 1, true);
      if (this.tick >= this.replay.end) { this.playing = false; this.rest = 0; return 1; }
    }
    return this.rest;
  }
  /** Go to a tick, forward or back, without a sound. */
  seek(tick: number, warm = WARM_TICKS): void {
    const { frames, events, points } = this.replay, to = Math.min(this.replay.end, Math.max(frames[0]![0], Math.round(tick)));
    const before = <T>(list: readonly T[], at: (item: T) => number) => { let n = 0; while (n + 1 < list.length && at(list[n + 1]!) <= to) n++; return n; };
    const point = before(points, p => p.tick), { score, server, tick: start } = points[point]!, from = Math.max(start, to - warm);
    // The state at the checkpoint, then everything decided since.
    Object.assign(this.scene, { point, score, server, phase: 'serving' });
    this.won = null; this.hitAt = -Infinity; this.placement = -1; this.rest = 0;
    this.eventAt = events.findIndex(e => e.tick === start && e.type === 'serve');
    this.frameAt = 0;
    for (let n = from; n <= to; n++) this.step(n, false);
    this.feedback.reset(); this.leapt = true;
  }
  /** Go to the service of a point. */
  toPoint(point: number): void {
    const { points } = this.replay;
    this.seek(points[Math.min(points.length - 1, Math.max(0, point))]!.tick);
  }
  /** Give the figures back, ready for a match. */
  dispose(): void {
    this.playing = false;
    for (const { player, figure } of this.stage.seats) restFigure(player, figure);
  }

  private step(tick: number, aloud: boolean): void {
    const { frames, events } = this.replay, { scene } = this, dt = config.physics.fixedDt;
    this.tick = tick; this.time += dt;
    while (events[this.eventAt] && events[this.eventAt]!.tick <= tick) this.follow(events[this.eventAt++]!, aloud);
    while (frames[this.frameAt + 1] && frames[this.frameAt + 1]![0] <= tick) this.frameAt++;
    const a = frames[this.frameAt]!, next = frames[this.frameAt + 1], b = next && next[2] === a[2] ? next : a;
    const span = b[0] - a[0], u = span ? (tick - a[0]) / span : 0, placed = a[2] !== this.placement;
    this.placement = a[2]; scene.phase = PHASES[a[1]]!;
    this.moveShuttle(a, b, u, placed);
    this.bodies.length = 0;
    const serving = scene.phase === 'serving', waiting = !serving && scene.phase !== 'rally';
    this.stage.seats.forEach(({ id, player: pl, figure: f }, n) => {
      const from = a[11 + n] as SeatWire, to = b[11 + n] as SeatWire;
      f.prev.copy(pl.pos); f.yaw = pl.facingYaw;
      pl.pos.set(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, from[2] + (to[2] - from[2]) * u);
      pl.facingYaw = from[3] + wrapAngle(to[3] - from[3]) * u;
      if (placed) {
        f.prev.copy(pl.pos); f.yaw = pl.facingYaw; f.distance = 0; f.action = 'none';
        f.body.reset(); f.swing.reset(); f.serve.reset(); f.animation.resetFeet();
      }
      playMotion(pl, from[4], to[4], (tick - a[0]) * dt, (b[0] - tick) * dt);
      f.serve.state = serving && id === scene.server ? 'holding' : 'done';
      // The next frame already knows a stroke that has begun by now.
      const stroke = [to[5], from[5]].map(w => w ? strokeAt(decodeStroke(w), tick) : null).find(Boolean) ?? null;
      f.swing.showStroke(['none', 'lunge', 'lungeRecover'].includes(pl.lungeDive.state) ? stroke : null, dt);
      poseSimulationFigure(pl, f, { ...emptyIntent(), moveX: Math.hypot(pl.vel.x, pl.vel.z) > .3 ? 1 : 0, facingYaw: pl.facingYaw }, {
        dt, time: this.time, reactionTime: this.won ? (tick - this.won.at) * dt : 0, rallyWinner: this.won?.side ?? null,
        server: serving && this.replay.roster.seat(scene.server)!.side === pl.side ? pl.side : null, waiting: waiting && this.won !== null, bot: false, assist: false,
        shuttle: this.stage.shuttle, bodies: this.bodies, flightAge: (tick - this.hitAt) * dt, onGroundAction: () => { if (aloud) this.feedback.dust(pl.pos); } });
    });
  }
  private moveShuttle(a: FrameWire, b: FrameWire, u: number, placed: boolean): void {
    const { shuttle } = this.stage, { pos, vel } = shuttle.state, { fixedDt } = config.physics, from = [a[5], a[6], a[7]], to = [b[5], b[6], b[7]];
    shuttle.prevPos.copy(pos);
    // In free flight the two speeds bend the path; across a hit, a net touch or a hand it is straight.
    const free = a[3] === LIVE && b[3] === LIVE && !this.breaks.has(b[0]), h = (b[0] - a[0]) * fixedDt, u2 = u * u, u3 = u2 * u;
    pos.fromArray(from.map((p, n) => !free ? p + (to[n]! - p) * u
      : (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * (a[8 + n] as number) + (3 * u2 - 2 * u3) * to[n]! + (u3 - u2) * h * (b[8 + n] as number)));
    if (placed) shuttle.prevPos.copy(pos);
    vel.set(a[8], a[9], a[10]);
    if (free) vel.lerp(new Vector3(b[8], b[9], b[10]), u);
    shuttle.held = (a[3] & HELD) !== 0; shuttle.inPlay = (a[3] & LIVE) !== 0;
    const hitter = this.stage.seats[a[4]];
    shuttle.lastHitter = hitter?.player.side ?? null; shuttle.lastHitterSeat = hitter?.id;
    // The cork leads, and turns over in the time it takes after a real hit.
    if (vel.lengthSq() < .09) return;
    this.target.setFromUnitVectors(UP, vel.clone().normalize().negate());
    if (placed) shuttle.orientation.copy(this.target); else shuttle.orientation.rotateTowards(this.target, Math.PI * fixedDt / config.shuttle.flipTime);
  }
  /** Take in one decision, and let it be heard when it is played rather than skipped to. */
  private follow(e: ReplayEvent, aloud: boolean): void {
    const { scene, fx } = this;
    if (e.type === 'serve') {
      if (this.won) scene.point++;
      scene.score = e.score; scene.server = e.server; this.won = null; this.hitAt = -Infinity;
    } else if (e.type === 'hit') {
      this.hitAt = e.tick;
      if (aloud) fx.emit('shuttleHit', { owner: this.replay.roster.seat(e.seat)!.side, seatId: e.seat, pos: new Vector3().fromArray(e.pos), speed: e.speed, shot: e.shot, grade: e.grade, errorMs: 0 });
    } else if (e.type === 'net') {
      if (aloud) fx.emit('shuttleNet', { pos: new Vector3(), part: 'mesh', speed: 0 });
    } else if (e.type === 'rally') {
      scene.score = e.score; this.won = { side: e.winner, at: e.tick };
      if (aloud && e.at) fx.emit('shuttleLanded', { pos: new Vector3(e.at[0], 0, e.at[1]), lastHitter: null });
      fx.flush();
      if (aloud) this.feedback.pointScored(this.seats.filter(s => s.player.side === e.winner).map(s => s.player.pos));
    }
    fx.flush();
  }
}

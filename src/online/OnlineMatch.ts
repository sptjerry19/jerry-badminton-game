import { Vector3 } from 'three';
import { config } from '../game/GameConfig';
import { Feedback, type FeedbackHooks } from '../game/Feedback';
import { GameEvents } from '../game/GameEvents';
import { emptyIntent, other, type PlayerIntent, type Side } from '../game/types';
import { wrapAngle } from '../core/math';
import type { CallKind, RallyResult } from '../match/RallyReferee';
import type { FlowState } from '../match/MatchFlow';
import { MatchRules } from '../match/MatchRules';
import { actionAge, actionOf, applyMotion, decodeStroke, strokeAt } from '../net/FigureWire';
import type { NetClient, PredictionObserver } from '../net/NetClient';
import { netConfig } from '../net/NetConfig';
import { copyPlayer, type MatchEvent, type Snapshot } from '../net/Protocol';
import type { PlayerController } from '../player/PlayerController';
import { SquealDetector } from '../player/SquealDetector';
import { oneClickServe } from '../shots/OneClickServe';
import { ServeSystem } from '../shots/ServeSystem';
import { SwingSystem, type StrokeView } from '../shots/SwingSystem';
import { ShuttleController, type BodyCapsule } from '../shuttle/ShuttleController';
import { poseSimulationFigure, zeroSwing, type FigureStep } from '../simulation/AdvanceFigure';
import type { SimulationFigure } from '../simulation/SimulationFigure';
import type { OnlineSession } from './OnlineSession';
import { ShuttleTimeline } from './ShuttleTimeline';

const DT = 1 / netConfig.tickRate;
/** Presentation tunables; a tick is 1/120 s. */
export const onlineMatchConfig = {
  /** Own and server stroke starts this close are the same stroke. */
  sameStrokeTicks: 15,
  /** An own charge the server does not know of after this long is dropped. */
  chargeTicks: 30,
  /** Effects older than this are not played, and hit-stop only for fresher ones. */
  effectTicks: 72, freezeTicks: 12,
  /** The opponent's animation is never advanced further than this in one frame. */
  maxFoeSteps: 40,
};
type Hit = Extract<MatchEvent, { type: 'hit' }>;

/** The parts of Game that show a match, and what it wants to hear. */
export interface OnlineMatchStage {
  player(side: Side): PlayerController;
  figure(side: Side): SimulationFigure;
  /** Drawn as it is; nothing else may step it during the match. */
  readonly shuttle: ShuttleController;
  readonly effects: FeedbackHooks;
  /** The server placed both players for a service. */
  placed(server: Side): void;
  struck(hit: { own: boolean; grade: Hit['grade']; ms: number; speed: number }): void;
  /** Own stroke that met nothing. */
  missed(): void;
  landed(pos: Vector3): void;
  called(call: CallKind | NonNullable<RallyResult['fault']>): void;
}
/** Score and phase as far as the picture has got. */
export interface OnlineScene { phase: FlowState; score: Record<Side, number>; server: Side }

/**
 * Draws one online match on Game's own figures and shuttle. The server decides everything: contacts here only
 * start the own stroke and flight without waiting, and are corrected by what it reports. The own player runs
 * on the predicted clock, the opponent on the interpolated one, the shuttle between them.
 */
export class OnlineMatch implements PredictionObserver {
  readonly scene: OnlineScene = { phase: 'serving', score: { near: 0, far: 0 }, server: 'near' };
  private client: NetClient | null = null;
  private timeline: ShuttleTimeline;
  private readonly foe: Side;
  private readonly me: Side;
  private readonly original: Record<Side, Pick<SimulationFigure, 'swing' | 'serve'>>;
  /** Own strokes and tosses report here instead of to the game. */
  private readonly own = new GameEvents();
  private readonly fx = new GameEvents();
  private readonly feedback: Feedback;
  private readonly squeal = new SquealDetector();
  /** The own player's shuttle, on their clock. */
  private readonly mine: ShuttleController;
  private readonly rules = new MatchRules(11);
  private readonly bodies: BodyCapsule[] = [];
  private intent = emptyIntent();
  private strokes: { kind: 'charging' | 'swinging'; start: number; last: number }[] = [];
  private contact = false;
  private missedAt: number | null = null;
  private struckAt = -Infinity;
  private lastHit: { owner: Side; tick: number } | null = null;
  private seen = -1;
  private lastEvent = -1;
  private events: MatchEvent[] = [];
  private placement: number | null = null;
  private foePlacement: number | null = null;
  private foeTick: number | null = null;
  private time = 0;
  private idle = 0;
  private winner: Side | null = null;
  private wonAt = 0;
  private readonly drift = new Vector3();
  private readonly palm = new Vector3();

  constructor(private readonly session: OnlineSession, side: Side, private readonly stage: OnlineMatchStage) {
    this.me = side; this.foe = other(side);
    this.timeline = new ShuttleTimeline(side);
    this.mine = new ShuttleController(this.own);
    this.feedback = new Feedback(this.fx, stage.effects);
    this.original = { near: this.lend('near'), far: this.lend('far') };
    this.own.on('shuttleHit', () => { this.contact = true; });
    this.own.on('swingMissed', () => { this.missedAt = this.client?.tick ?? null; });
  }

  /** Bring everything up to this moment; returns the share of a tick to draw between, or null before the first snapshot. */
  frame(seconds: number): number | null {
    this.session.pump();
    const { client } = this.session;
    if (client && client !== this.client && client.latest) this.attach(client);
    if (!this.client?.latest || client !== this.client) return this.client ? 1 : null;
    const { alpha } = this.session, c = this.client;
    for (const s of c.track) if (s.tick > this.seen) this.take(s);
    c.effects.length = 0;
    const live = c.live(), own = c.tick - 1 + alpha;
    this.drift.copy(live.me).sub(c.player.pos);
    if (this.timeline.rejected) { this.timeline.rejected = false; this.figure(this.me).swing.reset(); this.figure(this.me).serve.reset(); }
    this.moveFoe(c.foeTick);
    const reach = { near: 0, far: 0 };
    for (const side of ['near', 'far'] as const) reach[side] = Math.max(1, Math.abs(this.stage.player(side).pos.z) - .4);
    this.timeline.advance(own, c.foeTick - 1 + alpha, reach, seconds);
    this.showShuttle(alpha);
    this.release();
    if (c.latest!.winner !== null) this.linger(seconds);
    return alpha;
  }
  /** The shuttle on the own player's clock, for timing help; the drawn one may still be catching up. */
  get ownShuttle(): ShuttleController { return this.mine; }
  /** The server has stopped, but the winner still celebrates until the result covers the court. */
  private linger(seconds: number): void {
    for (this.idle += Math.min(seconds, .1); this.idle >= DT; this.idle -= DT) {
      this.time += DT;
      for (const side of ['near', 'far'] as const) {
        const pl = this.stage.player(side), f = this.figure(side);
        pl.vel.set(0, 0, 0); f.prev.copy(pl.pos); f.yaw = pl.facingYaw;
        poseSimulationFigure(pl, f, emptyIntent(), this.frameOf(this.client!.latest!, this.stage.shuttle, 0, () => {}));
      }
    }
  }
  /** Where the own body is drawn while a correction fades, relative to its true place. */
  get ownDrift(): Readonly<Vector3> { return this.drift; }

  /** Give the figures back as they were. */
  dispose(): void {
    if (this.client) this.client.observer = null;
    for (const side of ['near', 'far'] as const) {
      const f = this.figure(side), p = this.stage.player(side);
      Object.assign(f, this.original[side]);
      f.swing.reset(); f.serve.reset(); f.body.reset(); f.action = 'none';
      p.restrictTo(null); p.lungeDive.cancel(); p.vel.set(0, 0, 0); p.pos.y = 0; p.grounded = true;
      p.jump.phase = 'grounded'; p.jump.jumped = false; p.swingSpeedMul = 1; p.stamina.reset();
    }
    this.client = null;
  }

  // --- own player: PredictionObserver ---

  before(input: PlayerIntent, tick: number): void {
    const c = this.client!, s = c.latest!, pl = this.stage.player(this.me), f = this.figure(this.me), i = this.intent = input;
    const flash = pl.stamina.flashT;
    copyPlayer(c.player, pl);
    pl.stamina.flashT = Math.max(c.player.stamina.flashT, flash - DT);
    f.prev.copy(pl.pos); f.yaw = pl.facingYaw;
    if (!this.timeline.guessing) this.follow(c.shuttle);
    if (s.phase === 'serving' && s.server === this.me && s.winner === null) {
      oneClickServe(i, this.rules.receiverBox(), f.serve, this.mine);
      const before = f.serve.state;
      f.serve.update(DT, pl.lungeDive.state === 'none' ? i : zeroSwing(i));
      if (before === 'holding' && f.serve.state !== 'holding') this.guess(tick, true);
      if (f.serve.state !== 'holding') i.lungePressed = false;
    }
    const rally = s.phase === 'rally';
    f.swing.update(DT, rally ? i : zeroSwing(i), this.mine, { bot: false, assist: false, inputBuffer: rally, receiveAssist: rally });
  }
  after(tick: number): void {
    const c = this.client!, s = c.latest!, pl = this.stage.player(this.me), f = this.figure(this.me);
    const flash = pl.stamina.flashT;
    copyPlayer(c.player, pl);
    pl.stamina.flashT = flash;
    this.time += DT;
    poseSimulationFigure(pl, f, this.intent, this.frameOf(s, this.mine, tick, () => this.feedback.dust(pl.pos)));
    f.swing.resolveContact(this.mine);
    this.contact = false;
    this.own.flush();
    if (this.timeline.guessing || this.contact) this.mine.step(DT, []);
    if (this.contact) { this.guess(tick, false); this.lastHit = { owner: this.me, tick }; }
    if (pl.landedThisStep) this.feedback.dust(pl.pos);
    const squeak = this.squeal.update(DT, pl.vel, pl.grounded);
    if (squeak !== null) this.feedback.squeak(squeak);
    this.remember(tick);
  }
  private guess(tick: number, toss: boolean): void { this.timeline.predict(tick, this.mine.state, toss); }
  private follow(from: ShuttleController): void {
    const { mine } = this;
    mine.state.pos.copy(from.state.pos); mine.state.vel.copy(from.state.vel); mine.prevPos.copy(from.prevPos);
    mine.held = from.held; mine.inPlay = from.inPlay; mine.lastHitter = from.lastHitter;
  }
  private remember(tick: number): void {
    const v = this.figure(this.me).swing.view;
    if (v) {
      const start = tick - Math.round(v.elapsed / DT), last = this.strokes.at(-1);
      // A full charge stops counting.
      if (last?.kind === v.state && (v.state === 'charging' ? last.last === tick - 1 : Math.abs(last.start - start) <= 2)) last.last = tick;
      else this.strokes.push({ kind: v.state, start, last: tick });
    }
    while (this.strokes.length && this.strokes[0].last < tick - 240) this.strokes.shift();
  }

  /** Make the own stroke agree with the server's. */
  private settle(s: Snapshot): void {
    const { swing } = this.figure(this.me), { sameStrokeTicks, chargeTicks } = onlineMatchConfig, { tick } = this.client!;
    const theirs = s.ownStroke && decodeStroke(s.ownStroke), now = swing.view, current = now && this.strokes.at(-1);
    if (theirs?.state === 'swinging') {
      const known = this.strokes.some(o => o.kind === 'swinging' && Math.abs(o.start - theirs.start) <= sameStrokeTicks);
      if (known) { if (theirs.finish < 1 && !this.timeline.guessing && s.shuttle.hitter === this.me) swing.forfeit(); return; }
      const view = strokeAt(theirs, tick);
      if (!view || this.stage.player(this.me).lungeDive.state !== 'none') return;
      swing.showStroke(view, DT); swing.aimAt(this.intent.aim);
      this.remember(tick);
      return;
    }
    if (!now || !current || this.timeline.guessing) return;
    if (current.kind === 'charging' ? !theirs && s.tick - current.start > chargeTicks
      : s.tick - current.start > sameStrokeTicks && s.tick < current.start + now.duration / DT - 2) swing.reset();
  }

  // --- the server's word ---

  private attach(client: NetClient): void {
    if (this.client) this.client.observer = null;
    this.client = client; client.observer = this;
    this.timeline = new ShuttleTimeline(this.me);
    const s = client.latest!;
    // What happened before this client is not played again.
    this.lastEvent = s.events.at(-1)?.id ?? 0;
    const last = s.events.filter(e => e.type === 'rally').at(-1);
    if (last && s.phase !== 'serving' && s.phase !== 'rally') this.win(last.winner);
    this.events = []; this.seen = -1; this.placement = this.foePlacement = this.foeTick = null; this.strokes = []; this.missedAt = null;
    this.stage.figure(this.me).swing.reset();
  }
  private take(s: Snapshot): void {
    this.seen = s.tick;
    Object.assign(this.rules.score, s.score); this.rules.server = s.server;
    if (s.placement !== this.placement) {
      this.placement = s.placement;
      const f = this.figure(this.me);
      f.serve.reset(); f.swing.reset(); f.distance = 0; f.action = 'none'; f.body.reset();
      this.strokes = []; this.missedAt = null;
      this.stage.placed(s.server);
    }
    this.timeline.receive(s);
    for (const e of s.events) {
      if (e.id <= this.lastEvent) continue;
      this.lastEvent = e.id;
      this.events.push(e);
      if (e.type !== 'hit') continue;
      if (e.owner === this.me) this.struckAt = e.tick; else this.figure(this.me).swing.clearBufferedStroke();
      this.lastHit = { owner: e.owner, tick: e.tick };
    }
    this.settle(s);
    if (this.missedAt !== null && s.tick >= this.missedAt + 4) {
      if (this.struckAt < this.missedAt - 60 && s.phase !== 'serving') this.stage.missed();
      this.missedAt = null;
    }
  }
  /** Play what the picture has reached. */
  private release(): void {
    const c = this.client!, { scene } = this;
    while (this.events.length && this.events[0].tick <= this.timeline.at + 1) this.play(this.events.shift()!, c.tick);
    if (this.events.some(e => e.type === 'rally')) return;
    const { phase, score, server } = c.latest!;
    scene.phase = phase; scene.score = score; scene.server = server;
    if (phase === 'serving' || phase === 'rally') this.winner = null;
  }
  private play(e: MatchEvent, now: number): void {
    const quiet = this.client!.menuOpen || now - e.tick > onlineMatchConfig.effectTicks;
    if (e.type === 'rally') { this.scene.score = e.score; this.scene.server = e.server; this.scene.phase = 'pointEnd'; this.win(e.winner); }
    if (quiet) return;
    if (e.type === 'hit') {
      const own = e.owner === this.me, pos = new Vector3().fromArray(e.pos);
      // A pause in the picture belongs to the contact; after it, it would be a stutter.
      const late = own && now - e.tick > onlineMatchConfig.freezeTicks;
      this.fx.emit('shuttleHit', { owner: e.owner, pos, speed: e.speed, shot: e.shot, grade: late && e.grade === 'perfect' ? 'good' : e.grade, errorMs: e.ms });
      this.fx.flush();
      this.stage.struck({ own, grade: e.grade, ms: e.ms, speed: e.speed });
    } else if (e.type === 'net') {
      this.fx.emit('shuttleNet', { pos: this.stage.shuttle.state.pos.clone(), part: 'mesh', speed: 0 }); this.fx.flush();
    } else if (e.type === 'rally') {
      if (e.at) {
        const pos = new Vector3(e.at[0], config.shuttle.corkRadius, e.at[1]);
        this.fx.emit('shuttleLanded', { pos, lastHitter: null }); this.fx.flush();
        this.stage.landed(pos);
      }
      this.feedback.pointScored([this.stage.player(e.winner).pos]);
      this.stage.called(e.fault ?? e.call);
    }
  }
  private win(side: Side): void { this.winner = side; this.wonAt = this.time; }

  // --- opponent and shuttle ---

  private moveFoe(to: number): void {
    const { track } = this.client!;
    if (!track.length || !Number.isFinite(to)) return;
    const target = Math.floor(to);
    if (this.foeTick === null || target - this.foeTick > onlineMatchConfig.maxFoeSteps) this.foeTick = target - 1;
    while (this.foeTick < target) this.stepFoe(++this.foeTick, track);
  }
  private stepFoe(tick: number, track: readonly Snapshot[]): void {
    const pl = this.stage.player(this.foe), f = this.figure(this.foe);
    const n = track.findIndex(s => s.tick >= tick), to = track[n < 0 ? track.length - 1 : n], from = n > 0 ? track[n - 1] : to;
    const near = from.placement === to.placement, late = (tick - from.tick) * DT;
    const u = near && to.tick > from.tick ? Math.min(1, Math.max(0, (tick - from.tick) / (to.tick - from.tick))) : 0;
    const now = !near && tick >= to.tick ? to : from;
    f.prev.copy(pl.pos); f.yaw = pl.facingYaw;
    pl.pos.set(now.foe[0], now.foe[1], now.foe[2]); pl.facingYaw = now.foe[3];
    if (u > 0) {
      pl.pos.x += (to.foe[0] - pl.pos.x) * u; pl.pos.y += (to.foe[1] - pl.pos.y) * u; pl.pos.z += (to.foe[2] - pl.pos.z) * u;
      pl.facingYaw += wrapAngle(to.foe[3] - pl.facingYaw) * u;
    }
    if (now.placement !== this.foePlacement) {
      this.foePlacement = now.placement;
      f.prev.copy(pl.pos); f.yaw = pl.facingYaw; f.distance = 0; f.action = 'none'; f.body.reset(); f.swing.reset(); f.serve.reset();
    }
    this.moveBody(pl, now, to, tick, late);
    // Later snapshots already know a stroke that has begun by now, and a service only once it was struck.
    let stroke: StrokeView | null = null;
    for (const s of [...(n < 0 ? [] : track.slice(n)), now]) {
      stroke = s.placement === now.placement && s.foeStroke ? strokeAt(decodeStroke(s.foeStroke), tick) : null;
      if (stroke) break;
    }
    f.swing.showStroke(pl.lungeDive.state === 'none' || pl.lungeDive.state === 'lunge' || pl.lungeDive.state === 'lungeRecover' ? stroke : null, DT);
    const i = { ...emptyIntent(), moveX: Math.hypot(pl.vel.x, pl.vel.z) > .3 ? 1 : 0, facingYaw: pl.facingYaw };
    poseSimulationFigure(pl, f, i, this.frameOf(now, this.stage.shuttle, tick, () => this.feedback.dust(pl.pos)));
  }
  private moveBody(pl: PlayerController, from: Snapshot, to: Snapshot, tick: number, late: number): void {
    const a = from.foeMove, b = to.foeMove;
    if (!a) return;
    const early = (to.tick - tick) * DT;
    const begun = b && from !== to && actionOf(b) !== actionOf(a) && actionAge(b) > 0 && actionAge(b) >= early;
    if (begun) applyMotion(pl, b, -early); else applyMotion(pl, a, Math.max(0, late));
    // A take-off between two snapshots.
    if (pl.pos.y > .02 && pl.grounded) { pl.grounded = false; pl.jump.phase = 'airborne'; if (b) pl.vel.y = b[1]; }
    if (pl.pos.y <= .001 && !pl.grounded && pl.lungeDive.state !== 'dive') { pl.grounded = true; pl.jump.phase = 'grounded'; pl.vel.y = 0; }
  }
  private frameOf(s: Snapshot, shuttle: ShuttleController, tick: number, onGroundAction: () => void): FigureStep {
    const { lastHit, winner } = this, serving = s.phase === 'serving';
    this.bodies.length = 0;
    return { dt: DT, time: this.time, reactionTime: this.time - this.wonAt, rallyWinner: winner, server: serving ? s.server : null,
      waiting: !serving && s.phase !== 'rally' && winner !== null, bot: false, assist: false, shuttle, bodies: this.bodies,
      flightAge: lastHit ? Math.max(0, tick - lastHit.tick) * DT : Infinity, onGroundAction };
  }
  /** Copy the drawn shuttle into the game's, at one point rather than between two ticks. */
  private showShuttle(alpha: number): void {
    const { timeline, stage: { shuttle } } = this, from = timeline.shuttle, latest = this.client!.latest!;
    if (from.held) timeline.hold(this.hand(from.state.pos, latest, alpha));
    timeline.position(shuttle.state.pos); shuttle.prevPos.copy(shuttle.state.pos);
    shuttle.state.vel.copy(from.state.vel); shuttle.orientation.copy(from.orientation);
    shuttle.held = from.held; shuttle.inPlay = from.inPlay; shuttle.lastHitter = from.lastHitter;
  }
  /** Before a service the shuttle stays with the server's drawn hand. */
  private hand(known: Vector3, s: Snapshot, alpha: number): Vector3 {
    const out = this.palm.copy(known);
    if (s.phase !== 'serving') return out;
    const pl = this.stage.player(s.server), f = this.figure(s.server), yaw = f.yaw + wrapAngle(pl.facingYaw - f.yaw) * alpha, side = .16 * pl.motion.hand;
    out.lerpVectors(f.prev, pl.pos, alpha);
    if (s.server === this.me) out.add(this.drift);
    out.x -= side * Math.cos(yaw) + .34 * Math.sin(yaw); out.z += side * Math.sin(yaw) - .34 * Math.cos(yaw); out.y += config.serve.tossHandY;
    return out;
  }

  private figure(side: Side): SimulationFigure { return this.stage.figure(side); }
  /** Swap in strokes that cannot reach the game's events; returns the figure's own. */
  private lend(side: Side): Pick<SimulationFigure, 'swing' | 'serve'> {
    const f = this.figure(side), { swing, serve } = f, player = this.stage.player(side);
    f.swing = new SwingSystem(player, f.rig, side === this.me ? this.own : new GameEvents(), () => .5);
    f.serve = new ServeSystem(player, f.swing, side === this.me ? this.mine : new ShuttleController(new GameEvents()), side === this.me ? this.own : new GameEvents());
    return { swing, serve };
  }
}

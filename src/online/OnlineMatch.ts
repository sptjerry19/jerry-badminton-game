import { Vector3 } from 'three';
import { config } from '../game/GameConfig';
import { Feedback, type FeedbackHooks } from '../game/Feedback';
import { GameEvents } from '../game/GameEvents';
import type { TeamCall } from '../ai/DoublesTactics';
import { doublesServiceBox } from '../court/CourtGeometry';
import { emptyIntent, other, type PlayerIntent, type SeatId, type Side } from '../game/types';
import { ROOM_SEATS, seatSide } from '../net/LobbyProtocol';
import { wrapAngle } from '../core/math';
import type { CallKind, RallyResult } from '../match/RallyReferee';
import type { FlowState } from '../match/MatchFlow';
import { MatchRules } from '../match/MatchRules';
import { decodeStroke, playMotion, strokeAt } from '../net/FigureWire';
import type { NetClient, PredictionObserver } from '../net/NetClient';
import { netConfig } from '../net/NetConfig';
import { bodyOf, copyPlayer, hitterKey, serverKey, type MatchEvent, type PlayerKey, type Snapshot } from '../net/Protocol';
import type { PlayerController } from '../player/PlayerController';
import { SquealDetector } from '../player/SquealDetector';
import { clampServeAim, oneClickServe } from '../shots/OneClickServe';
import { ServeSystem } from '../shots/ServeSystem';
import { SwingSystem, type StrokeView } from '../shots/SwingSystem';
import { ShuttleController, type BodyCapsule } from '../shuttle/ShuttleController';
import { poseSimulationFigure, restFigure, zeroSwing, type FigureStep } from '../simulation/AdvanceFigure';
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
  /** By side in singles, by seat in doubles. */
  player(key: PlayerKey): PlayerController;
  figure(key: PlayerKey): SimulationFigure;
  /** Drawn as it is; nothing else may step it during the match. */
  readonly shuttle: ShuttleController;
  readonly effects: FeedbackHooks;
  /** The server placed all players for a service. */
  placed(server: PlayerKey): void;
  struck(hit: { own: boolean; by: PlayerKey; grade: Hit['grade']; ms: number; speed: number }): void;
  /** Own stroke that met nothing. */
  missed(): void;
  landed(pos: Vector3): void;
  called(call: CallKind | NonNullable<RallyResult['fault']>): void;
}
/** Score and phase as far as the picture has got. */
export interface OnlineScene {
  phase: FlowState; score: Record<Side, number>; server: Side;
  /** Doubles only. */
  serverSeat?: SeatId; receiverSeat?: SeatId;
  /** Who of the own team should take the shuttle, and the own call in force. */
  taker?: SeatId; called?: TeamCall;
}

/**
 * Draws one online match on Game's own figures and shuttle. The server decides everything: contacts here only
 * start the own stroke and flight without waiting, and are corrected by what it reports. The own player runs
 * on the predicted clock, everybody else on the interpolated one, the shuttle between them.
 */
export class OnlineMatch implements PredictionObserver {
  readonly scene: OnlineScene = { phase: 'serving', score: { near: 0, far: 0 }, server: 'near' };
  private client: NetClient | null = null;
  private timeline: ShuttleTimeline;
  private readonly me: PlayerKey;
  /** Everybody drawn from the server's word: the opponent, or partner and opponents. */
  private readonly others: readonly PlayerKey[];
  private readonly original: ReadonlyMap<PlayerKey, Pick<SimulationFigure, 'swing' | 'serve'>>;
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
  private lastHit: { tick: number } | null = null;
  private seen = -1;
  private lastEvent = -1;
  private events: MatchEvent[] = [];
  private placement: number | null = null;
  private readonly foePlacement = new Map<PlayerKey, number>();
  private foeTick: number | null = null;
  private time = 0;
  private idle = 0;
  private winner: Side | null = null;
  private wonAt = 0;
  private readonly drift = new Vector3();
  private readonly palm = new Vector3();

  /** `seat`: the own one, in doubles only. */
  constructor(private readonly session: OnlineSession, private readonly side: Side, private readonly stage: OnlineMatchStage, private readonly seat?: SeatId) {
    this.me = seat ?? side;
    this.others = seat ? ROOM_SEATS.doubles.filter(s => s !== seat) : [other(side)];
    this.timeline = new ShuttleTimeline(side, this.me);
    this.mine = new ShuttleController(this.own);
    this.feedback = new Feedback(this.fx, stage.effects);
    this.original = new Map([this.me, ...this.others].map(key => [key, this.lend(key)]));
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
    // The partner's shuttle belongs to their racket, unless this player goes for it after all.
    const { taker } = c.latest!, partner = taker !== undefined && taker !== this.me && this.figure(this.me).swing.state === 'ready';
    const from = (keys: readonly PlayerKey[]) => Math.max(1, keys.reduce((sum, key) => sum + Math.abs(this.stage.player(key).pos.z), 0) / keys.length - .4);
    const here = from([partner ? taker : this.me]), there = from(this.others.filter(key => this.sideOf(key) !== this.side));
    this.timeline.advance(own, c.foeTick - 1 + alpha, this.side === 'near' ? { near: here, far: there } : { near: there, far: here }, seconds, partner);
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
      for (const key of this.original.keys()) {
        const pl = this.stage.player(key), f = this.figure(key);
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
    for (const [key, own] of this.original) {
      const f = this.figure(key), p = this.stage.player(key);
      Object.assign(f, own);
      restFigure(p, f);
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
    if (s.phase === 'serving' && serverKey(s) === this.me && s.winner === null) {
      if (this.seat) {
        // The doubles step on the server has the one-click service built in.
        clampServeAim(i.aim, doublesServiceBox(other(this.side), this.rules.serviceCourt()));
        f.serve.copyLockedAim(i.aim);
        i.powerPressed ||= i.softPressed;
      } else oneClickServe(i, this.rules.receiverBox(), f.serve, this.mine);
      const before = f.serve.state;
      f.serve.update(DT, pl.lungeDive.state === 'none' ? i : zeroSwing(i), Boolean(this.seat));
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
    if (this.contact) { this.guess(tick, false); this.lastHit = { tick }; }
    if (pl.landedThisStep) this.feedback.dust(pl.pos);
    const squeak = this.squeal.update(DT, pl.vel, pl.grounded);
    if (squeak !== null) this.feedback.squeak(squeak);
    this.remember(tick);
  }
  private guess(tick: number, toss: boolean): void { this.timeline.predict(tick, this.mine.state, toss); }
  private follow(from: ShuttleController): void {
    const { mine } = this;
    mine.state.pos.copy(from.state.pos); mine.state.vel.copy(from.state.vel); mine.prevPos.copy(from.prevPos);
    mine.held = from.held; mine.inPlay = from.inPlay; mine.lastHitter = from.lastHitter; mine.lastHitterSeat = from.lastHitterSeat;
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
      if (known) { if (theirs.finish < 1 && !this.timeline.guessing && hitterKey(s) === this.me) swing.forfeit(); return; }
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
    this.timeline = new ShuttleTimeline(this.side, this.me);
    const s = client.latest!;
    // What happened before this client is not played again.
    this.lastEvent = s.events.at(-1)?.id ?? 0;
    const last = s.events.filter(e => e.type === 'rally').at(-1);
    if (last && s.phase !== 'serving' && s.phase !== 'rally') this.win(last.winner);
    this.events = []; this.seen = -1; this.placement = this.foeTick = null; this.foePlacement.clear(); this.strokes = []; this.missedAt = null;
    this.stage.figure(this.me).swing.reset();
  }
  private take(s: Snapshot): void {
    this.seen = s.tick;
    Object.assign(this.rules.score, s.score); this.rules.server = s.server;
    if (s.placement !== this.placement) {
      this.placement = s.placement;
      const f = this.figure(this.me);
      f.swing.reset(); f.distance = 0; f.action = 'none'; f.body.reset(); this.resetServe(this.me, s);
      this.strokes = []; this.missedAt = null;
      this.stage.placed(serverKey(s));
    }
    this.timeline.receive(s);
    for (const e of s.events) {
      if (e.id <= this.lastEvent) continue;
      this.lastEvent = e.id;
      this.events.push(e);
      if (e.type !== 'hit') continue;
      // A shuttle the partner took is no miss.
      if (e.owner === this.side) this.struckAt = e.tick;
      if ((e.seat ?? e.owner) !== this.me) this.figure(this.me).swing.clearBufferedStroke();
      this.lastHit = { tick: e.tick };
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
    const { phase, score, server, serverSeat, receiverSeat, taker, call } = c.latest!;
    Object.assign(scene, { phase, score, server, serverSeat, receiverSeat, taker, called: call?.[0] === this.seat ? call?.[1] : undefined });
    if (phase === 'serving' || phase === 'rally') this.winner = null;
  }
  private play(e: MatchEvent, now: number): void {
    const quiet = this.client!.menuOpen || now - e.tick > onlineMatchConfig.effectTicks;
    if (e.type === 'rally') { this.scene.score = e.score; this.scene.server = e.server; this.scene.phase = 'pointEnd'; this.win(e.winner); }
    if (quiet) return;
    if (e.type === 'hit') {
      const by = e.seat ?? e.owner, own = by === this.me, pos = new Vector3().fromArray(e.pos);
      // A pause in the picture belongs to the contact; after it, it would be a stutter.
      const late = own && now - e.tick > onlineMatchConfig.freezeTicks;
      this.fx.emit('shuttleHit', { owner: e.owner, pos, speed: e.speed, shot: e.shot, grade: late && e.grade === 'perfect' ? 'good' : e.grade, errorMs: e.ms });
      this.fx.flush();
      this.stage.struck({ own, by, grade: e.grade, ms: e.ms, speed: e.speed });
    } else if (e.type === 'net') {
      this.fx.emit('shuttleNet', { pos: this.stage.shuttle.state.pos.clone(), part: 'mesh', speed: 0 }); this.fx.flush();
    } else if (e.type === 'rally') {
      if (e.at) {
        const pos = new Vector3(e.at[0], config.shuttle.corkRadius, e.at[1]);
        this.fx.emit('shuttleLanded', { pos, lastHitter: null }); this.fx.flush();
        this.stage.landed(pos);
      }
      this.feedback.pointScored([this.me, ...this.others].filter(key => this.sideOf(key) === e.winner).map(key => this.stage.player(key).pos));
      this.stage.called(e.fault ?? e.call);
    }
  }
  private win(side: Side): void { this.winner = side; this.wonAt = this.time; }

  // --- the others and the shuttle ---

  private moveFoe(to: number): void {
    const { track } = this.client!;
    if (!track.length || !Number.isFinite(to)) return;
    const target = Math.floor(to);
    if (this.foeTick === null || target - this.foeTick > onlineMatchConfig.maxFoeSteps) this.foeTick = target - 1;
    while (this.foeTick < target) { this.foeTick++; for (const key of this.others) this.stepFoe(key, this.foeTick, track); }
  }
  private stepFoe(key: PlayerKey, tick: number, track: readonly Snapshot[]): void {
    const pl = this.stage.player(key), f = this.figure(key);
    const n = track.findIndex(s => s.tick >= tick), to = track[n < 0 ? track.length - 1 : n], from = n > 0 ? track[n - 1] : to;
    const near = from.placement === to.placement, late = (tick - from.tick) * DT;
    const u = near && to.tick > from.tick ? Math.min(1, Math.max(0, (tick - from.tick) / (to.tick - from.tick))) : 0;
    const now = !near && tick >= to.tick ? to : from, body = bodyOf(now, key), next = bodyOf(to, key);
    f.prev.copy(pl.pos); f.yaw = pl.facingYaw;
    pl.pos.set(body.at[0], body.at[1], body.at[2]); pl.facingYaw = body.at[3];
    if (u > 0) {
      pl.pos.x += (next.at[0] - pl.pos.x) * u; pl.pos.y += (next.at[1] - pl.pos.y) * u; pl.pos.z += (next.at[2] - pl.pos.z) * u;
      pl.facingYaw += wrapAngle(next.at[3] - pl.facingYaw) * u;
    }
    if (now.placement !== this.foePlacement.get(key)) {
      this.foePlacement.set(key, now.placement);
      f.prev.copy(pl.pos); f.yaw = pl.facingYaw; f.distance = 0; f.action = 'none'; f.body.reset(); f.swing.reset(); this.resetServe(key, now);
    }
    if (body.move) playMotion(pl, body.move, next.move, late, (to.tick - tick) * DT);
    // Later snapshots already know a stroke that has begun by now, and a service only once it was struck.
    let stroke: StrokeView | null = null;
    for (const s of [...(n < 0 ? [] : track.slice(n)), now]) {
      const wire = s.placement === now.placement ? bodyOf(s, key).stroke : undefined;
      stroke = wire ? strokeAt(decodeStroke(wire), tick) : null;
      if (stroke) break;
    }
    f.swing.showStroke(pl.lungeDive.state === 'none' || pl.lungeDive.state === 'lunge' || pl.lungeDive.state === 'lungeRecover' ? stroke : null, DT);
    const i = { ...emptyIntent(), moveX: Math.hypot(pl.vel.x, pl.vel.z) > .3 ? 1 : 0, facingYaw: pl.facingYaw };
    poseSimulationFigure(pl, f, i, this.frameOf(now, this.stage.shuttle, tick, () => this.feedback.dust(pl.pos)));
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
    shuttle.held = from.held; shuttle.inPlay = from.inPlay; shuttle.lastHitter = from.lastHitter; shuttle.lastHitterSeat = from.lastHitterSeat;
  }
  /** In doubles only one of the pair holds the shuttle. */
  private resetServe(key: PlayerKey, s: Snapshot): void {
    const { serve } = this.figure(key);
    serve.reset();
    if (this.seat && serverKey(s) !== key) serve.state = 'done';
  }
  /** Before a service the shuttle stays with the server's drawn hand. */
  private hand(known: Vector3, s: Snapshot, alpha: number): Vector3 {
    const out = this.palm.copy(known);
    if (s.phase !== 'serving') return out;
    const server = serverKey(s), pl = this.stage.player(server), f = this.figure(server), yaw = f.yaw + wrapAngle(pl.facingYaw - f.yaw) * alpha, side = .16 * pl.motion.hand;
    out.lerpVectors(f.prev, pl.pos, alpha);
    if (server === this.me) out.add(this.drift);
    out.x -= side * Math.cos(yaw) + .34 * Math.sin(yaw); out.z += side * Math.sin(yaw) - .34 * Math.cos(yaw); out.y += config.serve.tossHandY;
    return out;
  }

  private figure(key: PlayerKey): SimulationFigure { return this.stage.figure(key); }
  private sideOf(key: PlayerKey): Side { return key === 'near' || key === 'far' ? key : seatSide('doubles', key); }
  /** Swap in strokes that cannot reach the game's events; returns the figure's own. */
  private lend(key: PlayerKey): Pick<SimulationFigure, 'swing' | 'serve'> {
    const f = this.figure(key), { swing, serve } = f, player = this.stage.player(key);
    f.swing = new SwingSystem(player, f.rig, key === this.me ? this.own : new GameEvents(), () => .5);
    f.serve = new ServeSystem(player, f.swing, key === this.me ? this.mine : new ShuttleController(new GameEvents()), key === this.me ? this.own : new GameEvents());
    return { swing, serve };
  }
}

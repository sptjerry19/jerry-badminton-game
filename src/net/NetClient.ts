import { Vector3 } from 'three';
import { config } from '../game/GameConfig';
import type { GameEvents } from '../game/GameEvents';
import { other, type CharacterId, type PlayerIntent, type SeatId, type Side } from '../game/types';
import type { FlowState } from '../match/MatchFlow';
import { PlayerController } from '../player/PlayerController';
import { motionStyles } from '../player/MotionStyle';
import { SwingSystem } from '../shots/SwingSystem';
import { ShuttleController } from '../shuttle/ShuttleController';
import { predictLanding } from '../shuttle/ShuttlePhysics';
import { predictTimingCue } from '../ui/TimingCue';
import { netConfig } from './NetConfig';
import {
  applyPlayer, BUTTON, CommandTimeline, encodeCommand, heldOnly, neutralInput, PROTOCOL_VERSION, quantize, serverKey, toIntent,
  type ButtonName, type ClientPacket, type Command, type MatchEvent, type NetInput, type PlayerKey, type Snapshot,
} from './Protocol';

const DT = 1 / netConfig.tickRate;
const STROKES = BUTTON.powerPressed | BUTTON.softPressed;
const RELEASES = BUTTON.powerReleased | BUTTON.softReleased;
/** How long the server keeps a waiting stroke. */
const COMBO_TICKS = config.swing.inputBufferSeconds * netConfig.tickRate;
const SILENT = { emit() {} } as unknown as GameEvents;

export interface NetClientOptions {
  match: string;
  side: Side;
  /** Doubles only: which of the pair on that side. */
  seat?: SeatId;
  /** Own character, whose racket hand and motion the server uses; without it Kai near and Mai far. */
  character?: CharacterId;
  /** Hand one packet to whatever transport is in use; it may be lost. */
  send(packet: ClientPacket): void;
}

/** Follows the prediction tick by tick, to animate the own player from the same input. Replays after a correction are not shown to it. */
export interface PredictionObserver {
  /** Before the body and shuttle move; the intent is its own copy. */
  before(intent: PlayerIntent, tick: number): void;
  /** After both have moved. */
  after(tick: number): void;
}

/** What one frame should show; plain copies, safe to keep. */
export interface NetView {
  me: Vector3;
  foe: Vector3;
  foeYaw: number;
  shuttle: Vector3;
  phase: FlowState;
  score: Record<Side, number>;
  server: Side;
  rally: number;
  winner: Side | null;
}

const quantile = (a: number[], q: number): number => [...a].sort((x, y) => x - y)[Math.max(0, Math.ceil(a.length * q) - 1)] ?? 0;
const p95 = (a: number[]): number => quantile(a, 0.95);
const lerp = (a: number, b: number, f: number): number => a + (b - a) * f;

/**
 * One player's end of an online match. Own movement and the shuttle's flight are predicted at the tick
 * the server will reach when the input arrives; everybody else is interpolated; only the server scores.
 */
export class NetClient {
  /** Predicted own body, before visual smoothing. */
  readonly player: PlayerController;
  /** Predicted shuttle. It never decides a hit or a point. */
  readonly shuttle = new ShuttleController(SILENT);
  readonly pending: Command[] = [];
  /** Every rally the server has called, in order. */
  readonly rallies: Extract<MatchEvent, { type: 'rally' }>[] = [];
  /** Effects to play since the last drain; missed ones are never queued late. */
  readonly effects: MatchEvent[] = [];
  latest: Snapshot | null = null;
  /** Predicted server tick; 0 until the clock is known. */
  tick = 0;
  menuOpen = false;
  observer: PredictionObserver | null = null;
  /** The own player's name on the wire. */
  private readonly key: PlayerKey;
  private local = 0;
  private packet = 0;
  private seq = 0;
  private lastEvent = 0;
  private input: NetInput;
  private edges = 0;
  private sent: NetInput;
  private acked: NetInput;
  private lastAimAt = -Infinity;
  private urgent = false;
  private freezeUntil = 0;
  private frozen: NetView | null = null;
  /** Server tick at which the opponent is drawn. */
  foeTick = -Infinity;
  /** Recent snapshots, oldest first. */
  readonly track: Snapshot[] = [];
  private readonly sentAt = new Map<number, number>();
  private readonly issuedAt = new Map<number, number>();
  private readonly upstream: number[] = [];
  private readonly downstream: number[] = [];
  /** Answers only "may E smash now?", by the server's own rule; it never swings. */
  private readonly stroke: SwingSystem;
  /** Space + E: the server holds the jump back until its top meets the shuttle. Tick of the press while waiting. */
  private comboAt: number | null = null;
  /** The same press, kept until a snapshot shows the jump, so replays can take it up again. */
  private combo: number | null = null;
  private readonly playerOffset = new Vector3();
  private readonly shuttleOffset = new Vector3();
  private readonly corrections: number[] = [];
  private readonly ackTicks: number[] = [];
  private readonly rttTicks: number[] = [];

  constructor(private readonly options: NetClientOptions) {
    this.key = options.seat ?? options.side;
    this.player = new PlayerController(options.side === 'near' ? 'kai' : 'mai', options.side, options.seat);
    this.player.motion = motionStyles[options.character ?? this.player.id];
    this.stroke = new SwingSystem(this.player, {} as never, SILENT, () => 0);
    const yaw = this.player.facingYaw;
    this.input = neutralInput(yaw);
    this.sent = quantize(this.input);
    this.acked = this.sent;
  }

  /** Update stick, aim, facing or held buttons; ignored while the menu is open. */
  set(change: Partial<NetInput>): void { if (!this.menuOpen) Object.assign(this.input, change); }

  /** Latch a one-tick action until the next simulated tick. */
  press(name: ButtonName): void { if (!this.menuOpen) this.edges |= BUTTON[name]; }

  /** Freeze this screen and let go of all controls. The match itself keeps running. */
  openMenu(): void {
    if (this.menuOpen) return;
    this.frozen = this.latest && this.view();
    this.input = { ...neutralInput(this.input.yaw), aimX: this.input.aimX, aimZ: this.input.aimZ };
    this.edges = BUTTON.cancel;
    this.effects.length = 0;
    this.menuOpen = true;
  }

  /** Return to the live state; nothing that happened meanwhile is replayed. */
  closeMenu(): void { this.menuOpen = false; this.frozen = null; this.freezeUntil = 0; }

  /** Whether leaving now abandons a running match, so the UI must warn first. */
  get leaveNeedsWarning(): boolean { return this.latest !== null && this.latest.winner === null; }

  /** Advance the local clock by one 1/120 s tick. Call at real time even when the view is frozen. */
  advance(): void {
    this.local++;
    const c = netConfig.client;
    if (this.latest && this.upstream.length) {
      const target = this.local + quantile(this.upstream, c.leadQuantile) + c.leadSafetyTicks;
      let steps = 1;
      const behind = target - (this.tick + 1);
      if (Math.abs(behind) > c.clockJumpTicks) this.tick = target - 1;
      else if (behind !== 0 && this.local % c.clockSlewTicks === 0) steps = behind > 0 ? 2 : 0;
      while (steps-- > 0) this.step();
    }
    const fade = Math.exp(-DT / c.smoothingSeconds);
    this.playerOffset.multiplyScalar(fade); this.shuttleOffset.multiplyScalar(fade);
    if (this.urgent || this.local % c.sendEveryTicks === 0) this.flush();
  }

  /** Take a server snapshot. Late, repeated or foreign ones change nothing but clock estimates. */
  receive(s: Snapshot): void {
    if (s.v !== PROTOCOL_VERSION || s.match !== this.options.match) return;
    for (const [id, tick] of s.echoes) {
      const at = this.sentAt.get(id);
      if (at === undefined) continue;
      this.sentAt.delete(id);
      this.sample(this.upstream, tick - at);
      this.rttTicks.push(this.local - at - Math.max(0, s.tick - tick));
    }
    this.sample(this.downstream, s.tick - this.local);
    if (this.latest && s.tick <= this.latest.tick) return;
    const placed = this.latest?.placement !== s.placement;
    this.latest = s;
    this.track.push(s);
    while (this.track.length > 32) this.track.shift();
    for (const e of s.events) if (e.id === this.lastEvent + 1) this.accept(e);
    this.reconcile(s, placed);
  }

  /** Current picture; during hit-stop or an open menu it stays still. */
  view(): NetView {
    if (this.frozen && (this.menuOpen || this.local < this.freezeUntil)) return this.frozen;
    this.frozen = null;
    return this.live();
  }

  /** The picture at this moment, whatever is frozen. */
  live(): NetView {
    const s = this.latest;
    if (!s) throw new Error('No snapshot received yet');
    const foe = this.foePose();
    return {
      me: this.player.pos.clone().add(this.playerOffset),
      foe: new Vector3(foe[0], foe[1], foe[2]), foeYaw: foe[3],
      shuttle: this.shuttle.state.pos.clone().add(this.shuttleOffset),
      phase: s.phase, score: s.score, server: s.server, rally: s.rally, winner: s.winner,
    };
  }

  /** Typical round trip of the last seconds, without the server's own waiting; null until there are a few answers. */
  get rttMs(): number | null { return this.rttTicks.length >= 3 ? quantile(this.rttTicks.slice(-netConfig.client.clockSamples), .5) * 1000 / netConfig.tickRate : null; }

  /** Measured sync quality, in milliseconds and metres. */
  stats() {
    const ms = 1000 / netConfig.tickRate;
    return {
      commands: this.seq,
      corrections: this.corrections.length,
      correctionP95Metres: p95(this.corrections),
      correctionMaxMetres: this.corrections.reduce((a, b) => Math.max(a, b), 0),
      /** From an input to the server's confirmation; own movement itself is shown on the same tick. */
      inputAckP95Ms: p95(this.ackTicks) * ms,
      rttP95Ms: p95(this.rttTicks) * ms,
      leadTicks: this.latest ? this.tick - this.latest.tick : 0,
    };
  }

  private sample(list: number[], value: number): void {
    list.push(value);
    if (list.length > netConfig.client.clockSamples) list.shift();
  }

  private accept(e: MatchEvent): void {
    this.lastEvent = e.id;
    if (e.type === 'rally') this.rallies.push(e);
    // After a reconnect the whole match arrives at once, before this client's own clock is set.
    if (this.menuOpen || Math.max(this.tick, this.latest!.tick) - e.tick > netConfig.client.effectMaxAgeTicks) return;
    this.effects.push(e);
    if (e.type === 'hit' && (e.seat ?? e.owner) === this.key && e.grade === 'perfect') {
      const { hitStopPerfect, hitStopPerfectSmash } = config.fx;
      this.frozen = this.view();
      this.freezeUntil = this.local + (e.shot === 'jumpSmash' ? hitStopPerfectSmash : hitStopPerfect) * netConfig.tickRate;
    }
  }

  private step(): void {
    this.tick++;
    const input = quantize({ ...this.input, buttons: this.input.buttons | this.edges });
    const s = this.latest!;
    if (s.winner === null) {
      const changed = this.edges !== 0 || input.buttons !== this.sent.buttons
        || input.moveX !== this.sent.moveX || input.moveY !== this.sent.moveY;
      const turned = input.aimX !== this.sent.aimX || input.aimZ !== this.sent.aimZ || input.yaw !== this.sent.yaw;
      if (this.pending.length < netConfig.server.maxPendingCommands
        && (changed || turned && this.tick - this.lastAimAt >= netConfig.client.sendEveryTicks)) {
        this.pending.push({ seq: ++this.seq, tick: Math.max(this.tick, this.pending.at(-1)?.tick ?? 0), rally: s.rally, ...input });
        this.issuedAt.set(this.seq, this.local);
        this.lastAimAt = this.tick;
        this.sent = heldOnly(input);
        if (this.edges) this.urgent = true;
        this.edges = 0;
        this.play(input);
        return;
      }
    }
    this.play(this.sent);
  }
  private play(input: NetInput): void {
    this.observer?.before(toIntent(input), this.tick);
    this.predict(input, this.tick);
    this.observer?.after(this.tick);
  }

  /** One tick of the parts the client may guess: own movement and free flight. */
  private predict(input: NetInput, tick: number): void {
    const s = this.latest!, pl = this.player, sh = this.shuttle;
    let intent = toIntent(input);
    if (s.phase !== 'serving' && s.phase !== 'rally') intent = toIntent(neutralInput(pl.facingYaw));
    // The server's partner stands still for the whole service.
    if (s.phase === 'serving' && s.server === pl.side && (!sh.held || serverKey(s) !== this.key)) intent.lungePressed = false;
    if (s.phase === 'rally') {
      if (input.buttons & STROKES) pl.swingSpeedMul = config.movement.swingSpeedMul;
      if (input.buttons & RELEASES) pl.swingSpeedMul = 1;
      this.timeJump(intent, tick);
    } else this.comboAt = null;
    const target = intent.lungePressed && pl.lungeDive.state === 'none' && sh.inPlay && !sh.held
      && sh.lastHitter === other(pl.side) ? predictLanding(sh.state, config.shuttle) : null;
    pl.step(DT, intent, target && target.pos.z * (pl.side === 'near' ? 1 : -1) > 0 ? target : null);
    sh.step(DT, []);
  }

  private get grounded(): boolean { return this.player.grounded && this.player.jump.phase === 'grounded'; }

  /** The jump half of SwingSystem's Space + E: hold the press back, then jump when the smash fits. */
  private timeJump(i: PlayerIntent, tick: number): void {
    const pl = this.player, free = pl.lungeDive.state === 'none';
    if (i.smashPressed && !i.cancel && free && this.stroke.canKeyboardSmash(this.shuttle)) {
      this.combo = this.comboAt = i.jumpPressed && this.grounded ? tick : null;
      if (this.comboAt !== null) i.jumpPressed = false;
    } else if (this.comboAt !== null && (i.cancel || i.jumpPressed || i.powerPressed || i.softPressed || !free)) {
      this.combo = this.comboAt = null;
    }
    if (this.comboAt === null) return;
    if (!this.grounded || tick - this.comboAt > COMBO_TICKS || !this.stroke.canKeyboardSmash(this.shuttle)) { this.comboAt = null; return; }
    const { startup, height, gravity } = config.jump;
    // Same horizon as SwingSystem.advanceKeyboardStroke.
    const horizonSeconds = startup + Math.sqrt(2 * height / gravity) + 0.045;
    if (predictTimingCue({ shuttle: this.shuttle.state, playerPos: pl.pos, playerYaw: i.facingYaw, side: pl.side,
      keyboardSmash: 'air', horizonSeconds, jumpStartsAfter: startup })) { i.jumpPressed = true; this.comboAt = null; }
  }

  /** Restart from the server's state and re-apply every input it has not used yet. */
  private reconcile(s: Snapshot, placed: boolean): void {
    while (this.pending.length && this.pending[0].seq <= s.ack) {
      const c = this.pending.shift()!;
      this.acked = heldOnly(c);
      this.ackTicks.push(this.local - this.issuedAt.get(c.seq)!);
      this.issuedAt.delete(c.seq);
    }
    const before = this.player.pos.clone(), shuttleBefore = this.shuttle.state.pos.clone();
    applyPlayer(this.player, s.own);
    const { pos, vel, hitter, live, held } = s.shuttle;
    this.shuttle.hold(new Vector3().fromArray(pos));
    if (!held) this.shuttle.release(new Vector3().fromArray(vel));
    this.shuttle.inPlay = live; this.shuttle.lastHitter = hitter; this.shuttle.lastHitterSeat = s.shuttle.seat;
    if (this.combo !== null && s.tick >= this.combo && (!this.grounded || s.tick - this.combo > COMBO_TICKS)) this.combo = null;
    this.comboAt = this.combo !== null && s.tick >= this.combo ? this.combo : null;
    const replay = new CommandTimeline([...this.pending], this.acked);
    for (let t = s.tick + 1; t <= this.tick; t++) this.predict(replay.take(t, s.rally), t);
    this.tick = Math.max(this.tick, s.tick);
    if (placed) { this.playerOffset.set(0, 0, 0); this.shuttleOffset.set(0, 0, 0); return; }
    const moved = before.distanceTo(this.player.pos);
    if (moved > netConfig.client.correctionMetres) this.corrections.push(moved);
    this.smooth(this.playerOffset, before.sub(this.player.pos), netConfig.client.playerSnapMetres);
    this.smooth(this.shuttleOffset, shuttleBefore.sub(this.shuttle.state.pos), netConfig.client.shuttleSnapMetres);
  }

  private smooth(offset: Vector3, jump: Vector3, limit: number): void {
    if (offset.add(jump).length() > limit) offset.set(0, 0, 0);
  }

  private foePose(): Snapshot['foe'] {
    const at = this.local + Math.max(...this.downstream) - netConfig.client.interpolationTicks;
    this.foeTick = Math.max(this.foeTick, at);
    const n = this.track.findIndex(f => f.tick > this.foeTick);
    if (n < 0) return this.track.at(-1)!.foe;
    if (n === 0) return this.track[0].foe;
    const from = this.track[n - 1], to = this.track[n], a = from.foe, b = to.foe;
    if (from.placement !== to.placement) return a;
    const f = (this.foeTick - from.tick) / (to.tick - from.tick);
    const turn = Math.atan2(Math.sin(b[3] - a[3]), Math.cos(b[3] - a[3]));
    return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f), a[3] + turn * f];
  }

  private flush(): void {
    this.urgent = false;
    const id = ++this.packet;
    this.sentAt.set(id, this.local);
    this.sentAt.delete(id - 256);
    this.options.send({ v: PROTOCOL_VERSION, match: this.options.match, id, event: this.lastEvent,
      commands: this.pending.map(encodeCommand) });
  }
}

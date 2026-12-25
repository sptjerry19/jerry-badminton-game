import { Vector3 } from 'three';
import { config } from '../game/GameConfig';
import type { GameEvents } from '../game/GameEvents';
import { other, type Side } from '../game/types';
import { netConfig } from '../net/NetConfig';
import { hitterKey, serverKey, type PlayerKey, type Snapshot } from '../net/Protocol';
import { ShuttleController } from '../shuttle/ShuttleController';
import { integrateShuttle, simulateUntil, type ShuttleState } from '../shuttle/ShuttlePhysics';

const DT = 1 / netConfig.tickRate;
const SILENT = { emit() {} } as unknown as GameEvents;

/** How the drawn shuttle travels between the two players' clocks. Times are ticks, rates are ticks per tick. */
export const timelineConfig = {
  /** Slowest and fastest the shuttle may appear to fly while it changes clocks. */
  minRate: 0.4, maxRate: 2.5,
  /** Used once an expected stroke of the opponent has not come. */
  idleRate: 0.6,
  /** The shuttle is back on the own clock after this share of its flight here. */
  catchUpShare: 0.7,
  /** The opponent is expected to strike after this share of the way to them: early costs less than late. */
  reachShare: 0.85,
  /** An own stroke the server has not confirmed this long after it is taken back. */
  patience: 10,
  /** A clock jump above this is followed at once. */
  jump: 60,
  /** Corrections fade with this time constant; larger ones than the limit are cut. */
  smoothingSeconds: 0.1, snapMetres: 2.5,
};
const sign = (side: Side): number => side === 'near' ? 1 : -1;

/**
 * Where to draw the shuttle. The own player is drawn ahead of the server and the opponent behind it, so a
 * shuttle on either clock would miss one of the two rackets. This one leaves the own racket on the own clock,
 * arrives at the opponent's on theirs, and changes over in flight. In doubles the partner is on the opponents'
 * clock too. It decides nothing.
 */
export class ShuttleTimeline {
  /** The shuttle at the end of tick `tick`; use `position()` for what to draw. */
  readonly shuttle = new ShuttleController(SILENT);
  /** Tick shown now, with its fraction. */
  at = 0;
  private tick = 0;
  private own = 0;
  private started = false;
  private dead = false;
  /** The own player serves next. */
  private serving = true;
  /** Who struck last, as drawn. */
  private hitter: PlayerKey | null = null;
  private partner = false;
  private placement = -1;
  private queue: Snapshot[] = [];
  private guess: { tick: number; toss: boolean } | null = null;
  /** Own strokes that turned out wrong; the caller reads and clears it. */
  rejected = false;
  private hitAt = 0;
  /** Expected tick of the next contact. */
  private due = Infinity;
  private readonly offset = new Vector3();

  /** `key`: the own player's name on the wire, a seat in doubles. */
  constructor(private readonly me: Side, private readonly key: PlayerKey = me) {}

  /** An own stroke or toss is shown that the server has not confirmed yet. */
  get guessing(): boolean { return this.guess !== null; }

  /** Take one new snapshot; call in order, each once. */
  receive(s: Snapshot): void {
    if (this.guess) {
      const same = s.placement === this.placement;
      if (same && !(this.guess.toss ? !s.shuttle.held : hitterKey(s) === this.key)) {
        if (s.tick < this.guess.tick + timelineConfig.patience) return;
        this.rejected = true;
      }
      this.guess = null;
    }
    this.queue.push(s);
  }
  /** Show an own toss or contact now, before the server knows of it. */
  predict(tick: number, state: ShuttleState, toss: boolean): void {
    while (this.tick < tick) this.step();
    const before = this.end();
    this.queue.length = 0;
    this.guess = { tick, toss };
    this.at = this.tick = this.own = tick;
    this.write(state, toss ? null : this.me, toss ? null : this.key, true, false);
    this.shift(before);
  }
  /** Keep a held shuttle in the hand of the figure that is drawn. */
  hold(pos: Vector3): void { if (this.shuttle.held) { this.shuttle.state.pos.copy(pos); this.shuttle.prevPos.copy(pos); this.offset.set(0, 0, 0); } }

  /** Move on to the own clock `own` while the opponent is drawn at `foe`; `reach` gives each side's distance from the net, `partner` says that a shuttle on its way here is the partner's. */
  advance(own: number, foe: number, reach: Readonly<Record<Side, number>>, seconds: number, partner = false): void {
    this.partner = partner;
    const passed = own - this.own, latest = this.queue.at(-1);
    this.own = own;
    if (!this.started) {
      if (!latest) return;
      this.started = true;
      this.at = serverKey(latest) === this.key || latest.phase !== 'serving' ? own : Math.min(own, foe);
      this.tick = Math.ceil(this.at);
      // Whatever is known by then; the newest one when everything is ahead.
      if (this.queue[0].tick > this.tick) this.tick = Math.ceil(this.at = this.queue[0].tick);
    } else if (passed > timelineConfig.jump || passed < -timelineConfig.jump) this.at = own;
    // A new service of the own player is set up at once, like the player.
    else if (latest && latest.placement !== this.placement && serverKey(latest) === this.key) this.at = own;
    else this.at = Math.max(this.at, this.next(own, Math.min(foe, own), Math.max(0, passed)));
    this.offset.multiplyScalar(Math.exp(-seconds / timelineConfig.smoothingSeconds));
    this.reachTick(Math.max(this.tick, Math.ceil(this.at)), reach);
  }
  /** Position to draw at `at`. */
  position(out: Vector3): Vector3 { return this.shuttle.renderPosition(this.at - (this.tick - 1), out).add(this.offset); }

  /** The next value of `at`. */
  private next(own: number, foe: number, passed: number): number {
    const { at, shuttle } = this, c = timelineConfig;
    const toFoe = !this.dead && (shuttle.lastHitter ? shuttle.inPlay && (shuttle.lastHitter === this.me || this.partner) : !this.serving);
    if (!toFoe) {
      if (this.dead || !shuttle.inPlay) return Math.min(own, at + passed * 1.5);
      if (!shuttle.lastHitter || !Number.isFinite(this.due)) return own;
      const goal = this.hitAt + (this.due - this.hitAt) * c.catchUpShare, left = goal - (own - passed);
      const rate = left > passed ? (goal - at) / left : c.maxRate;
      return Math.min(own, at + passed * Math.min(c.maxRate, Math.max(1, rate)));
    }
    // A held shuttle can wait unseen.
    if (shuttle.held) return Math.max(foe, at);
    if (!shuttle.lastHitter) return Math.max(foe, at + passed * c.idleRate);
    const stroke = this.queue.find(s => s.tick > at && (hitterKey(s) !== this.hitter || !s.shuttle.live))?.tick;
    const due = stroke ?? this.due, left = due - (foe - passed);
    const rate = left > 0 ? (due - at) / left : 1;
    const to = at + passed * Math.min(1, Math.max(at < due ? c.minRate : c.idleRate, rate));
    // Never bounce off a racket that is not there yet.
    return Math.max(foe, stroke !== undefined && foe < stroke ? Math.min(to, stroke - .01) : to);
  }
  private reachTick(tick: number, reach: Readonly<Record<Side, number>>): void {
    while (this.queue.length && this.queue[0].tick <= tick) {
      const s = this.queue.shift()!, { shuttle } = this;
      while (this.tick < s.tick) this.step();
      const before = this.end();
      const { pos, vel, hitter, live, held } = s.shuttle;
      const fresh = this.placement !== s.placement, struck = live && hitter !== null && hitter !== shuttle.lastHitter;
      this.placement = s.placement; this.serving = serverKey(s) === this.key;
      const ahead = this.tick - s.tick;
      this.write({ pos: new Vector3().fromArray(pos), vel: new Vector3().fromArray(vel) }, hitter, hitterKey(s), live, held);
      this.tick = s.tick;
      for (let n = 0; n < ahead; n++) this.step();
      if (fresh) this.offset.set(0, 0, 0); else this.shift(before);
      if (struck) this.expect(s, reach);
    }
    while (this.tick < tick) this.step();
    if (this.shuttle.lastHitter === this.me && this.due < this.hitAt) this.due = this.arrival(this.tick, this.shuttle.state, other(this.me), reach);
  }
  private expect(s: Snapshot, reach: Readonly<Record<Side, number>>): void {
    this.hitAt = s.tick;
    this.due = this.arrival(this.tick, this.shuttle.state, other(s.shuttle.hitter!), reach);
  }
  /** When the shuttle gets to a player, or to the floor before them. */
  private arrival(tick: number, state: ShuttleState, to: Side, reach: Readonly<Record<Side, number>>): number {
    const end = simulateUntil({ pos: state.pos.clone(), vel: state.vel.clone() }, config.shuttle,
      p => p.z * sign(to) >= reach[to] || p.y <= config.shuttle.corkRadius, 3, 1 / 60);
    return tick + (end?.t ?? 1) / DT * (to === this.me ? 1 : timelineConfig.reachShare);
  }
  private write(state: ShuttleState, hitter: Side | null, key: PlayerKey | null, live: boolean, held: boolean): void {
    // Singles have no seats: there the key is only the side.
    const { shuttle } = this, seat = key === null || key === 'near' || key === 'far' ? undefined : key;
    this.hitter = key;
    this.dead = false;
    if (held) { shuttle.hold(state.pos); return; }
    if (live && hitter && (hitter !== shuttle.lastHitter || !shuttle.inPlay)) {
      shuttle.launch(state.pos, state.vel, hitter, seat);
      this.hitAt = this.tick; this.due = -Infinity;
      return;
    }
    shuttle.state.pos.copy(state.pos); shuttle.prevPos.copy(state.pos);
    if (shuttle.held) shuttle.release(state.vel); else shuttle.state.vel.copy(state.vel);
    shuttle.inPlay = live; shuttle.lastHitter = hitter; shuttle.lastHitterSeat = seat;
    this.dead = !live;
  }
  private step(): void {
    const { shuttle } = this, { state } = shuttle;
    this.tick++;
    shuttle.step(DT, []);
    // A shuttle that hit a player drops without the controller's help.
    if (!this.dead || state.pos.y <= config.shuttle.corkRadius) return;
    integrateShuttle(state, config.shuttle, DT);
    if (state.pos.y <= config.shuttle.corkRadius) { state.pos.y = config.shuttle.corkRadius; state.vel.set(0, 0, 0); }
  }
  /** Where the shuttle would be drawn at the end of `tick`. */
  private end(): Vector3 { return this.shuttle.state.pos.clone().add(this.offset); }
  /** Hide a correction by moving on from where the shuttle would have been at the same tick. */
  private shift(before: Vector3): void {
    this.offset.set(0, 0, 0);
    before.sub(this.shuttle.state.pos);
    if (before.length() <= timelineConfig.snapMetres) this.offset.copy(before);
  }
}

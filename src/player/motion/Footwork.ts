import { Quaternion, Vector3 } from 'three';
import { clamp, closing, ramp, turned, type Part, type Sides } from './Controls';

/** Metres of the court, seconds and radians. */
export const gait = {
  /** Slower than this the feet only stand or correct their place. */ still: .45,
  /** Length of one cycle of both feet, and the share of it that a foot stands. */
  stride: (v: number) => clamp(.62 + .235 * v, .7, 2), duty: (v: number) => clamp(.62 - .045 * v, .34, .6),
  /** Share of a step after which its landing place no longer changes. */ settled: .55,
  /** Steps sideways and back are shorter, by up to this share. */ shorter: .24,
  lift: (v: number) => .035 + .016 * v, heelUp: .55,
  /** A standing foot this far off its place steps back to it; during a stroke sooner. */
  off: { place: .085, turn: .42, stroke: .05 }, correct: { least: .11, perMetre: .22, most: .2, lift: .035 },
  /** No step takes longer, and a foot that the body has left this far behind goes at once. */ quick: .19, left: .4,
  /** Steps are taken for at least this speed: a start is quicker than its first moment. */ brisk: 2.6,
  /** Hop of the split step. */ split: { time: .2, lift: .035 },
  /** Seconds after the body leaves the floor in which the shoes still push. */ push: .05,
  /** Before touchdown the feet reach for the floor. */ reach: .16,
  /** A jump of the body further than this is a new place, not a step. */ teleport: .6,
  /** Feet never come nearer to each other than this across the way they go. */ apart: .15,
};
/** Shoe in model metres: ball and heel under the ankle joint, and how much the ankle may tip over the toes. */
const SHOE = { height: .055, ball: new Vector3(0, -.055, -.062), heel: new Vector3(0, -.055, .036), tip: .95 };

export interface Foot {
  /** On the floor, in the court: where the ankle stands and the way the toes point. */
  x: number; z: number; yaw: number;
  standing: boolean;
  /** Ankle above its standing height, and toes down (+) or up. */
  lift: number; tip: number;
  from: { x: number; z: number; yaw: number }; /** Where it lands; settled once the foot comes down. */ to: { x: number; z: number; yaw: number }; t: number; time: number; high: number; strike: number;
}
const foot = (): Foot => ({ x: 0, z: 0, yaw: 0, standing: true, lift: 0, tip: 0, from: { x: 0, z: 0, yaw: 0 }, to: { x: 0, z: 0, yaw: 0 }, t: 0, time: 0, high: 0, strike: 0 });
/** A place for a foot relative to the body: metres to the racket side and forward, toes turned out. */
export interface Place { right: number; forward: number; out: number }
export interface StepInput {
  x: number; z: number; vx: number; vz: number; yaw: number;
  /** Turn of the hips from the facing. */ hipYaw: number;
  hand: 1 | -1; homes: Sides<Place>;
  /** Seconds since the other side struck. */ sinceHit: number;
  /** The stance of a stroke holds: feet go to their places without delay. */ stroke: boolean;
  /** Which foot a stroke would like to move first. */ lead: 'R' | 'L' | null;
  airborne: boolean; /** Seconds to touchdown. */ untilFloor: number;
}

/** Keeps two feet on the court. A standing foot does not move at all; steps are planned from where the body is going. */
export class Footwork {
  readonly feet: Sides<Foot> = { R: foot(), L: foot() };
  private phase = 0; private going = false; private lastHit = Infinity; private rest = 0; private placed = false; private aloft = 0; private x = 0; private z = 0;
  /** Place in the cycle of steps, 0 to 1. */
  get beat(): number { return this.phase; }
  /** Seconds since the feet last left the floor for a hop. */
  hop = Infinity;

  /** Stand on the places at once. */
  reset(s: StepInput): void {
    for (const side of ['R', 'L'] as const) { const f = this.feet[side], h = this.home(s, side, s.x, s.z); Object.assign(f, h, { standing: true, lift: 0, tip: 0 }); }
    this.placed = true; this.going = false; this.hop = Infinity; this.lastHit = s.sinceHit; this.x = s.x; this.z = s.z;
  }
  private home(s: StepInput, side: 'R' | 'L', x: number, z: number): { x: number; z: number; yaw: number } {
    const h = s.homes[side], a = s.yaw + s.hipYaw, right = h.right * s.hand, c = Math.cos(a), n = Math.sin(a);
    return { x: x + c * right - n * h.forward, z: z - n * right - c * h.forward, yaw: a - h.out * s.hand * (side === 'R' ? 1 : -1) };
  }
  private start(f: Foot, time: number, high: number, strike: number): void {
    f.from = { x: f.x, z: f.z, yaw: f.yaw }; f.standing = false; f.t = 0; f.time = Math.max(.05, time); f.high = high; f.strike = strike;
  }

  step(dt: number, s: StepInput): void {
    if (!this.placed || Math.hypot(s.x - this.x, s.z - this.z) > gait.teleport) this.reset(s);
    this.x = s.x; this.z = s.z;
    const v = Math.hypot(s.vx, s.vz), { R, L } = this.feet;
    if (s.airborne) { this.fly(dt, s); return; }
    this.aloft = 0;
    // The split: both feet leave the floor together as the other side strikes, and land wide.
    if (s.sinceHit < this.lastHit && s.sinceHit < .12 && v < 1.6 && !s.stroke) { this.hop = 0; for (const f of [R, L]) this.start(f, gait.split.time, gait.split.lift, 0); this.going = false; }
    this.lastHit = s.sinceHit; this.hop += dt;
    const hopping = this.hop < gait.split.time + .03, duty = gait.duty(v), pace = Math.max(v, gait.brisk), along = v > .1 ? (s.vx * -Math.sin(s.yaw) + s.vz * -Math.cos(s.yaw)) / v : 1, cycle = gait.stride(pace) * (1 - gait.shorter * Math.max(0, .5 - along) / 1.5) / pace;
    const ahead = { x: s.vx / (v || 1), z: s.vz / (v || 1) };
    if (v > gait.still && !hopping) {
      if (!this.going) {
        // The foot that is furthest behind goes first; sideways that is the one on the way.
        const behind = (f: Foot) => { const h = this.home(s, f === R ? 'R' : 'L', s.x, s.z); return (h.x - f.x + .5 * (h.x - s.x)) * ahead.x + (h.z - f.z + .5 * (h.z - s.z)) * ahead.z; };
        this.phase = !R.standing ? .05 : !L.standing ? .55 : behind(R) >= behind(L) ? 0 : .5; this.going = true;
      } else this.phase = (this.phase + dt / cycle) % 1;
      const facing = ahead.x * -Math.sin(s.yaw + s.hipYaw) + ahead.z * -Math.cos(s.yaw + s.hipYaw);
      for (const [f, p] of [[R, this.phase], [L, (this.phase + .5) % 1]] as const) { const h = this.home(s, f === R ? 'R' : 'L', s.x, s.z), late = f.standing && Math.hypot(h.x - f.x, h.z - f.z) > gait.left; if (late && p >= (1 - duty) * .6) { const o = f === R ? L : R; if (o.standing || o.t > o.time * .4) this.phase = f === R ? 0 : .5; else continue; } if (f.standing && (late || p < (1 - duty) * .6)) this.start(f, Math.min(gait.quick, late ? (1 - duty) * cycle : (1 - duty - p) * cycle), gait.lift(v), facing > .5 ? -.28 : facing < -.5 ? .3 : .05); }
    } else if (!hopping) {
      this.going = false; this.rest = Math.max(0, this.rest - dt);
      if (R.standing && L.standing && this.rest <= 0) {
        const limit = s.stroke ? gait.off.stroke : gait.off.place, off = (side: 'R' | 'L') => { const f = this.feet[side], h = this.home(s, side, s.x, s.z), turn = Math.abs(wrap(h.yaw - f.yaw)); return { far: Math.hypot(h.x - f.x, h.z - f.z), score: Math.max(Math.hypot(h.x - f.x, h.z - f.z) / limit, turn / gait.off.turn) * (s.lead === side ? 1.5 : 1) }; };
        const r = off('R'), l = off('L'), worst = r.score >= l.score ? r : l;
        if (worst.score > 1) { this.start(worst === r ? R : L, clamp(gait.correct.least + gait.correct.perMetre * worst.far, 0, gait.correct.most), gait.correct.lift + .06 * worst.far, worst.far > .3 ? -.3 : 0); this.rest = .02; }
      }
    }
    for (const side of ['R', 'L'] as const) {
      const f = this.feet[side]; if (f.standing) { f.lift = 0; f.tip *= 1 - closing(22, dt); continue; }
      f.t += dt; const left = Math.max(0, f.time - f.t), u = clamp(f.t / f.time, 0, 1);
      // Land where the hips will be over the middle of the stand that follows.
      const lead = left + (this.going ? duty * cycle * .46 : Math.min(.05, left)), settled = u > gait.settled, goal = settled ? f.to : this.home(s, side, s.x + s.vx * lead, s.z + s.vz * lead);
      const other = this.feet[side === 'R' ? 'L' : 'R'], e = ramp(u, .1, .9); f.to = goal;
      if (this.going && !settled) { // Knees and shoes do not pass through each other.
        const cx = -ahead.z, cz = ahead.x, mine = this.home(s, side, 0, 0), sign = Math.sign(mine.x * cx + mine.z * cz) || 1, gap = ((goal.x - other.x) * cx + (goal.z - other.z) * cz) * sign;
        if (gap < gait.apart && Math.abs(mine.x * cx + mine.z * cz) > .03) { goal.x += cx * sign * (gait.apart - gap); goal.z += cz * sign * (gait.apart - gap); }
      }
      f.x = f.from.x + (goal.x - f.from.x) * e; f.z = f.from.z + (goal.z - f.from.z) * e; f.yaw = f.from.yaw + wrap(goal.yaw - f.from.yaw) * e;
      f.lift = f.high * Math.sin(Math.PI * Math.pow(u, .72)); f.tip = gait.heelUp * Math.sin(Math.PI * clamp(u * 1.7, 0, 1)) * Math.min(1, v / 2.5 + .2) + f.strike * ramp(u, .55, 1);
      if (u >= 1) { f.standing = true; f.lift = 0; }
    }
  }
  /** Where a foot belongs under a body that stands still here. */
  place(s: StepInput, side: 'R' | 'L'): { x: number; z: number; yaw: number } { return this.home(s, side, s.x, s.z); }
  /** Something else moves this foot; it goes on from there afterwards. */
  stand(side: 'R' | 'L', x: number, z: number, yaw: number, lift: number, tip: number, s: StepInput): void {
    Object.assign(this.feet[side], { x, z, yaw, lift, tip, standing: true }); this.going = false; this.hop = Infinity; this.lastHit = s.sinceHit; this.aloft = 0; this.x = s.x; this.z = s.z;
  }
  /** In the air the legs are the jump's; near the floor the feet look for their places. */
  private fly(dt: number, s: StepInput): void {
    this.going = false; this.hop = Infinity; this.lastHit = s.sinceHit; this.aloft += dt;
    for (const side of ['R', 'L'] as const) {
      // The shoe that pushes off stays where it stands until it has left the floor.
      const f = this.feet[side], h = this.home(s, side, s.x + s.vx * Math.min(.12, s.untilFloor), s.z + s.vz * Math.min(.12, s.untilFloor)), k = this.aloft > gait.push ? closing(14, dt) : 0;
      f.x += (h.x - f.x) * k; f.z += (h.z - f.z) * k; f.yaw += wrap(h.yaw - f.yaw) * k; f.standing = true; f.lift *= 1 - closing(20, dt); f.tip += (.35 - f.tip) * closing(20, dt);
    }
  }
}
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

const ball = new Vector3(), spin = new Quaternion();
/** Ankle of a foot that stands on its ball or heel: `tip` radians over the toes (+) or back on the heel. `p` arrives flat, in model metres. */
export function tipFoot(p: Part, tip: number, size: number): void {
  const pivot = tip >= 0 ? SHOE.ball : SHOE.heel; ball.copy(pivot).multiplyScalar(size);
  p.at.add(ball.clone().applyQuaternion(p.turn)); p.turn.multiply(turned(-tip, 0, 0, spin)); p.at.sub(ball.applyQuaternion(p.turn));
}
export const ankleHeight = SHOE.height, mostTip = SHOE.tip;

import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

/** Where a part is and how it is turned, in the figure's own frame: model metres, up +y, forward −z, racket side +x. At rest nothing is turned. */
export interface Part { readonly at: Vector3; readonly turn: Quaternion }
/** What a limb has to do besides reaching its end: the way its middle joint should point. */
export type Sides<T> = { R: T; L: T };

/**
 * The drawn body of one picture: a few handles, from which HumanBody solves every visible bone. `R` is the racket side,
 * whichever hand that is. Nothing in the simulation reads this; the joints that decide contact never move with it.
 */
export interface Controls {
  readonly hips: Part; readonly torso: Part; readonly head: Part;
  /** Ankle joints; a shoe moves with its ankle. */
  readonly feet: Sides<Part>;
  /** Grip of the racket. */
  readonly racket: Part;
  /** Palm of the free hand. */
  readonly free: Part;
  /** How far the toes bend up against the shoe, radians. */
  readonly toes: { R: number; L: number };
  /** Fingers: `loose` opens the racket hand a little round the handle (0 firm, 1 easy); `curl` closes the free hand from relaxed (0) to a fist (1), below 0 it stretches; `spread` opens its fingers sideways. */
  readonly fingers: { loose: number; curl: number; spread: number };
  /** Ways the elbows would like to point, in the torso's frame. */
  readonly elbows: Sides<Vector3>;
  /** Seconds of movement since the controls were last set; 0 starts afresh. HumanBody lets grips and elbows follow in that time and puts −1. */
  since: number;
}
const part = (): Part => ({ at: new Vector3(), turn: new Quaternion() });
export const createControls = (): Controls => ({
  hips: part(), torso: part(), head: part(), feet: { R: part(), L: part() }, racket: part(), free: part(), toes: { R: 0, L: 0 }, fingers: { loose: 0, curl: 0, spread: 0 },
  elbows: { R: new Vector3(.5, -1, .35), L: new Vector3(-.5, -1, .35) }, since: 0,
});
export function mixPart(a: Part, b: Part, t: number, out: Part): Part { out.at.lerpVectors(a.at, b.at, t); out.turn.slerpQuaternions(a.turn, b.turn, t); return out; }

const euler = new Euler();
/** Rotation by `x`, then `y`, then `z` about the turning axes, as in Pose. */
export const turned = (x: number, y: number, z: number, out = new Quaternion()): Quaternion => out.setFromEuler(euler.set(x, y, z, 'XYZ'));
export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
/** 0 before `a`, 1 after `b`, smooth between. */
export const ramp = (x: number, a: number, b: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Share of the way towards a goal in `dt` when `rate` shares a second are closed. */
export const closing = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** Shaft and face of an untouched racket. */
export const SHAFT = new Vector3(Math.sin(Math.PI / 10), Math.cos(Math.PI / 10), 0), FACE = new Vector3(0, 0, -1), frameOf = (s: Vector3, n: Vector3) => new Matrix4().makeBasis(s, n, new Vector3().crossVectors(s, n)), REST = frameOf(SHAFT, FACE).transpose(), OVER = new Quaternion().setFromAxisAngle(SHAFT, Math.PI);
/** Racket whose shaft runs along `shaft` and whose strings look along `face`: to the racket side, up, forward. */
export function racketAlong(shaft: readonly number[], face: readonly number[]): Quaternion {
  const s = new Vector3(shaft[0], shaft[1], -shaft[2]!).normalize(), n = new Vector3(face[0], face[1], -face[2]!); n.addScaledVector(s, -n.dot(s)).normalize();
  return new Quaternion().setFromRotationMatrix(frameOf(s, n).multiply(REST));
}
const other = new Quaternion();
/** A racket looks the same from both sides: turns `q` over when that is nearer to `to`. */
export function sameFace(q: Quaternion, to: Quaternion): Quaternion { other.copy(q).multiply(OVER); return Math.abs(other.dot(to)) > Math.abs(q.dot(to)) ? q.copy(other) : q; }

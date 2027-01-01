import { Quaternion } from 'three';
import type { ShotType } from '../../game/types';
import type { Hand } from '../poses/Swings';
import { racketAlong, sameFace, turned } from './Controls';
import type { Place } from './Footwork';

/**
 * What the body does around a contact, key by key. Authored by hand for this game: nothing is captured or copied.
 * Seconds count from the contact. Lengths are model metres, turns radians, in the racket-side frame of Controls.
 */
export interface Key {
  t: number;
  /** Turn of the hips (−y turns the racket side back), lean (−x bends forward), tilt. */ hips: readonly [number, number, number];
  /** Hips from the middle of the stance: to the racket side, down, forward. */ at: readonly [number, number, number];
  /** Chest on the hips: lean, turn, tilt. */ chest: readonly [number, number, number];
  /** Grip from the waist, in the chest's frame: racket side, up, forward. */ grip: readonly [number, number, number];
  /** Racket in the figure's frame: the way of the shaft, then of the strings; each to the racket side, up, forward. */ racket: readonly [number, number, number, number, number, number];
  /** Free palm from the waist, in the chest's frame, and which way its fingers and thumb turn. */ free: readonly [number, number, number]; palm?: readonly [number, number, number];
  /** Free hand: closed (1 is a fist, below 0 stretched) and spread; racket hand: how loose. */ fingers?: readonly [number, number, number];
  /** Nod (+ up), turn and tilt of the head, on top of looking. */ head?: readonly [number, number, number];
}
export interface Clip {
  readonly name: string; readonly keys: readonly Key[];
  /** Feet of the stroke. `from` seconds they start to hold, `to` they let go; `lead` moves first. */
  readonly feet?: { R: Place; L: Place; from: number; to: number; lead: 'R' | 'L' };
  /** Where the elbow of the racket arm would like to be, in the chest's frame. */
  readonly elbow: readonly [number, number, number];
}
/** Hands at ease: the free one half open, the racket held lightly until the stroke. */
export const EASY = [.2, .12, .7] as const;
/** Relaxed free hand: fingers forward and up, thumb up. */
export const OPEN_PALM = [1.75, .25, 0] as const;

/** Where a finished stroke gives way to waiting. */
const WAIT = { hips: [-.1, 0, 0], at: [0, .06, 0], chest: [-.24, 0, 0], grip: [.12, .145, .225], racket: [.12, .82, .56, .25, -.55, .8], free: [-.115, .15, .235] } as const;
interface Overhead { turn: number; finish: number; low: number; bend: number; spring: number; through: [Key['grip'], Key['racket']]; after: [Key['grip'], Key['racket']] }
const overhead = (name: string, o: Overhead): Clip => ({
  name, elbow: [1, -.35, .1], feet: { R: { right: .2, forward: -.17, out: .7 }, L: { right: -.15, forward: .2, out: .1 }, from: -.34, to: .2, lead: 'R' },
  keys: [
    { t: -.46, hips: [-.10, -.25, 0], at: [0, .055, 0], chest: [-.2, -.2, 0], grip: [.17, .2, .18], racket: [.25, .93, .25, .45, -.3, .85], free: [-.1, .18, .24] },
    // Side on, weight over the back leg, racket elbow high, free hand on the shuttle.
    { t: -.26, hips: [.04, -.7, .05], at: [.035, .075, -.055], chest: [.08, -.45 * o.turn, .1], grip: [.24, .33, .0], racket: [.3, .9, -.28, .85, -.15, .5], free: [-.1, .46, .16], palm: [2.7, 0, .2], fingers: [-.02, .55, .6] },
    { t: -.1, hips: [.1, -.32, .05], at: [.02, .07 - o.spring * .3, -.02], chest: [.17, -.36 * o.turn, .12], grip: [.2, .4, -.07], racket: [.42, .42, -.8, .8, .2, .55], free: [-.15, .36, .18], palm: [2.4, 0, .3], fingers: [.08, .4, .3] },
    // Hips first, then the chest, then the arm.
    { t: 0, hips: [-.06, .16, 0], at: [0, .03 - o.spring, .03], chest: [-.03, .1, .14], grip: [.14, .48, .05], racket: [.2, .93, .3, 0, -.3, .95], free: [-.15, .2, .1], palm: [1.9, .3, .4], fingers: [.35, .1, 0] },
    { t: .09, hips: [-.2, .4, 0], at: [-.01, .05, .06], chest: [-.2 * o.bend, .3 * o.finish, .05], grip: o.through[0], racket: o.through[1], free: [-.13, .13, .16] },
    { t: .24, hips: [-.26, .5, -.03], at: [-.01, .07 + o.low, .075], chest: [-.38 * o.bend, .45 * o.finish, -.04], grip: o.after[0], racket: o.after[1], free: [-.1, .11, .2] },
    { t: .44, hips: [-.16, .2, 0], at: [0, .07, .04], chest: [-.28, .18, 0], grip: [.02, .13, .24], racket: [-.15, .35, .9, .3, -.85, .35], free: [-.11, .13, .22] },
    { t: .64, ...WAIT },
  ] });
const CLEAR = overhead('clear', { turn: 1, finish: .8, low: 0, bend: .7, spring: .03, through: [[-.03, .36, .24], [-.35, .35, .87, -.16, -.88, .44]], after: [[-.11, .18, .23], [-.72, -.15, .68, -.5, -.6, -.4]] });
const DROP = overhead('drop', { turn: .95, finish: .45, low: -.01, bend: .45, spring: .02, through: [[.03, .41, .2], [-.05, .73, .68, 0, -.68, .73]], after: [[-.02, .27, .27], [-.2, .25, .95, 0, -.95, .25]] });
const SMASH = overhead('smash', { turn: 1.15, finish: 1.1, low: .025, bend: 1.25, spring: .035, through: [[-.11, .16, .29], [-.5, -.6, .62, -.7, -.65, .2]], after: [[-.15, .07, .18], [-.8, -.45, .1, -.55, -.5, .5]] });
const JUMP: Clip = { ...SMASH, name: 'jump smash', feet: undefined, keys: SMASH.keys.map(k => k.t === -.26 ? { ...k, chest: [.22, -.55, .12], hips: [.16, -.75, .05] } : k.t === -.1 ? { ...k, chest: [.34, -.42, .12], hips: [.2, -.42, .05] } : k) };

const side: Clip = { name: 'drive', elbow: [.9, -.6, .2], feet: { R: { right: .25, forward: .1, out: .5 }, L: { right: -.19, forward: -.05, out: .25 }, from: -.22, to: .16, lead: 'R' }, keys: [
  { ...WAIT, t: -.36, hips: [-.1, -.1, 0], chest: [-.24, -.08, 0] },
  { t: -.15, hips: [-.1, -.35, 0], at: [.03, .07, -.01], chest: [-.2, -.38, .02], grip: [.25, .27, .06], racket: [.7, .55, -.4, .6, -.3, .75], free: [-.14, .17, .2] },
  { t: 0, hips: [-.12, .1, 0], at: [.045, .07, .03], chest: [-.24, .1, -.06], grip: [.24, .33, .26], racket: [.97, .21, .14, .14, -.91, .39], free: [-.2, .17, .06], fingers: [.1, .35, 0] },
  { t: .12, hips: [-.12, .25, 0], at: [.03, .07, .03], chest: [-.24, .34, 0], grip: [.06, .22, .29], racket: [-.1, .55, .83, -.75, -.6, .3], free: [-.2, .15, .04] },
  { ...WAIT, t: .36 }] };
/** A clear met at the shoulder: no room to swing over the head, so a crouch under the shuttle and a short punch out of the elbow. */
const punch: Clip = { name: 'punch clear', elbow: [1, -.6, .15], feet: { R: { right: .22, forward: -.1, out: .65 }, L: { right: -.17, forward: .16, out: .12 }, from: -.3, to: .18, lead: 'R' }, keys: [
  { ...WAIT, t: -.44, hips: [-.1, -.12, 0], chest: [-.22, -.1, 0], free: [-.11, .2, .22] },
  { t: -.24, hips: [-.04, -.52, .02], at: [.015, .09, -.04], chest: [-.08, -.38, .07], grip: [.25, .28, .02], racket: [.38, .88, -.28, .8, -.2, .55], free: [-.13, .36, .2], palm: [2.4, 0, .2], fingers: [0, .5, .5] },
  { t: -.09, hips: [-.03, -.26, .02], at: [-.005, .11, -.01], chest: [-.06, -.26, .1], grip: [.23, .25, .01], racket: [.72, .5, -.48, .65, -.1, .7], free: [-.16, .28, .17], palm: [2.1, 0, .3] },
  { t: 0, hips: [-.1, .12, .02], at: [-.035, .12, .03], chest: [-.14, .08, .12], grip: [.14, .24, .15], racket: [.72, .6, .35, .1, -.6, .8], free: [-.19, .17, .08], palm: [1.7, 0, .3], fingers: [.3, .15, 0] },
  { t: .1, hips: [-.16, .34, 0], at: [-.025, .09, .06], chest: [-.22, .3, .03], grip: [.06, .33, .24], racket: [.05, .8, .6, -.5, -.5, .7], free: [-.17, .12, .08] },
  { t: .24, hips: [-.16, .32, 0], at: [-.01, .08, .05], chest: [-.28, .3, 0], grip: [-.03, .24, .26], racket: [-.5, .5, .7, -.5, -.75, .3], free: [-.14, .12, .15] },
  { ...WAIT, t: .46 }] };
const sideBack: Clip = { name: 'backhand drive', elbow: [.5, -.35, -.8], feet: { R: { right: .08, forward: .24, out: .2 }, L: { right: -.24, forward: -.05, out: .5 }, from: -.22, to: .16, lead: 'R' }, keys: [
  { ...WAIT, t: -.36, hips: [-.1, .1, 0], chest: [-.24, .06, 0] },
  { t: -.15, hips: [-.12, .42, 0], at: [-.03, .07, .02], chest: [-.24, .45, 0], grip: [-.03, .29, .18], racket: [-.82, .4, -.35, -.1, -.5, .85], free: [-.16, .12, .12] },
  { t: 0, hips: [-.12, .22, 0], at: [-.03, .07, .04], chest: [-.24, .18, .04], grip: [-.04, .35, .27], racket: [-.95, .18, .24, .07, -.9, .42], free: [-.2, .1, 0], fingers: [.1, .35, 0] },
  { t: .12, hips: [-.12, .05, 0], at: [-.01, .07, .03], chest: [-.22, -.06, .03], grip: [.13, .26, .27], racket: [-.2, .62, .75, .5, -.85, .1], free: [-.22, .1, -.02] },
  { ...WAIT, t: .36 }] };

/** Long step under a low shuttle: the racket foot lands heel first before the contact, the free arm balances behind. */
const lunge = (name: string, back: boolean, rise: number): Clip => { const s = back ? 1 : -1, high = rise > 0; return { name, elbow: back ? [.4, -.6, -.6] : [.45, -1, .1],
  feet: { R: { right: back ? -.02 : .13, forward: .33, out: .12 }, L: { right: -.14, forward: -.29, out: .95 }, from: -.3, to: .17, lead: 'R' }, keys: [
    { ...WAIT, t: -.42 },
    { t: -.2, hips: [-.14, s * .18, 0], at: [0, .08, .05], chest: [-.24, s * .2, 0], grip: [back ? .03 : .16, high ? .11 : .18, .25], racket: back ? [-.55, high ? .2 : .5, .68, .25, -.8, .5] : [.5, high ? .2 : .5, .75, .1, -.8, .55], free: [-.17, .17, .12] },
    { t: 0, hips: [-.2, s * .32, 0], at: [0, .125, .14], chest: [-.3, s * .14, 0], grip: high ? [back ? .04 : -.02, .09, .24] : [back ? .02 : .05, .29, .31], racket: high ? [back ? -.9 : .9, -.12, .42, .1, -.8, .55] : [back ? -.92 : .84, .27, .38, .1, -.92, .36], free: [-.24, .2, -.1], palm: [.9, -.5, -1.1], fingers: [-.04, .6, .25] },
    { t: .13, hips: [-.2, s * .28, 0], at: [0, .13, .14], chest: [-.26 + rise * .12, s * (.1 - .25 * rise), 0], grip: high ? [back ? .1 : -.05, .36, .2] : [back ? .08 : .04, .3, .3], racket: high ? [back ? -.4 : .45, .8, .4, .2, -.5, .85] : [back ? -.5 : .5, .68, .5, .3, -.5, .75], free: [-.24, .19, -.08], palm: [.9, -.5, -1.1], fingers: [0, .5, .3] },
    { t: .34, hips: [-.12, s * .1, 0], at: [0, .075, .03], chest: [-.22, 0, 0], grip: [.11, .17, .25], racket: [.15, .75, .64, .25, -.6, .75], free: [-.17, .16, .08] },
    { ...WAIT, t: .55 }] }; };
/** A low return from a standing width: under the shuttle, the racket head below the hand. */
const low = (name: string, back: boolean): Clip => { const c = back ? sideBack : side; return { ...c, name, elbow: back ? [.5, -.5, -.6] : [.5, -1, .25], keys: c.keys.map((k): Key => Math.abs(k.t) > .2 ? k : { ...k, at: [k.at[0], k.at[1] + .04, k.at[2] + .02], chest: [k.chest[0] - .1, k.chest[1] * .7, 0], grip: [back ? .08 : .14, k.t < 0 ? .1 : .19, .28], racket: k.t > .05 ? [back ? -.6 : .6, .5, .6, 0, -.7, .7] : [back ? -.88 : .88, -.1, .45, 0, -.9, .4] }) }; };
const serveLow: Clip = { name: 'low serve', elbow: [.9, -.35, -.5], keys: [
  { t: -.3, fingers: [.42, 0, .3], hips: [-.03, -.1, 0], at: [0, .03, .02], chest: [-.06, 0, 0], grip: [.17, .22, .26], racket: [-.85, -.42, .3, .2, -.3, .9], free: [-.1, .2, .26] },
  { t: 0, hips: [-.04, -.05, 0], at: [0, .032, .035], chest: [-.08, .04, 0], grip: [.22, .23, .24], racket: [-.95, -.28, .05, .1, -.28, .95], free: [-.12, .16, .2] },
  { t: .14, hips: [-.04, 0, 0], at: [0, .035, .04], chest: [-.08, 0, 0], grip: [.2, .27, .25], racket: [-.6, .1, .78, .6, -.45, .6], free: [-.14, .14, .16] },
  { ...WAIT, t: .5 }] };
const serveHigh: Clip = { name: 'high serve', elbow: [.7, -.7, .4], keys: [
  { t: -.3, fingers: [.42, 0, .3], hips: [0, -.55, 0], at: [.02, .04, -.05], chest: [.02, -.45, .03], grip: [.27, .16, -.08], racket: [.6, .2, -.75, .6, -.5, .5], free: [-.06, .36, .26], palm: [2.1, 0, .2] },
  { t: -.13, hips: [-.03, -.2, 0], at: [.01, .05, 0], chest: [-.05, -.25, .02], grip: [.25, .05, -.02], racket: [.56, -.52, .4, .4, .3, .8], free: [-.1, .28, .24], palm: [1.9, 0, .2] },
  { t: -.055, hips: [-.05, 0, 0], at: [0, .04, .03], chest: [-.06, -.05, .03], grip: [.28, .07, .05], racket: [0, -.15, .99, .6, .6, .1], free: [-.13, .2, .18] },
  { t: 0, hips: [-.05, .15, 0], at: [0, .035, .05], chest: [-.06, .1, .03], grip: [.28, .09, .17], racket: [-.84, .44, .31, .5, .68, .5], free: [-.15, .16, .14] },
  { t: .12, hips: [0, .42, 0], at: [-.01, .02, .075], chest: [.02, .35, 0], grip: [.04, .35, .25], racket: [-.5, .72, .48, .85, .45, .2], free: [-.17, .12, .06] },
  { t: .3, hips: [0, .36, 0], at: [-.01, .025, .06], chest: [-.02, .3, 0], grip: [-.08, .4, .13], racket: [-.6, .68, -.3, .7, .6, .2], free: [-.16, .12, .08] },
  { ...WAIT, t: .62 }] };
const FISTS = { at: [0, .01, 0], hips: [0, 0, 0], chest: [.1, .08, 0], grip: [.19, .46, .1], racket: [.12, .97, .1, .2, 0, 1], free: [-.14, .4, .17], palm: [2.7, 0, .3], head: [.16, 0, 0], fingers: [1, 0, 0] } as const;
/** After the rally, seconds from its end: a crouch, then the fist and the racket go up. */
const win: Clip = { name: 'point won', elbow: [.8, -.7, .1], keys: [
  { ...WAIT, t: 0 },
  { t: .22, hips: [-.16, -.1, 0], at: [0, .12, 0], chest: [-.3, -.12, 0], grip: [.16, .12, .2], racket: [.2, .8, .5, .3, -.5, .8], free: [-.1, .08, .2], head: [-.1, 0, 0] },
  { ...FISTS, t: .46 }, { ...FISTS, t: .8, at: [0, .018, 0], chest: [.07, .05, 0] },
  { t: 1.02, hips: [-.1, .2, 0], at: [0, .085, 0], chest: [-.24, .22, 0], grip: [.19, .26, .16], racket: [.25, .9, .3, .2, -.3, .9], free: [-.1, .1, .15], palm: [2, 0, .2], head: [-.12, 0, 0], fingers: [1, 0, 0] },
  { ...FISTS, t: 1.3, grip: [.17, .36, .17], free: [-.14, .22, .2] }, { ...FISTS, t: 2, at: [0, .015, 0], chest: [.03, 0, 0], grip: [.18, .24, .17], free: [-.14, .08, .15], palm: OPEN_PALM, head: [.04, 0, 0] }] };
/** The shoulders drop, the racket hangs, the head goes down and shakes once. */
const lose: Clip = { name: 'point lost', elbow: [.5, -1, .3], keys: [
  { ...WAIT, t: 0 },
  { t: .45, hips: [-.06, 0, 0], at: [0, .03, 0], chest: [-.1, 0, 0], grip: [.19, .03, .1], racket: [.2, -.5, .85, .3, .8, .4], free: [-.19, .0, .06], palm: [.5, 0, 0], head: [-.25, 0, 0] },
  { t: .9, hips: [-.06, .04, 0], at: [.012, .03, 0], chest: [-.2, .05, 0], fingers: [.3, 0, 1], grip: [.19, -.02, .05], racket: [.2, -.75, .62, .3, .6, .7], free: [-.19, -.03, .04], palm: [.3, 0, 0], head: [-.5, .16, 0] },
  { t: 1.25, hips: [-.06, -.03, 0], at: [-.012, .032, 0], chest: [-.2, -.05, 0], grip: [.19, -.02, .05], racket: [.2, -.78, .6, .3, .6, .7], free: [-.19, -.03, .04], palm: [.3, 0, 0], head: [-.5, -.18, 0] },
  { t: 1.7, hips: [-.04, 0, 0], at: [0, .025, 0], chest: [-.14, 0, 0], grip: [.19, -.02, .06], racket: [.2, -.75, .62, .3, .6, .7], free: [-.19, -.03, .05], palm: [.3, 0, 0], head: [-.3, 0, 0] },
  { t: 2.4, hips: [-.03, 0, 0], at: [0, .02, 0], chest: [-.06, 0, 0], grip: [.19, .0, .08], racket: [.2, -.68, .7, .3, .7, .6], free: [-.19, -.02, .06], palm: [.4, 0, 0], head: [-.1, 0, 0] }] };
export const CLIPS = { win, lose, punch,  clear: CLEAR, drop: DROP, smash: SMASH, jumpSmash: JUMP, drive: side, driveBack: sideBack, net: lunge('net shot', false, 0), netBack: lunge('backhand net shot', true, 0), lift: lunge('lift', false, 1), liftBack: lunge('backhand lift', true, 1), block: low('block', false), blockBack: low('backhand block', true), serveLow, serveHigh } as const;
export type ClipName = keyof typeof CLIPS;

/** The clip for a stroke, by what is played and how high it is met: metres over the feet. */
export function clipFor(shot: ShotType | null, hand: Hand, height: number, forward: number, airborne: boolean): ClipName {
  const back = hand === 'back';
  if (shot === 'serveShort') return 'serveLow';
  if (shot === 'serveLong') return 'serveHigh';
  if (airborne && height > 1.3) return 'jumpSmash';
  if (height > 1.22 && !back && shot !== 'block' && shot !== 'lift') return height < 1.52 ? 'punch' : shot === 'drop' || shot === 'fastDrop' ? 'drop' : shot === 'halfSmash' || shot === 'jumpSmash' ? 'smash' : 'clear';
  if (shot === null && forward > .5) return height < .85 ? back ? 'liftBack' : 'lift' : back ? 'netBack' : 'net';
  if (shot === 'netShot' || shot === 'lift' && height < 1.15) return shot === 'lift' ? back ? 'liftBack' : 'lift' : back ? 'netBack' : 'net';
  if (shot === 'block' || height < .85) return forward > .55 ? back ? 'liftBack' : 'lift' : back ? 'blockBack' : 'block';
  return back ? 'driveBack' : 'drive';
}

export interface Sample { fingers: number[]; hips: number[]; at: number[]; chest: number[]; grip: number[]; free: number[]; head: number[]; racket: Quaternion; palm: Quaternion }
export const createSample = (): Sample => ({ fingers: [...EASY], hips: [0, 0, 0], at: [0, 0, 0], chest: [0, 0, 0], grip: [0, 0, 0], free: [0, 0, 0], head: [0, 0, 0], racket: new Quaternion(), palm: new Quaternion() });
const turns = new WeakMap<Clip, { racket: Quaternion; palm: Quaternion }[]>(), CHANNELS = ['hips', 'at', 'chest', 'grip', 'free', 'head', 'fingers'] as const, LEVEL = [0, 0, 0] as const;
/** Turns of all keys; the racket is never turned over between two of them. */
function turnsOf(c: Clip) { let v = turns.get(c); if (!v) { v = []; for (const k of c.keys) { const racket = racketAlong(k.racket.slice(0, 3), k.racket.slice(3)), last = v[v.length - 1]; v.push({ racket: last ? sameFace(racket, last.racket) : racket, palm: turned(...(k.palm ?? OPEN_PALM)) }); } turns.set(c, v); } return v; }
/** Smooth value through four neighbours with unequal spacing; flat where the movement turns, so that nothing overshoots. */
function through(p0: number, p1: number, p2: number, p3: number, h0: number, h1: number, h2: number, u: number): number {
  const d0 = (p1 - p0) / h0, d1 = (p2 - p1) / h1, d2 = (p3 - p2) / h2, slope = (a: number, b: number, ha: number, hb: number) => a * b <= 0 ? 0 : (ha + hb) * 3 / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
  const m1 = slope(d0, d1, h0, h1) * h1, m2 = slope(d1, d2, h1, h2) * h1, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2 + (u3 - u2) * m2;
}
const a1 = new Quaternion(), b1 = new Quaternion();
/** Body at `t` seconds from the contact. */
export function sampleClip(clip: Clip, t: number, out: Sample): Sample {
  const { keys } = clip, turn = turnsOf(clip);
  const last = keys.length - 1; let i = 0; while (i < last - 1 && t >= keys[i + 1]!.t) i++;
  const i0 = Math.max(0, i - 1), i3 = Math.min(last, i + 2), k0 = keys[i0]!, k1 = keys[i]!, k2 = keys[i + 1]!, k3 = keys[i3]!, h1 = k2.t - k1.t, u = Math.max(0, Math.min(1, (t - k1.t) / h1)), h0 = k1.t - k0.t || h1, h2 = k3.t - k2.t || h1;
  for (const c of CHANNELS) { const level = c === 'fingers' ? EASY : LEVEL, [a, b, d, e] = [k0[c] ?? level, k1[c] ?? level, k2[c] ?? level, k3[c] ?? level]; for (let n = 0; n < 3; n++) out[c][n] = through(a[n]!, b[n]!, d[n]!, e[n]!, h0, h1, h2, u); }
  for (const c of ['racket', 'palm'] as const) { // The same curve on turns, kept on one side of the sphere.
    const q1 = turn[i]![c], q2 = b1.copy(turn[i + 1]![c]); if (q1.dot(q2) < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w);
    const q0 = turn[i0]![c], q3 = turn[i3]![c], s0 = q0.dot(q1) < 0 ? -1 : 1, s3 = q3.dot(q2) < 0 ? -1 : 1, f = (x: 'x' | 'y' | 'z' | 'w') => through(q0[x] * s0, q1[x], q2[x], q3[x] * s3, h0, h1, h2, u);
    a1.set(f('x'), f('y'), f('z'), f('w')).normalize(); out[c].copy(a1);
  }
  return out;
}

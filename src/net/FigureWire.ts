import { config } from '../game/GameConfig';
import type { ShotType } from '../game/types';
import type { LungeDiveState } from '../player/LungeDive';
import type { JumpPhase } from '../player/JumpController';
import type { PlayerController } from '../player/PlayerController';
import type { Hand, SwingFamily } from '../player/poses/Swings';
import { heightZone } from '../shots/ShotTable';
import type { StrokeView } from '../shots/SwingSystem';
import { netConfig } from './NetConfig';

/*
 * What a screen needs to draw a player's body and stroke. Both are presentation: neither end simulates with
 * them, and nothing here comes from the aim before the shuttle has been struck.
 */

/** Velocity and seconds since landing; then jump phase and load time; then the lunge or dive when there is one. */
export type MotionWire = [vx: number, vy: number, vz: number, landed: number, jump?: number, load?: number,
  action?: number, elapsed?: number, duration?: number, setback?: number];
/** A charge is `[start tick, button]`. A swing adds everything its pose is made from. */
export type StrokeWire = [start: number, button: number]
  | [start: number, button: number, family: number, hand: number, shot: number, durationMs: number, charge: number,
    x: number, y: number, z: number, contactTick: number, human: number];
/** A decoded stroke that can be placed on any later tick. */
export interface Stroke extends Omit<StrokeView, 'elapsed'> { readonly start: number }

const JUMPS: JumpPhase[] = ['grounded', 'startup', 'airborne'];
const ACTIONS: LungeDiveState[] = ['none', 'lunge', 'lungeRecover', 'dive', 'down', 'getUp'];
const FAMILIES: SwingFamily[] = ['overhead', 'side', 'under', 'serve'];
const SHOTS: ShotType[] = ['jumpSmash', 'halfSmash', 'attackClear', 'clear', 'fastDrop', 'drop', 'drive', 'lift', 'block', 'netShot', 'serveLong', 'serveShort'];
const TICK = 1 / netConfig.tickRate;
/** Later than this a landing no longer shows. */
const LANDED_LIMIT = 9;
const cm = (n: number): number => Math.round(n * 100) / 100 || 0;
type Timers = { t: number; startupT: number };

/** The parts of a body that a pose depends on, besides its place and yaw. */
export function encodeMotion(p: PlayerController): MotionWire {
  const { vel, jump, lungeDive: d } = p, wire: MotionWire = [cm(vel.x), cm(vel.y), cm(vel.z), cm(Math.min(LANDED_LIMIT, p.timeSinceLanding))];
  if (jump.phase === 'grounded' && d.state === 'none') return wire;
  wire.push(JUMPS.indexOf(jump.phase), cm((jump as unknown as Timers).startupT));
  if (d.state !== 'none') wire.push(ACTIONS.indexOf(d.state), cm(d.elapsed), cm(d.duration), cm(d.setback));
  return wire;
}
/** Seconds the present lunge, dive or get-up has lasted; 0 without one. */
export const actionAge = (w: MotionWire): number => w[6] ? w[7]! : 0;
/** Which action a motion shows, for telling a new one from the one before. */
export const actionOf = (w: MotionWire): LungeDiveState => ACTIONS[w[6] ?? 0] ?? 'none';

/** Write a motion into a controller that is only drawn, `later` seconds after it was sent. Place it first. */
export function applyMotion(p: PlayerController, w: MotionWire, later: number): void {
  const [vx, vy, vz, landed, jump = 0, load = 0, action = 0, elapsed = 0, duration = 0, setback = 0] = w;
  p.vel.set(vx, vy, vz);
  p.jump.phase = JUMPS[jump] ?? 'grounded';
  p.grounded = p.jump.phase !== 'airborne' && ACTIONS[action] !== 'dive';
  (p.jump as unknown as Timers).startupT = load + later;
  p.timeSinceLanding = Math.max(0, landed + later);
  const d = p.lungeDive;
  d.state = ACTIONS[action] ?? 'none'; d.duration = duration; d.setback = setback;
  (d as unknown as Timers).t = Math.max(0, elapsed + later);
}

/** Move a drawn body `late` seconds past `from`, or already into the action of `to`, `early` seconds before that. Place it first. */
export function playMotion(p: PlayerController, from: MotionWire, to: MotionWire | undefined, late: number, early: number): void {
  const begun = to && actionOf(to) !== actionOf(from) && actionAge(to) > 0 && actionAge(to) >= early;
  if (begun) applyMotion(p, to, -early); else applyMotion(p, from, Math.max(0, late));
  // A take-off between the two.
  if (p.pos.y > .02 && p.grounded) { p.grounded = false; p.jump.phase = 'airborne'; if (to) p.vel.y = to[1]; }
  if (p.pos.y <= .001 && !p.grounded && p.lungeDive.state !== 'dive') { p.grounded = true; p.jump.phase = 'grounded'; p.vel.y = 0; }
}

/** Stroke type by what an onlooker sees: height, side and hand. A drop, a clear and a smash load alike. */
function visibleShot(v: StrokeView): ShotType {
  const zone = heightZone(v.contact[1]);
  if (v.family === 'overhead') return zone === 'high' ? 'clear' : 'drive';
  return zone === 'low' ? 'lift' : v.hand === 'back' ? 'drive' : 'block';
}

/**
 * Encode the stroke in progress at `tick`. For the opponent (`hidden`) the real shot follows only with the
 * contact, and a service only then: its hand already gives away the depth. The opponent is drawn far enough
 * in the past for the whole stroke to arrive in time.
 */
export function encodeStroke(v: StrokeView | null, tick: number, hidden: boolean): StrokeWire | undefined {
  if (!v) return;
  const start = tick - Math.round(v.elapsed / TICK), button = v.button === 'soft' ? 1 : 0, struck = v.finish < 1;
  if (v.state === 'charging') return [start, button];
  if (hidden && v.family === 'serve' && !struck) return;
  const shot = hidden && !struck ? visibleShot(v) : v.shot;
  return [start, button, FAMILIES.indexOf(v.family), v.hand === 'back' ? 1 : 0, shot ? SHOTS.indexOf(shot) : -1, Math.round(v.duration * 1000),
    cm(v.charge), cm(v.contact[0]), cm(v.contact[1]), cm(v.contact[2]), struck ? Math.round(v.finish * v.duration / TICK) : -1, v.human ? 1 : 0];
}
/** Read a stroke from the server. */
export function decodeStroke(w: StrokeWire): Stroke {
  const [start, button, family, hand, shot = -1, ms = 0, charge = 0, x = 0, y = 0, z = 0, contact = -1, human = 1] = w;
  const base = { start, button: button ? 'soft' as const : 'power' as const };
  if (family === undefined) {
    return { ...base, state: 'charging', charge: 0, family: button ? 'under' : 'overhead', hand: 'fore', shot: null, duration: 0, contact: [0, 0, 0], human: true, finish: 1 };
  }
  const duration = ms / 1000;
  return { ...base, state: 'swinging', charge, family: FAMILIES[family] ?? 'side', hand: hand ? 'back' : 'fore' as Hand, shot: SHOTS[shot] ?? null,
    duration, contact: [x, y, z], human: Boolean(human), finish: contact < 0 ? 1 : Math.min(.99, Math.max(.6, contact * TICK / duration)) };
}
/** The stroke as it looks at `tick`; null before it began and after it ended. */
export function strokeAt(s: Stroke, tick: number): StrokeView | null {
  const elapsed = (tick - s.start) * TICK;
  if (elapsed <= 0 || s.state === 'swinging' && elapsed >= s.duration) return null;
  return { ...s, elapsed, charge: s.state === 'charging' ? Math.min(1, elapsed / config.swing.chargeTime) : s.charge };
}

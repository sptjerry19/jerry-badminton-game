import { Quaternion, Vector3, type Object3D } from 'three';
import { athlete } from '../Athlete';
import type { LungeDiveState } from '../LungeDive';
import { clamp, closing, mixPart, ramp, turned, type Controls, type Part, type Sides } from './Controls';
import { ankleHeight, tipFoot, wrap, type Footwork, type StepInput } from './Footwork';

/** Model metres, seconds and radians; `e` is how far the body is stretched out (0 to 1), `g` how far it has stood up again. */
const dive = {
  /** Height of the hips over the flight: a low push forward instead of a hop. */ path: [[0, .385], [.15, .345], [.4, .3], [.7, .225], [1, .114]] as const,
  /** The chest goes ahead of the hips this much earlier than in the game's own pose. */ pitch: .42,
  /** The racket is exactly the game's from here on, in `e`. */ reach: [.4, .72],
  /** The body arrives a moment after its place does: seconds and the most of it, metres of the court. */ slide: { time: .05, most: .16 },
  /** Share of the leg at which the push is over, seconds in which a leg swings to where it trails, and how fast the heel comes up, radians a second. */ push: .985, trail: .15, heel: 18,
  /** Lying: shoes stand on their toes behind the hips. */ prone: { tip: 1.12, apart: .068, back: .97, time: .13 },
  /** The palm meets the floor this long after the chest, and lets go in this part of the rise: first up, then away. */ palm: { from: .0, time: .09, off: [.34, .6], away: [.43, .68], high: .02, right: -.2, ahead: .02, /** It opens towards the floor in this part of the flight, by this much. */ open: [.35, 1], share: .8 },
  /** Pushed up from the floor: this much higher and further back. */ press: { up: .115, back: .085 },
  /** When each leg comes back under the body, in `g`. */ rise: { L: [.02, .42], R: [.4, .84] }, arc: .12,
};
const along = (path: readonly (readonly [number, number])[], x: number): number => {
  for (let i = 1; i < path.length; i++) { const [a, p] = path[i - 1]!, [b, q] = path[i]!; if (x <= b) return p + (q - p) * clamp((x - a) / (b - a), 0, 1); }
  return path[path.length - 1]![1];
};
/** An ankle: its place in the court and its turn in the figure's frame, and both when its present phase began. */
interface Shoe { at: Vector3; turn: Quaternion; from: Vector3; fromTurn: Quaternion; t: number; phase: 'push' | 'trail' | 'lie' | 'step' | 'stand'; /** Standing place of a push. */ place: { x: number; z: number; yaw: number; tip: number }; /** Place in which it lies, and the heading of the body then: the body turns on, the shoe does not. */ rest: Vector3; heading: number }
const shoe = (): Shoe => ({ at: new Vector3(), turn: new Quaternion(), from: new Vector3(), fromTurn: new Quaternion(), t: 0, phase: 'push', place: { x: 0, z: 0, yaw: 0, tip: 0 }, rest: new Vector3(), heading: 0 });

/** What a picture of the dive needs to know. */
export interface DivePicture {
  root: Object3D; hand: 1 | -1; /** Stature of the figure. */ size: number; /** Length of its leg. */ leg: number;
  state: LungeDiveState; /** How far the game has stretched the body out. */ e: number; /** Progress of standing up. */ g: number;
  /** 1 when the shuttle is at the strings. */ near: number;
  dt: number; /** Share of the dive in the picture. */ weight: number; /** Where the feet stand afterwards. */ input: StepInput;
}

/**
 * The drawn dive. The game decides where the body and the racket are; this gives them the weight of a person: one leg
 * pushes off and stays where it pushed, the chest lands low and slides a little, a hand takes the floor, and the legs
 * come back under the body one after the other. Every shoe and palm that touches the court stands still on it.
 */
export class DiveMotion {
  private readonly shoes: Sides<Shoe> = { R: shoe(), L: shoe() };
  private readonly lag = new Vector3(); private readonly was = new Vector3(); private readonly palm = new Vector3(); private palmT = 0; private palmYaw = 0; private landed = 0; private pushes: 'R' | 'L' = 'L';
  /** The legs belong to the dive. */
  active = false;

  /** Take the feet over where they stand. */
  private begin(feet: Footwork, p: DivePicture): void {
    const yaw = p.root.rotation.y, behind = (side: 'R' | 'L') => feet.feet[side].x * Math.sin(yaw) + feet.feet[side].z * Math.cos(yaw);
    this.pushes = behind('R') > behind('L') ? 'R' : 'L';
    for (const side of ['R', 'L'] as const) { const s = this.shoes[side], f = feet.feet[side]; s.phase = 'push'; s.t = 0; s.place = { x: f.x, z: f.z, yaw: f.yaw, tip: Math.max(0, f.tip) }; }
    this.lag.set(0, 0, 0); this.was.copy(p.root.position); this.landed = this.palmT = 0; this.active = true;
  }
  private go(s: Shoe, phase: Shoe['phase']): void { s.phase = phase; s.t = 0; s.from.copy(s.at); s.fromTurn.copy(s.turn); }

  /** Pose the body of `out` from the game's pose. `out` already holds the pose of an athlete on his feet. */
  draw(out: Controls, game: Controls, feet: Footwork, p: DivePicture): void {
    if (!this.active) this.begin(feet, p);
    const { root, size, dt, state, e } = p, scale = root.scale.x, c = Math.cos(root.rotation.y), n = Math.sin(root.rotation.y), down = state !== 'dive', rising = state === 'getUp';
    const local = (w: Vector3, to: Vector3) => { const dx = w.x - root.position.x, dz = w.z - root.position.z; return to.set((c * dx - n * dz) / scale * p.hand, (w.y - root.position.y) / scale, (n * dx + c * dz) / scale); };
    const world = (l: Vector3, to: Vector3) => { const x = l.x * p.hand * scale, z = l.z * scale; return to.set(root.position.x + c * x + n * z, root.position.y + l.y * scale, root.position.z - n * x + c * z); };
    this.landed = down ? this.landed + dt : 0;

    // ---- The body: low and forward, and a moment late.
    step.subVectors(root.position, this.was).setY(0); this.was.copy(root.position); if (step.length() > .6) step.set(0, 0, 0);
    this.lag.sub(step).multiplyScalar(Math.exp(-dt / dive.slide.time)); if (this.lag.length() > dive.slide.most) this.lag.setLength(dive.slide.most);
    shift.set((c * this.lag.x - n * this.lag.z) / scale * p.hand, 0, (n * this.lag.x + c * this.lag.z) / scale);
    if (!down) shift.y = along(dive.path, e) * size - game.hips.at.y;
    // Getting up starts with a push back and up, so that a knee fits under the body.
    if (rising) { const k = ramp(p.g, 0, .2) * (1 - ramp(p.g, .35, .8)); shift.y += dive.press.up * size * k; shift.z += dive.press.back * size * k; }
    for (const j of ['hips', 'torso', 'head', 'free'] as const) { part.at.copy(game[j].at); part.turn.copy(game[j].turn); part.at.add(shift); if (!down) this.pitch(part, game.hips.at, shift, dive.pitch * Math.sin(Math.PI * Math.pow(e, .8)), j === 'head' ? .4 : 1); mixPart(out[j], part, p.weight, out[j]); }
    { const k = (down ? 1 - ramp(p.g, dive.palm.off[0]!, dive.palm.off[1]!) : ramp(e, dive.palm.open[0]!, dive.palm.open[1]!)) * dive.palm.share * p.weight; out.free.turn.slerp(FLAT, k); out.fingers.curl += (-.05 - out.fingers.curl) * k; out.fingers.spread += (.7 - out.fingers.spread) * k; }
    // The racket is where the game has it from the moment it reaches for the shuttle; until then it goes with the arm.
    part.at.copy(game.racket.at); part.turn.copy(game.racket.turn); const loose = down ? 0 : 1 - Math.max(p.near, ramp(e, dive.reach[0]!, dive.reach[1]!)), bow = dive.pitch * Math.sin(Math.PI * Math.pow(e, .8)) * loose;
    part.at.addScaledVector(shift, loose); this.pitch(part, game.hips.at, shift, bow, 1); mixPart(out.racket, part, p.weight, out.racket);

    // ---- The legs.
    for (const side of ['R', 'L'] as const) {
      const s = this.shoes[side], x = side === 'R' ? 1 : -1, window = dive.rise[side], ankle = ankleHeight * size; s.t += dt;
      const standing = (wx: number, wz: number, yaw: number) => { local(goal.set(wx, root.position.y, wz), flat.at); flat.at.y += ankle; flat.turn.setFromAxisAngle(up, wrap(yaw - root.rotation.y) * p.hand); };
      if (s.phase === 'push') {
        // It stands until the leg is straight; the heel has come up by then.
        standing(s.place.x, s.place.z, s.place.yaw); hip(out, x, size); const far = (tip: number) => tipped(flat, tip, size).distanceTo(hipAt);
        let tip = s.place.tip; const most = Math.min(.95, tip + dive.heel * dt); while (tip < most && far(tip) > p.leg * dive.push) tip = Math.min(most, tip + .03); s.place.tip = tip; const over = far(tip) > p.leg;
        tipFoot(flat, tip, size); world(flat.at, s.at); s.turn.copy(flat.turn);
        if (down || over || side !== this.pushes) this.go(s, 'trail');
      }
      if (s.phase === 'trail' && down) { this.go(s, 'lie'); s.heading = root.rotation.y; }
      if (rising && s.phase === 'lie' && p.g >= window[0]!) this.go(s, 'step');
      if (s.phase === 'trail') {
        // The game's leg, carried along with the body.
        const from = game.feet[side], u = ramp(s.t, 0, dive.trail); world(goal.copy(from.at).add(shift), goal); s.at.lerpVectors(s.from, goal, u); s.turn.slerpQuaternions(s.fromTurn, from.turn, u);
      } else if (s.phase === 'lie') {
        const u = ramp(s.t, 0, dive.prone.time); hip(game, x, size); flat.at.set(game.hips.at.x + x * dive.prone.apart * size, ankle, hipAt.z + p.leg * dive.prone.back + .085 * size); flat.turn.setFromAxisAngle(up, wrap(s.heading - root.rotation.y) * p.hand - x * .12);
        tipFoot(flat, dive.prone.tip, size); if (s.t <= dt) world(flat.at, s.rest); const over = ramp(s.t, 0, dive.prone.time * .8); s.at.lerpVectors(s.from, s.rest, over); s.at.y = Math.max(s.rest.y, s.from.y) + (s.rest.y - Math.max(s.rest.y, s.from.y)) * clamp(s.t / dive.prone.time, 0, 1) ** 2; s.turn.slerpQuaternions(s.fromTurn, flat.turn, u);
      } else if (s.phase === 'step') {
        const u = clamp((p.g - window[0]!) / (window[1]! - window[0]!), 0, 1), k = ramp(u, .14, .9), h = feet.place(p.input, side); standing(h.x, h.z, h.yaw); world(flat.at, goal);
        s.at.lerpVectors(s.from, goal, k); s.at.y += dive.arc * Math.sin(Math.PI * Math.pow(u, .72)); s.turn.slerpQuaternions(s.fromTurn, flat.turn, ramp(u, .12, .88));
        if (u >= 1) { s.phase = 'stand'; s.place = { ...h, tip: 0 }; }
      }
      if (s.phase === 'stand') { standing(s.place.x, s.place.z, s.place.yaw); world(flat.at, s.at); s.turn.copy(flat.turn); }
      local(s.at, out.feet[side].at); out.feet[side].turn.copy(s.turn); out.toes[side] = 0;
      // Whatever ends the dive, the feet go on from here.
      nose.set(0, 0, -1).applyQuaternion(s.turn); const over = Math.asin(clamp(-nose.y, -1, 1)), turn = Math.abs(nose.y) < .8 ? Math.atan2(-nose.x, -nose.z) * p.hand : 0;
      feet.stand(side, s.at.x, s.at.z, root.rotation.y + turn, Math.max(0, out.feet[side].at.y - ankle) * scale, s.phase === 'stand' ? 0 : clamp(over, 0, .95), p.input);
    }
    // Hips rise no further than the shoes on the floor let them.
    if (down) { let need = 0; for (const side of ['R', 'L'] as const) if (this.shoes[side].phase !== 'step') { hip(out, side === 'R' ? 1 : -1, size); const a = out.feet[side].at, far = Math.hypot(a.x - hipAt.x, a.z - hipAt.z), leg = p.leg * .99; need = Math.max(need, hipAt.y - a.y - Math.sqrt(Math.max(0, leg * leg - far * far))); } need = clamp(need, 0, Math.max(0, out.hips.at.y - .1 * size)); for (const j of [out.hips, out.torso, out.head]) j.at.y -= need; }

    // ---- The free hand takes the floor under the shoulder and holds until the first foot stands.
    if (down) {
      const P = dive.palm; if (this.palmT === 0) { hold.set(out.torso.at.x + P.right * size, P.high * size, out.torso.at.z - (.2 + P.ahead) * size); world(hold, this.palm); this.palmYaw = root.rotation.y; }
      // It comes down onto its place from above and is lifted before it leaves.
      this.palmT += dt; const gone = rising ? ramp(p.g, P.off[0]!, P.off[1]!) : 0, on = ramp(this.landed, P.from, P.from + P.time * .7) * (1 - (rising ? ramp(p.g, P.away[0]!, P.away[1]!) : 0)), high = (1 - ramp(this.landed, P.from, P.from + P.time)) * .07 * size + .12 * size * Math.sqrt(gone);
      local(this.palm, part.at); part.at.y += high; part.turn.setFromAxisAngle(up, wrap(this.palmYaw - root.rotation.y) * p.hand).multiply(FLAT); mixPart(out.free, part, on, out.free); out.fingers.curl += (-.05 - out.fingers.curl) * on; out.fingers.spread += (.7 - out.fingers.spread) * on;
    }
  }
  /** Lean a part forward about the hips. */
  private pitch(j: Part, hips: Vector3, moved: Vector3, angle: number, turn: number): void { about.copy(hips).add(moved); turned(-angle, 0, 0, lean); j.at.sub(about).applyQuaternion(lean).add(about); j.turn.premultiply(turned(-angle * turn, 0, 0, lean)); }
}
const up = new Vector3(0, 1, 0), step = new Vector3(), shift = new Vector3(), goal = new Vector3(), nose = new Vector3(), hipAt = new Vector3(), hold = new Vector3(), about = new Vector3(), lean = new Quaternion();
const part: Part = { at: new Vector3(), turn: new Quaternion() }, flat: Part = { at: new Vector3(), turn: new Quaternion() }, probe: Part = { at: new Vector3(), turn: new Quaternion() };
/** Palm down, fingers forward and a little out. */
const FLAT = new Quaternion().setFromAxisAngle(up, .2).multiply(turned(0, 0, -Math.PI / 2)).multiply(turned(Math.PI / 2, 0, 0));
function hip(out: Controls, x: number, size: number): void { hipAt.set(.052 * x, athlete.ankleY - .005, 0).multiplyScalar(size).applyQuaternion(out.hips.turn).add(out.hips.at); }
function tipped(p: Part, tip: number, size: number): Vector3 { probe.at.copy(p.at); probe.turn.copy(p.turn); tipFoot(probe, tip, size); return probe.at; }

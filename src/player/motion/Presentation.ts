import { Quaternion, Vector3, type Object3D } from 'three';
import { athlete } from '../Athlete';
import { config } from '../../game/GameConfig';
import { bodyOf, type WornBody } from '../HumanBody';
import type { PlayerController } from '../PlayerController';
import type { SimulationFigure } from '../../simulation/SimulationFigure';
import { diveExtension } from '../LungeDive';
import { clamp, closing, createControls, mixPart, racketAlong, ramp, sameFace, SHAFT, turned, type Controls, type Part, type Sides } from './Controls';
import { DiveMotion } from './Dive';
import { ankleHeight, Footwork, gait, mostTip, tipFoot, wrap, type Place, type StepInput } from './Footwork';
import { clipFor, CLIPS, createSample, OPEN_PALM, sampleClip, type Clip, type ClipName, type Sample } from './Strokes';

/** What the picture knows beyond the figure itself. All of it is optional. */
export interface Aids {
  /** What the eyes follow, in the court. */ look?: Vector3 | null;
  /** This player's side was the last to strike. */ struck?: boolean;
  /** The next contact this player can expect: seconds, and metres over the feet, to the racket side and forward. */
  incoming?: { seconds: number; height: number; right: number; forward: number } | null;
}
/** Model metres, seconds and radians. */
const body = {
  /** How fast the hips come up again after a wide stance, per second. */ rise: 9,
  /** Bent toes stretch again, per second. */ toes: 15, /** No shoe tips faster than this, radians a second. */ tilt: 18,
  ready: { drop: .062, hips: -.12, chest: -.26, width: .15, out: .2, heels: .1 },
  breathe: { rate: 1.9, drop: .0045, sway: .008, swayRate: 3.1 },
  run: { lean: .1, side: .05, back: -.1, drop: .012, arms: .07, hipSwing: .13, bob: .01 },
  /** Hips turn towards a run sideways, and open to the racket side for a run back. */ hipYaw: { side: 1, back: -.95, rate: 11 },
  /** The body's weight trails its feet: stiffness and how far, in court metres. */ weight: { stiff: 17, damp: .8, most: .11, lean: .0052 },
  split: { rise: .02, load: .05 }, land: { sink: .1, fade: 8 }, load: .07,
  /** Racket of the game: seconds from the contact in which the drawn one joins it and lets go of it. A shuttle nearer than `near` metres to its strings calls it sooner, but never before `since`. */
  pin: { /** Without a shuttle the time of the stroke says it. */ start: -.065, on: -.01, /** It lets go this long after the planned contact if none came; without a shuttle sooner. */ hold: .11, held: .009, /** Weight of the authored angle of the racket at the contact, and the share of the arm's reach that the grip may be away. Little of it, and the wrist follows a fast racket while the hand keeps its way. */ own: .22, far: .97, /** How much a near contact turns the racket head up. */ steep: 1.6, /** The hand stays this far from the shoulder, model metres. */ clear: .2, /** Seconds before the strings meet the shuttle. */ soon: [.03, .075], /** And metres, for a slow one. */ near: [.28, .85], /** Never sooner than this in the stroke: until then the game's racket is still on its way back. */ since: [-.075, -.03], /** Most of it gained in a second. */ rate: 24, /** A shuttle this near to the strings that the game calls struck was struck now. */ struck: 1.2, /** Seconds in which the bent stroke becomes its own again. */ after: .2 },
  /** The whole stroke bends towards the place where the game plans to meet the shuttle: over these seconds. */ aim: { from: -.12, on: -.015, /** The shuttle itself instead of the plan. */ real: [-.04, .015] },
  /** Waiting arms go back this long before the contact. */ wait: -.26, notice: .62,
  look: { yaw: 1.05, pitch: .6, rate: 13 },
};
const READY: Sample = (() => { const s = createSample(); s.hips = [body.ready.hips, 0, 0]; s.at = [0, body.ready.drop, 0]; s.chest = [body.ready.chest, 0, 0]; s.grip = [.12, .145, .225]; s.free = [-.115, .15, .235]; s.racket.copy(racketAlong([.12, .82, .56], [.25, -.55, .8])); s.palm.copy(turned(...OPEN_PALM)); return s; })();
const KEYS = ['hips', 'at', 'chest', 'grip', 'free', 'head', 'fingers'] as const;
function mixSample(a: Sample, b: Sample, t: number, out: Sample): Sample { for (const k of KEYS) for (let i = 0; i < 3; i++) out[k][i] = a[k][i]! + (b[k][i]! - a[k][i]!) * t; out.racket.slerpQuaternions(a.racket, b.racket, t); out.palm.slerpQuaternions(a.palm, b.palm, t); return out; }
const yAxis = new Vector3(0, 1, 0), q0 = new Quaternion(), q1 = new Quaternion(), v0 = new Vector3(), v1 = new Vector3(), v2 = new Vector3();
/** Yaw first, then lean and tilt about the turned axes. */
const facing = (pitch: number, yaw: number, roll: number, out: Quaternion): Quaternion => out.setFromAxisAngle(yAxis, yaw).multiply(turned(pitch, 0, roll, q1));

/** Draws one figure as an athlete: reads the game, writes only controls of the visible body. */
class Motion {
  readonly feet = new Footwork(); private readonly dive = new DiveMotion();
  private readonly out = createControls(); private readonly game = createControls();
  private readonly base = createSample(); private readonly stroke = createSample(); private readonly goal = createSample(); private readonly contact = createSample(); private readonly shown = createSample();
  private fresh = true; private time = 0; private readonly was = new Vector3(); private readonly vel = new Vector3(); private readonly speed = new Vector3();
  private readonly hips = new Vector3(); private readonly hipsVel = new Vector3(); private leanX = 0; private leanZ = 0; private hipYaw = 0;
  private clip: ClipName | null = null; private clipT = 0; private clipW = 0; private swung = false; private pin = 0; private left = Infinity; private gap = Infinity; private sure = 0; private readonly spot = new Vector3(); private readonly seen = new Vector3(); private hit = false; private readonly bentAt = new Vector3(); private readonly bentTurn = new Quaternion(); private wind = { from: 0, at: 0 }; private air = 0; private airLegs = 0; private game01 = 0; private moodT = 0; private sinceClip = 0; private offer = 0; private headYaw = 0; private headPitch = 0; private drop = 0; private dropVel = 0; private sunk = 0;
  private readonly toes = { R: 0, L: 0 }; private readonly tilt = { R: 0, L: 0 };
  private readonly parts: Sides<Part> = { R: createControls().free, L: createControls().free };
  constructor(private readonly fig: SimulationFigure, private readonly worn: WornBody) {}

  /** Start again from a standing pose at the present place. */
  reset(): void { this.fresh = true; this.clip = null; this.left = Infinity; this.hit = false; this.clipW = this.pin = this.air = this.airLegs = this.game01 = 0; }

  update(pl: PlayerController, dt: number, aids: Aids): void {
    const { fig, worn, shown } = this, { root } = fig, scale = root.scale.x, size = worn.stature, hand = fig.rig.hand, yaw = root.rotation.y, unit = scale * size;
    const moved = v0.subVectors(root.position, this.was); moved.y = 0; if (moved.length() > gait.teleport) this.reset();
    this.time += dt;
    if (this.fresh) { this.vel.set(0, 0, 0); this.speed.copy(this.vel); this.hips.copy(root.position).setY(0); this.hipsVel.set(0, 0, 0); this.leanX = this.leanZ = this.hipYaw = this.headYaw = this.headPitch = this.dropVel = 0; this.drop = body.ready.drop; }
    else if (dt > 1e-4) { v1.copy(moved).divideScalar(dt); if (v1.length() > 9) v1.setLength(9); this.vel.lerp(v1, closing(70, dt)); }
    this.was.copy(root.position);
    const ctx = fig.animation.context, action = pl.lungeDive.state, grounded = pl.grounded, height = Math.max(0, root.position.y), g = config.jump.gravity;
    const untilFloor = grounded ? 0 : (pl.vel.y + Math.sqrt(Math.max(0, pl.vel.y ** 2 + 2 * g * height))) / g, v = Math.hypot(this.vel.x, this.vel.z);
    const c = Math.cos(yaw), s = Math.sin(yaw), right = (c * this.vel.x - s * this.vel.z) * hand, forward = -(s * this.vel.x + c * this.vel.z);

    // ---- The stroke: which clip, and where in it.
    // The stroke that ended the rally is played to its end before the joy or the disappointment.
    const view = fig.swing.view, mood = view || (this.swung && this.clip !== 'win' && this.clip !== 'lose' && this.clipT < .3) ? null : fig.mood, wanted = view?.state === 'swinging' ? view.elapsed - view.duration / 2 : null, before = this.clip;
    let goalT: number | null = null, rate = 0;
    if (view && wanted !== null) {
      if (!this.swung) { this.clip = clipFor(view.shot, view.hand, grounded && aids.incoming && view.family === 'overhead' ? Math.min(view.contact[1], aids.incoming.height + .08) : view.contact[1], -view.contact[2], !grounded); if (this.clipW < .15) this.clipT = wanted; this.wind = { from: this.clipT, at: wanted }; }
      this.swung = true; goalT = wanted; rate = 26;
    } else {
      if (this.swung && this.clip) { goalT = this.clipT + dt; rate = 0; if (goalT > .6 || this.clipT > .2 && v > 1.2 && this.clipW < .05) { this.swung = false; this.clip = null; goalT = null; } }
      const soon = aids.incoming, free = action === 'none' && ctx !== null && !mood && !fig.tossing;
      if (view?.state === 'charging') { this.swung = false; this.clip = view.family === 'overhead' ? grounded ? 'clear' : 'jumpSmash' : 'lift'; goalT = view.family === 'overhead' ? body.wait : -.3; rate = 14; }
      else if (free && soon && soon.seconds < body.notice && (!this.swung || this.clipT > .22)) { this.swung = false; this.clip = clipFor(null, soon.right < -.12 ? 'back' : 'fore', soon.height, soon.forward, !grounded); if (this.clip === 'block' && soon.forward > .5) this.clip = 'lift'; goalT = Math.min(soon.height > 1.34 ? body.wait : -.2, -soon.seconds); rate = 14; }
    }
    if (fig.tossing) { this.swung = false; this.clip = fig.serve.kind === 'short' ? 'serveLow' : 'serveHigh'; goalT = -.3; rate = 14; }
    this.moodT = mood ? this.moodT + dt : 0;
    if (mood) { this.swung = true; this.clip = mood === 'celebrate' ? 'win' : 'lose'; goalT = this.moodT; rate = 0; }
    if (action === 'lunge' || action === 'lungeRecover') if (!view) { this.clip = 'net'; this.swung = true; goalT = action === 'lunge' ? -.2 + .2 * Math.min(1, pl.lungeDive.elapsed / .12) : .02 + pl.lungeDive.elapsed; rate = 30; }
    if (goalT !== null) { if (this.clip !== before && this.clipW < .15) this.clipT = goalT; if (!grounded && !mood && wanted === null) goalT = Math.max(goalT, body.wait); const late = goalT - this.clipT; this.clipT = rate ? this.clipT + late * closing(rate, dt) + (view?.state === 'swinging' ? 0 : 0) : goalT; if (wanted !== null) this.clipT = this.through(wanted); }
    this.sinceClip = this.clip === before ? this.sinceClip + dt : 0;
    const clip: Clip | null = this.clip ? CLIPS[this.clip] : null, holds = goalT !== null;
    const full = holds ? mood || fig.tossing ? 1 : (this.swung ? 1 - ramp(this.clipT, v > 1.2 ? .16 : .3, v > 1.2 ? .34 : .58) : this.clipT > body.wait - .04 ? .92 : .8) : 0;
    this.clipW += (full - this.clipW) * closing(wanted !== null ? 30 : full > this.clipW ? 10 : 12, dt); if (!holds && this.clipW < .02) { this.clipW = 0; this.clip = null; }
    const w = clip ? this.clipW : 0;

    // ---- Feet.
    const ready = body.ready, wide = ready.width + (pl.motion.splitWidth - .063) * .5, runs = ramp(v, .5, 2.4), feetOfClip = clip?.feet, set = Boolean(feetOfClip && w > .25 && this.clipT >= feetOfClip.from && this.clipT <= feetOfClip.to && v < 3.2);
    const angle = Math.atan2(right, forward), sideways = Math.abs(angle) < 1.9 ? clamp(angle, -1.35, 1.35) * .72 * body.hipYaw.side : body.hipYaw.back * -1 * (right < -1.5 ? -1 : 1);
    const wantYaw = set ? 0 : -sideways * runs * (1 - w * .6); this.hipYaw += wrap(wantYaw - this.hipYaw) * closing(body.hipYaw.rate, dt);
    const split = ramp(this.feet.hop, 0, .1) * (1 - ramp(this.feet.hop, .3, .5)), spread = (wide + .035 * split) * (1 - .5 * runs);
    const homes: Sides<Place> = set ? feetOfClip! : { R: { right: spread, forward: -.01, out: ready.out }, L: { right: -spread, forward: .01, out: ready.out } };
    const metres = (p: Place): Place => ({ right: p.right * unit, forward: p.forward * unit, out: p.out });
    const input: StepInput = { x: root.position.x, z: root.position.z, vx: this.vel.x, vz: this.vel.z, yaw, hipYaw: this.hipYaw * hand, hand, homes: { R: metres(homes.R), L: metres(homes.L) }, sinceHit: ctx?.receiveT ?? Infinity, stroke: set, lead: set ? feetOfClip!.lead : null, airborne: !grounded, untilFloor };
    const diving = action === 'dive' || action === 'down' || action === 'getUp';
    if (!diving) this.dive.active = false;
    if (this.fresh) this.feet.reset(input); else if (dt > 0 && !diving) this.feet.step(dt, input);

    // ---- Weight: the hips trail the feet and swing past them, the trunk leans against it.
    if (dt > 0) {
      const { stiff, damp, most, lean } = body.weight, n = Math.ceil(dt / .009), h = dt / n;
      for (let i = 0; i < n; i++) for (const a of ['x', 'z'] as const) { const goal = root.position[a] - this.vel[a] * (dt - h * (i + 1)); this.hipsVel[a] += (stiff * stiff * (goal - this.hips[a]) + 2 * damp * stiff * (this.vel[a] - this.hipsVel[a])) * h; this.hips[a] += this.hipsVel[a] * h; }
      v0.subVectors(this.hips, root.position).setY(0); if (v0.length() > most) { v0.setLength(most); this.hips.copy(root.position).add(v0).setY(0); }
      const ax = v0.x * stiff * stiff, az = v0.z * stiff * stiff, aSide = (c * ax - s * az) * hand, aFront = -(s * ax + c * az); // against the way it speeds up
      this.leanX += (clamp(aFront * lean, -.2, .2) - this.leanX) * closing(16, dt); this.leanZ += (clamp(aSide * lean, -.16, .16) - this.leanZ) * closing(16, dt);
    }

    // ---- Posture.
    const t = this.time, B = body.breathe, base = mixSample(READY, READY, 0, this.base), calm = 1 - runs, beat = this.feet.beat * 2 * Math.PI;
    base.at[1]! += B.drop * Math.sin(t * B.rate * 2) * calm; base.at[0]! += B.sway * Math.sin(t * B.swayRate) * calm; base.chest[0]! += .012 * Math.sin(t * B.rate) * calm; base.grip[1]! += .004 * Math.sin(t * B.rate * 2 + 1) + (pl.motion.guard - .93) * .09;
    const f = clamp(forward / 4, -1, 1.45), r = clamp(right / 4, -1, 1), R = body.run;
    if (runs > 0) {
      base.at[1]! += runs * (R.drop - .014 * Math.max(0, Math.abs(f) - .5) + R.bob * Math.cos(beat * 2)); base.chest[0]! += runs * (-R.lean * Math.max(0, f) - R.back * Math.max(0, -f) - R.side * Math.abs(r)); base.chest[2]! += -.07 * r * runs;
      const swing = Math.sin(beat) * runs; base.hips[1]! += R.hipSwing * swing * (.4 + .6 * Math.abs(f)); base.hips[2]! += .035 * Math.sin(beat) * runs; base.chest[1]! += -.16 * swing * (.3 + .7 * Math.abs(f));
      base.grip[2]! += R.arms * .45 * swing * f; base.grip[1]! += .012 * Math.cos(beat * 2) * runs; base.free[2]! -= R.arms * 1.25 * swing * (.35 + .65 * Math.abs(f)) + .03 * runs; base.free[0]! -= .035 * runs * (1 - Math.abs(f) * .6);
    }
    base.at[1]! += split * body.split.load * ramp(this.feet.hop, .16, .26) - body.split.rise * Math.sin(Math.PI * clamp(this.feet.hop / gait.split.time, 0, 1));
    base.chest[0]! -= .07 * split;
    sameFace(base.racket, shown.racket); if (clip) { sampleClip(clip, this.clipT, this.stroke); sameFace(this.stroke.racket, shown.racket); }
    const goal = clip && w > 0 ? mixSample(base, this.stroke, w, this.goal) : base, landed = pl.timeSinceLanding;
    goal.at[1]! += grounded ? body.load * (ctx?.jumpLoad ?? 0) + (landed < .8 ? body.land.sink * Math.min(1, pl.landingImpact / 7) * Math.exp(-landed * body.land.fade) : 0) : -goal.at[1]! * .75;
    if (this.fresh) mixSample(goal, goal, 0, shown); else mixSample(shown, goal, closing(14 + 50 * (wanted !== null ? 1 : w * .5 * ramp(this.sinceClip, .05, .25)), dt), shown);
    // The height of the hips has weight of its own.
    if (this.fresh) this.drop = goal.at[1]!; else if (dt > 0) { const n = Math.ceil(dt / .009), h = dt / n, k = grounded ? 24 : 18; for (let i = 0; i < n; i++) { this.dropVel += (k * k * (goal.at[1]! - this.drop) - 2 * .85 * k * this.dropVel) * h; this.drop += this.dropVel * h; } }

    const out = this.out, hipsYaw = this.hipYaw + shown.hips[1]!;
    v0.subVectors(this.hips, root.position); const offX = (c * v0.x - s * v0.z) / scale * hand, offZ = (s * v0.x + c * v0.z) / scale;
    out.hips.at.set(offX + shown.at[0]! * size, (athlete.hipY - this.drop) * size, offZ - shown.at[2]! * size); facing(shown.hips[0]! + this.leanX * .35, hipsYaw, shown.hips[2]!, out.hips.turn);
    // The chest keeps looking at the net while the hips run.
    const chest = facing(shown.chest[0]! + this.leanX, shown.chest[1]! - this.hipYaw * .82, shown.chest[2]! - this.leanZ, q0);
    out.torso.turn.copy(out.hips.turn).multiply(chest); out.torso.at.set(0, athlete.waistY - athlete.hipY, 0).multiplyScalar(size).applyQuaternion(out.hips.turn).add(out.hips.at);

    // ---- Legs: in the air they are the jump's, on the floor the court holds them.
    this.air = grounded ? 0 : this.air + dt; const wantAir = grounded ? 0 : ramp(this.air, 0, .12) * ramp(untilFloor, .03, gait.reach); this.airLegs = grounded ? this.airLegs * (1 - closing(40, dt)) : wantAir;
    const cut = clip && clip.feet === undefined && w > .2 ? ramp(this.clipT, -.06, .12) : 0, cocked = clip && w > .2 ? 1 : .35;
    for (const side of ['R', 'L'] as const) {
      const foot = this.feet.feet[side], p = this.parts[side], dx = foot.x - root.position.x, dz = foot.z - root.position.z;
      p.at.set((c * dx - s * dz) / scale * hand, (ankleHeight * size) + (foot.lift - (grounded ? 0 : height)) / scale, (s * dx + c * dz) / scale); p.turn.setFromAxisAngle(yAxis, wrap(foot.yaw - yaw) * hand);
      if (!grounded) p.at.y = Math.max(p.at.y, ankleHeight * size - .1 * size);
      const u = foot.standing ? 1 : foot.t / foot.time, floor = grounded ? foot.standing ? 1 : 1 - ramp(u, 0, .3) * (1 - ramp(u, .55, 1)) : 0, held = floor > 0 ? this.heel(p, side, Math.max(0, foot.tip) + ready.heels * calm * (1 - w)) : 0;
      // A shoe comes off the floor and back onto it in the tilt that it has there.
      let tip = foot.tip + (held - foot.tip) * (foot.tip < 0 ? floor * (1 - Math.min(1, -foot.tip / .25)) : floor);
      // The leg may come within reach all at once; the heel still goes down at the pace of a foot.
      if (!this.fresh && dt > 0) tip = this.tilt[side] + clamp(tip - this.tilt[side], -body.tilt * dt, body.tilt * dt); this.tilt[side] = tip;
      // The toes stay flat on the floor while the heel is up.
      tipFoot(p, tip, size); out.toes[side] = Math.max(0, tip) * floor * (1 - this.airLegs);
      if (this.airLegs > .001) {
        const a = side === 'R' ? { x: .085, y: .1 + .1 * cocked - .09 * cut, z: .15 * cocked + .02 - .3 * cut, tip: .9 - .5 * cut } : { x: -.085, y: .06 + .09 * cut, z: -.07 * cocked + .27 * cut, tip: .6 + .35 * cut }, legs = out.feet[side];
        legs.at.set(a.x * size + out.hips.at.x, (ankleHeight + a.y) * size, a.z * size + out.hips.at.z); facing(-a.tip, hipsYaw * .6 - (side === 'R' ? .15 : -.15), 0, legs.turn); mixPart(p, legs, this.airLegs, legs);
      } else { out.feet[side].at.copy(p.at); out.feet[side].turn.copy(p.turn); }
    }
    this.settle(out, size, dt);
    this.bend(out, size, dt);

    // ---- Arms and racket.
    const hold = (from: readonly number[], to: Part, turn: Quaternion) => { to.at.set(from[0]!, from[1]!, -from[2]!).multiplyScalar(size).applyQuaternion(out.torso.turn).add(out.torso.at); to.turn.copy(turn); };
    hold(shown.grip, out.racket, shown.racket); hold(shown.free, out.free, q1.copy(out.torso.turn).multiply(shown.palm));
    out.fingers.curl = shown.fingers[0]! + .18 * runs * (1 - w); out.fingers.spread = shown.fingers[1]!; out.fingers.loose = clamp(shown.fingers[2]!, 0, 1);
    // The server's free hand holds the shuttle, and for a moment follows the toss.
    this.offer += ((fig.tossing && aids.look ? 1 : 0) - this.offer) * closing(fig.tossing ? 14 : 20, dt);
    if (this.offer > .01 && aids.look) { v0.subVectors(aids.look, root.position); v0.set((c * v0.x - s * v0.z) / scale * hand, v0.y / scale - .02 * size, (s * v0.x + c * v0.z) / scale); if (v0.distanceTo(out.torso.at) < .55) out.free.at.lerp(v0, this.offer); }
    worn.readGame(this.game);
    // The drawn racket joins the game's as the shuttle comes to its strings. Once the shuttle has left, the stroke runs on by itself and what it was bent by fades.
    const P = body.pin, A = body.aim, live = aids.struck !== undefined && aids.look, gap = live ? this.fig.rig.racketFaceWorld(v2).distanceTo(live) : Infinity, { at: freeAt, turn: freeTurn } = authored; freeAt.copy(out.racket.at); freeTurn.copy(out.racket.turn);
    if (wanted === null || !view) { this.hit = false; this.gap = Infinity; this.sure = this.pin = 0; }
    const free = wanted === null || !view || this.hit || wanted > (live ? P.hold : P.held);
    if (!free) {
      // Seconds until the strings and the shuttle are together, as they move now.
      const soon = this.gap < 9 && gap < this.gap && dt > 0 ? gap * dt / (this.gap - gap) : gap < .3 ? 0 : 1; this.gap = gap;
      if (wanted > -.06 && aids.struck && gap < P.struck) { this.hit = true; this.pin = 1; }
      else this.pin += clamp((live ? Math.max(1 - ramp(soon, P.soon[0]!, P.soon[1]!), 1 - ramp(gap, P.near[0]!, P.near[1]!)) * ramp(wanted, P.since[0]!, P.since[1]!) : ramp(wanted, P.start, P.on)) - this.pin, 0, live ? P.rate * dt : 1);
      // Where the strings meet it: as the game planned, and later where the shuttle really is.
      if (!this.hit) this.spot.fromArray(view.contact).divideScalar(scale);
      if (live && !this.hit) { const real = this.inside(v1.copy(live), v1), far = real.distanceTo(this.seen); if (far < .5 && dt > 0) real.addScaledVector(v0.subVectors(real, this.seen), Math.min(soon, .05) / dt); this.inside(this.seen.copy(live), this.seen); this.sure = Math.max(this.sure, ramp(wanted, A.real[0]!, A.real[1]!)); if (real.distanceTo(this.spot) < .45) this.spot.lerp(real, this.sure); }
      const k = clip ? ramp(wanted, A.from, A.on) * w : 0;
      if (k > 0) {
        // Where the grip is at the contact as authored, and where it has to be for the strings to be at that place.
        sampleClip(clip!, 0, this.contact); const own = new Vector3(this.contact.grip[0], this.contact.grip[1], -this.contact.grip[2]!).multiplyScalar(size).applyQuaternion(out.torso.turn).add(out.torso.at), to = this.reachFor(out, v0.copy(this.spot), this.game.racket.at.distanceTo(this.faceOf(v2)), own, this.contact.racket, size);
        aimed.at.copy(out.racket.at).add(to.at).sub(own); aimed.turn.copy(out.racket.turn).premultiply(new Quaternion().copy(to.turn).multiply(q1.copy(this.contact.racket).invert())); this.swingOver(out, aimed, k, size);
      }
      sameFace(this.game.racket.turn, out.racket.turn); if (this.pin > .002) this.swingOver(out, this.meet(out, size), this.pin, size);
      this.bentAt.copy(out.racket.at).sub(freeAt).applyQuaternion(q1.copy(out.torso.turn).invert()); this.bentTurn.copy(freeTurn).invert().premultiply(out.racket.turn); if (this.bentTurn.w < 0) this.bentTurn.set(-this.bentTurn.x, -this.bentTurn.y, -this.bentTurn.z, -this.bentTurn.w); this.left = 0;
    } else if (this.left < P.after) {
      this.left += dt; aimed.at.copy(this.bentAt).applyQuaternion(out.torso.turn).add(freeAt); aimed.turn.copy(freeTurn).premultiply(this.bentTurn); this.swingOver(out, aimed, 1 - ramp(this.left, 0, P.after), size);
    }
    const wish = clip ? clip.elbow : [.5, -1, .35]; out.elbows.R.set(.5, -1, .35).lerp(v0.set(wish[0]!, wish[1]!, wish[2]!), w);
    this.stretch(out, size);

    // ---- Head: it stays on the shuttle.
    let look = 0, tilt = 0; if (aids.look) { v0.subVectors(aids.look, root.position); v0.y -= 1.45 * size; const ahead = -(s * v0.x + c * v0.z), aside = (c * v0.x - s * v0.z) * hand, flat = Math.hypot(ahead, aside); if (flat > .4) { look = clamp(Math.atan2(-aside, ahead), -body.look.yaw, body.look.yaw); tilt = clamp(Math.atan2(v0.y, flat), -body.look.pitch, body.look.pitch * 1.2); } } else if (w > .2 && clip && /clear|smash|drop/.test(clip.name)) tilt = .45 * ramp(this.clipT, -.5, -.2) * (1 - ramp(this.clipT, 0, .2));
    const k = this.fresh ? 1 : closing(body.look.rate, dt); this.headYaw += (look - this.headYaw) * k; this.headPitch += (tilt - this.headPitch) * k;
    out.head.at.set(0, athlete.neckY - athlete.waistY, 0).multiplyScalar(size).applyQuaternion(out.torso.turn).add(out.torso.at); facing(this.headPitch - .04 + shown.head[0]!, this.headYaw + shown.head[1]!, shown.head[2]!, out.head.turn); q1.copy(out.torso.turn); out.head.turn.slerp(q1, .12);

    // ---- A dive: the game's own pose, with weight. Afterwards what is left of it fades.
    this.game01 = this.fresh ? (diving ? 1 : 0) : this.game01 + ((diving ? 1 : 0) - this.game01) * closing(diving ? 26 : 12, dt); if (this.game01 > .995) this.game01 = 1; else if (this.game01 < .005) this.game01 = 0;
    if (diving) {
      const d = pl.lungeDive, up = config.dive.getUpTime * (1 - config.dive.downShare);
      this.dive.draw(out, this.game, this.feet, { root, hand, size, leg: worn.reach.leg, state: action, e: diveExtension(action, d.elapsed, d.duration), g: action === 'getUp' ? clamp(d.elapsed / up, 0, 1) : 0, near: this.near(aids.look), dt, weight: this.game01, input });
      this.bend(out, size, dt);
    } else if (this.game01) { const m = this.game01, a = this.game; for (const j of ['hips', 'torso', 'head', 'free', 'racket'] as const) mixPart(out[j], a[j], m, out[j]); }
    out.since = this.fresh ? 0 : Math.max(dt, 1e-5); worn.controls = out; this.fresh = false;
  }
  /** The middle of the game's strings in the frame of Controls. */
  private faceOf(out: Vector3): Vector3 { return this.inside(this.fig.rig.racketFaceWorld(out), out); }
  /** A point of the court in the frame of Controls. */
  private inside(at: Vector3, out: Vector3): Vector3 {
    const { rig, root } = this.fig, c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y), scale = root.scale.x, x = at.x - root.position.x, z = at.z - root.position.z;
    return out.set((c * x - s * z) / scale * rig.hand, (at.y - root.position.y) / scale, (s * x + c * z) / scale);
  }
  /** The game's racket as the stroke would hold it: the strings are exactly where the game has them. */
  private meet(out: Controls, size: number): Part { const face = this.faceOf(v0); return this.reachFor(out, face, face.distanceTo(this.game.racket.at), out.racket.at, out.racket.turn, size); }
  /** A racket whose strings are at `face`; the handle runs from there to the authored hand, as near as its length and the arm allow. */
  private reachFor(out: Controls, face: Vector3, long: number, hand: Vector3, racket: Quaternion, size: number): Part {
    const to = meeting, { own, far } = body.pin, shoulder = v2.set(.1, .25, 0).multiplyScalar(size).applyQuaternion(out.torso.turn).add(out.torso.at), swing = SHAFT.clone().applyQuaternion(racket), most = far * this.worn.reach.arm;
    const way = new Vector3().subVectors(face, hand).divideScalar(long).addScaledVector(swing, own).normalize();
    // A shuttle close to the shoulder is met with the racket head up and the hand in front of the ribs, not with a folded arm.
    way.addScaledVector(steep, (1 - ramp(face.distanceTo(shoulder), .22 * size, .5 * size)) * body.pin.steep).normalize();
    const least = body.pin.clear * size;
    for (let i = 0; i < 4; i++) { // Nor does the hand come nearer to the shoulder than an arm folds: it gives way down and forward.
      to.at.copy(face).addScaledVector(way, -long); const from = v3.subVectors(to.at, shoulder), d = from.length(); if (d >= least) break;
      to.at.addScaledVector(from.addScaledVector(ribs, least).normalize(), (least - d) * 1.3); way.subVectors(face, to.at).normalize();
    }
    for (let i = 0; i < 3; i++) { to.at.copy(face).addScaledVector(way, -long); const d = to.at.distanceTo(shoulder); if (d <= most) break; to.at.lerp(shoulder, 1 - most / d); way.subVectors(face, to.at).normalize(); }
    to.at.copy(face).addScaledVector(way, -long); to.turn.copy(racket).premultiply(q0.setFromUnitVectors(swing, way));
    return to;
  }
  /** Bring the racket to `to` by `share`. The grip goes round the shoulder and not through it, or the arm would turn over. */
  private swingOver(out: Controls, to: Part, share: number, size: number): void {
    const shoulder = v2.set(.1, .25, 0).multiplyScalar(size).applyQuaternion(out.torso.turn).add(out.torso.at), a = v0.copy(out.racket.at).sub(shoulder), b = v1.copy(to.at).sub(shoulder), long = a.length() + (b.length() - a.length()) * share;
    a.normalize(); b.normalize(); out.racket.turn.slerp(to.turn, share);
    // Nearly opposite: the way over the outside of the shoulder.
    if (a.dot(b) < -.6) { const over = new Vector3(.5, .6, 0).applyQuaternion(out.torso.turn).normalize(); if (share < .5) b.copy(over).sub(a).multiplyScalar(share * 2).add(a); else b.sub(over).multiplyScalar(share * 2 - 1).add(over); out.racket.at.copy(b.normalize()).multiplyScalar(long).add(shoulder); return; }
    out.racket.at.copy(a.applyQuaternion(q1.identity().slerp(q0.setFromUnitVectors(a, b), share))).multiplyScalar(long).add(shoulder);
  }
  /** Time in the clip at `t` from the contact: from where the arm waited it speeds up, and it meets the contact at its own pace. */
  private through(t: number): number {
    const { from, at } = this.wind; if (t >= 0 || at >= -.02) return t + (from - at) * (at >= -.02 ? 1 - ramp(t, at, at + .08) : 0);
    const u = (t - at) / -at, h = -at; return (2 * u ** 3 - 3 * u * u + 1) * from + (u ** 3 - 2 * u * u + u) * h + (u ** 3 - u * u) * h;
  }
  /** 1 when the shuttle is at the strings of the game's racket. */
  private near(shuttle: Vector3 | null | undefined): number { return shuttle ? 1 - ramp(this.fig.rig.racketFaceWorld(v2).distanceTo(shuttle), .4, 1.2) : 0; }
  /** How far the ankle has to tip over the toes for the leg to reach it. */
  private heel(p: Part, side: 'R' | 'L', least: number): number {
    const size = this.worn.stature, hip = this.hip(side, v1), most = this.worn.reach.leg * .985; let tip = least, far = tipped(p, tip, size).distanceTo(hip);
    // A foot in front of the body gets no nearer by that; there the knees and hips give.
    for (let i = 0; i < 24 && tip < mostTip && far > most; i++) { const next = tipped(p, tip + .045, size).distanceTo(hip); if (next > far - .0004) break; far = next; tip += .045; }
    return Math.min(tip, mostTip);
  }
  private hip(side: 'R' | 'L', out: Vector3): Vector3 { const { hips } = this.out; return out.set(side === 'R' ? .052 : -.052, .05, 0).multiplyScalar(this.worn.stature).applyQuaternion(hips.turn).add(hips.at); }
  /** Lower the hips as far as both legs need. */
  private settle(out: Controls, size: number, dt: number): void {
    let need = 0; for (const side of ['R', 'L'] as const) { const hip = this.hip(side, v1), a = out.feet[side].at, flat = Math.hypot(a.x - hip.x, a.z - hip.z), leg = this.worn.reach.leg * .995, reach = Math.sqrt(Math.max(0, leg * leg - flat * flat)); need = Math.max(need, hip.y - a.y - reach); }
    // They go down with the feet and come up again with weight, not all at once when a foot leaves the floor.
    need = clamp(need, 0, .12 * size); this.sunk = this.fresh ? need : Math.max(need, this.sunk * (1 - closing(body.rise, dt))); for (const j of [out.hips, out.torso]) j.at.y -= this.sunk;
  }
  /** No toe goes through the floor: near it the shoe bends as much as it has to. */
  private bend(out: Controls, size: number, dt: number): void {
    for (const side of ['R', 'L'] as const) { const { at, turn } = out.feet[side], under = (v0.set(0, -ankleHeight, -.062).multiplyScalar(size).applyQuaternion(turn).y + at.y) / (.045 * size), down = Math.asin(clamp(-v0.set(0, 0, -1).applyQuaternion(turn).y, -1, 1)); out.toes[side] = Math.max(out.toes[side], down - Math.asin(clamp(under, 0, 1))); }
    // And they stretch again with a spring of their own, not at once.
    for (const side of ['R', 'L'] as const) out.toes[side] = this.toes[side] = Math.max(out.toes[side], this.fresh ? 0 : this.toes[side] * (1 - closing(body.toes, dt)));
  }
  /** Turn the chest towards a grip that the arm does not reach. */
  private stretch(out: Controls, size: number): void {
    for (const [grip, x] of [[out.racket.at, .1], [out.free.at, -.1]] as const) for (let i = 0; i < 3; i++) {
      const from = v1.set(x, .25, 0).multiplyScalar(size).applyQuaternion(out.torso.turn), shoulder = v2.copy(from).add(out.torso.at), far = shoulder.distanceTo(grip), over = far - this.worn.reach.arm * .97; if (over <= 0) break;
      if (x < 0) { grip.lerp(shoulder, over / far); break; }
      const to = v0.copy(grip).sub(shoulder).setLength(over).add(from); q1.setFromUnitVectors(from.normalize(), to.normalize()); const a = 2 * Math.acos(Math.min(1, Math.abs(q1.w))); if (a > .3) q1.slerp(new Quaternion(), 1 - .3 / a); out.torso.turn.premultiply(q1);
    }
  }
}
/** Racket head up, a little back towards the body. */
const ribs = new Vector3(.25, -.75, -.6).normalize(), v3 = new Vector3(), steep = new Vector3(.12, .96, .22).normalize();
const meeting: Part = { at: new Vector3(), turn: new Quaternion() }, aimed: Part = { at: new Vector3(), turn: new Quaternion() }, authored: Part = { at: new Vector3(), turn: new Quaternion() };
const probe: Part = { at: new Vector3(), turn: new Quaternion() };
function tipped(p: Part, tip: number, size: number): Vector3 { probe.at.copy(p.at); probe.turn.copy(p.turn); tipFoot(probe, tip, size); return probe.at; }

const motions = new WeakMap<Object3D, Motion>();
/** Draw `fig` for one picture, `dt` seconds of the match after the last. Its root must already stand where it is shown. */
export function presentFigure(fig: SimulationFigure, pl: PlayerController, dt: number, aids: Aids = {}): void {
  let m = motions.get(fig.root);
  if (!m) { const worn = bodyOf(fig.root); if (!worn) return; motions.set(fig.root, m = new Motion(fig, worn)); }
  m.update(pl, dt, aids);
}

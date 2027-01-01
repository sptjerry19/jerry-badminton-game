import { Quaternion } from 'three';
import { LandingFootPlant } from './LandingFootPlant';
import { TravelLandingFootPlant } from './TravelLandingFootPlant';
import type { ChibiRig } from './ChibiRig';
import { blendPose, copyPose, createPose, type Pose } from './Pose';
import { locoMode, locomotionPose, resetPose, type LocoCtx, type LocoMode } from './poses/Locomotion';

const upperJoints = ['torso', 'armL', 'armR', 'elbowL', 'elbowR', 'wrist', 'head'] as const;
const blendSeconds = 0.08;
const legs = ['legL', 'legR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'] as const;
const legBlendSeconds = 0.1;
const landingBlendSeconds = 0.065;
type UpperPose = (out: Pose) => Pose;

/** Fixed-step pose composition with a short upper-body source crossfade. */
export class AnimationController {
  private readonly base = createPose();
  private readonly target = createPose();
  private readonly previous = createPose();
  private readonly displayed = createPose();
  private readonly upperOut = createPose();
  private readonly landingFootPlant = new LandingFootPlant();
  private readonly travelLandingFootPlant = new TravelLandingFootPlant();
  private mode: LocoMode | null = null;
  private airStroke = 0;
  private legBlendT = legBlendSeconds;
  private legBlendDuration = legBlendSeconds;
  private readonly previousLeg = createPose().rot;
  private previousHeight = 0;
  private readonly legFrom = new Quaternion();
  private readonly legTo = new Quaternion();
  private upperActive = false;
  private mixT = blendSeconds;
  private headX = 0; private headZ = 0;
  private springX = 0; private springZ = 0;
  private lastX = 0; private lastZ = 0;

  /** What the last tick animated, for the picture; nothing in the simulation reads it back. */
  context: Readonly<LocoCtx> | null = null;

  /** The rig receives one pose per simulation update. */
  constructor(private readonly rig: Pick<ChibiRig, 'apply'>) {}

  /** Release feet planted at the old spot after the player is placed elsewhere. */
  resetFeet(): void { this.travelLandingFootPlant.reset(); }

  /** Apply procedural locomotion, optionally layering an independent upper pose. */
  update(dt: number, loco: LocoCtx, upper: UpperPose | null): void {
    this.context = loco;
    const mode = locoMode(loco);
    const changingMode = this.mode !== null && mode !== this.mode;
    if (changingMode && !(this.mode === 'down' && mode === 'getUp')) {
      for (const joint of legs) this.previousLeg[joint].copy(this.displayed.rot[joint]);
      this.previousHeight = this.displayed.rootOffset.y;
      this.legBlendT = 0;
      this.legBlendDuration = mode === 'land' ? landingBlendSeconds : legBlendSeconds;
    }
    this.mode = mode;
    // A short overhead can finish well before touchdown. Keep the switched
    // legs until the landing solvers pick them up instead of kicking back.
    this.airStroke = mode === 'air' ? Math.max(this.airStroke, loco.overheadPhase ?? 0) : 0;
    locomotionPose(this.airStroke ? { ...loco, overheadPhase: this.airStroke } : loco, this.base);
    // The dive owns both arms, including the defensive racket orientation.
    if (mode === 'dive' || mode === 'down' || mode === 'getUp') upper = null;
    const ax = dt > 0 ? (loco.localVel.x - this.lastX) / dt : 0;
    const az = dt > 0 ? (loco.localVel.z - this.lastZ) / dt : 0;
    this.lastX = loco.localVel.x;
    this.lastZ = loco.localVel.z;
    const limit = (x: number) => Math.max(-0.14, Math.min(0.14, x));
    const step = Math.min(1 / 60, Math.max(0, dt));
    this.springX += (95 * (limit(az * 0.005) - this.headX) - 15 * this.springX) * step;
    this.springZ += (95 * (limit(ax * 0.005) - this.headZ) - 15 * this.springZ) * step;
    this.headX += this.springX * step;
    this.headZ += this.springZ * step;
    this.base.rot.head.x += this.headX;
    this.base.rot.head.z += this.headZ;
    copyPose(this.base, this.target);
    if (upper) {
      const source = upper(resetPose(this.upperOut));
      for (const joint of upperJoints) this.target.rot[joint].copy(source.rot[joint]);
      // A planted stroke may shift the feet. Running, lunging and jumping
      // always keep their own footwork and the root stays physics-driven.
      if (mode === 'idle') {
        for (const joint of legs) this.target.rot[joint].copy(source.rot[joint]);
        this.target.rootOffset.copy(source.rootOffset);
      }
    }
    // Different stride lengths can put the arms on opposite beats when
    // changing direction. Crossfade those beats without delaying a stroke.
    const changingStride = changingMode && loco.grounded && loco.lunge === 'none' && !upper;
    if (changingStride || (upper !== null) !== this.upperActive) {
      copyPose(this.displayed, this.previous);
      this.mixT = 0;
      this.upperActive = upper !== null;
    }
    this.mixT = Math.min(blendSeconds, this.mixT + Math.max(0, dt));
    blendPose(this.previous, this.target, this.mixT / blendSeconds, this.displayed);
    this.displayed.squash = this.base.squash;
    if (mode !== 'idle') this.displayed.rootOffset.copy(this.base.rootOffset);
    for (const joint of ['root', 'hips'] as const) {
      this.displayed.rot[joint].copy(this.base.rot[joint]);
    }
    // Ease the hip height along with the knees on grounded mode changes.
    this.legBlendT = Math.min(this.legBlendDuration, this.legBlendT + Math.max(0, dt));
    const legT = this.legBlendT / this.legBlendDuration;
    const ease = legT * legT * (3 - 2 * legT);
    if (legT < 1 && loco.grounded && loco.lunge === 'none') {
      this.displayed.rootOffset.y = this.previousHeight * (1 - ease) + this.displayed.rootOffset.y * ease;
    }
    for (const joint of legs) {
      if (mode === 'idle' && legT >= 1) continue;
      const out = this.displayed.rot[joint];
      const to = mode === 'idle' ? out : this.base.rot[joint];
      if (legT >= 1) out.copy(to);
      else if (legT <= 0) out.copy(this.previousLeg[joint]);
      else out.setFromQuaternion(this.legFrom.setFromEuler(this.previousLeg[joint])
        .slerp(this.legTo.setFromEuler(to), ease), to.order);
    }
    this.landingFootPlant.apply(this.displayed, loco, mode, upper !== null);
    this.travelLandingFootPlant.apply(this.displayed, loco, mode, dt, upper !== null);
    this.rig.apply(this.displayed);
  }
}

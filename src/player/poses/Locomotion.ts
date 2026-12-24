import type { Vector3 } from 'three';
import type { Box } from '../../court/CourtGeometry';
import { config } from '../../game/GameConfig';
import { DIVE_PITCH, diveExtension, diveHipHeight, type LungeDive } from '../LungeDive';
import { blendPose, copyPose, createPose, RIG_JOINTS, type Pose } from '../Pose';
import { athlete } from '../Athlete';
import { neutralMotion, type MotionStyle } from '../MotionStyle';
import { bendArms, plantLeg, stance } from './Limbs';

/** A fixed-step snapshot. Local velocity is positive X toward the racket
 * side, forward is -Z. Court position, bounds and yaw remain in world space. */
export interface LocoCtx {
  motion?: MotionStyle;
  localVel: Vector3; speed: number; grounded: boolean; vy: number;
  landingT: number; time: number; lunge: LungeDive['state'];
  distance?: number; actionT?: number; diveDuration?: number; diveSetback?: number;
  /** Seconds after the opponent hits, and progress through jump preparation. */
  receiveT?: number; jumpLoad?: number; overheadPhase?: number;
  /** Optional simulation inputs for a stationary jump's visual foot placement. */
  heightAboveCourt?: number; hasPlanarInput?: boolean;
  /** Read-only fixed-step transform and limits for visual travel touchdown. */
  courtPosition?: Readonly<Vector3>; courtYaw?: number; courtBounds?: Readonly<Box>;
}
export type LocoMode = 'idle' | 'stepLeft' | 'stepRight' | 'forward' | 'back' |
  'sprint' | 'air' | 'land' | 'lunge' | 'dive' | 'down' | 'getUp';

const style = { idleSpeed: 0.3, stride: 1.32, sideStride: 1.26, runStride: 1.8,
  walkSwing: 0.55, runSwing: 0.92, landingSquash: 0.85, takeoffStretch: 1.08 };
const clamp = (x: number) => Math.max(0, Math.min(1, x));
function ease(x: number) {
  const t = clamp(x);
  return t*t*(3-2*t);
}

// One unweighting beat, a wide catch, then a push back out of the stance.
function readyStep(c: LocoCtx, out: Pose) {
  const motion = c.motion ?? neutralMotion;
  const t = (c.receiveT ?? Infinity) * (.3/motion.splitTime);
  const open = ease(t/.075), release = ease((t-.15)/.15);
  const spread = open - release;
  const hop = Math.sin(Math.PI * open);
  const load = Math.max(ease((t-.045)/.085) - release, ease(c.jumpLoad ?? 0));
  const lift = .023*hop + .012*Math.sin(Math.PI*release);
  const width = .072 + motion.splitWidth*spread;
  out.rootOffset.y = -.032 - .004*Math.sin(c.time*4) + .016*hop - .055*load;
  plantLeg(out, 'R', .025*spread, width, lift);
  plantLeg(out, 'L', -.025*spread, -width, lift);
  const r = out.rot;
  r.torso.x = -.14 - .16*load;
  r.head.x = .1 + .11*load;
  r.armL.set(.52 + .21*load, 0, -.14 - .26*spread);
  r.armR.set(motion.guard + .19*load, 0, .14 + .18*spread);
  r.wrist.set(-1.41, 0, -.13);
  return bendArms(out, .8, 1.05);
}

/** Resolve action, airborne and ground locomotion in that order. */
export function locoMode(c: LocoCtx): LocoMode {
  if (c.lunge !== 'none') return c.lunge === 'lungeRecover' ? 'lunge' : c.lunge;
  if (!c.grounded) return 'air';
  if (c.landingT < config.jump.landingTime) return 'land';
  if (c.speed < style.idleSpeed) return 'idle';
  const { x, z } = c.localVel;
  if (Math.abs(x) > Math.abs(z)) return x < 0 ? 'stepLeft' : 'stepRight';
  return z >= 0 ? 'back' : c.speed > config.movement.walkSpeed + 0.15 ? 'sprint' : 'forward';
}

/** Reset an existing pose so the pure pose writers never inherit another pose. */
export function resetPose(out: Pose): Pose {
  for (const j of RIG_JOINTS) out.rot[j].set(0, 0, 0, 'XYZ');
  out.rootOffset.set(0, 0, 0);
  out.squash = 1;
  return out;
}

/** Authored leg targets shared by ground gait and its visual touchdown. */
export function gaitFootwork(side: boolean, run: boolean, dx: number, motion = neutralMotion) {
  // Keep the support distance constant so a longer stride cannot pull
  // the planted ankle beyond the length of the two leg segments.
  return { stride: (side ? style.sideStride : run ? style.runStride : style.stride)*motion.stride,
    support: (side ? .30 : run ? .32 : .42)/motion.stride, width: side ? .106 : .036 + .053 * Math.abs(dx),
    height: side ? .057 : run ? .155 : .104, toe: side ? .16 : run ? .69 : .42 };
}

/** Advance the feet by distance travelled. During support, the foot moves
 * backwards in body space at court speed. Only the returning foot lifts. */
function footwork(c: LocoCtx, out: Pose, mode: LocoMode) {
  const side = mode === 'stepLeft' || mode === 'stepRight';
  const run = mode === 'sprint';
  const dx = c.localVel.x / c.speed, forward = -c.localVel.z / c.speed;
  const motion = c.motion ?? neutralMotion;
  const { stride, support, width, height, toe } = gaitFootwork(side, run, dx, motion);
  const cycle = ((c.distance ?? c.time * c.speed) / stride) % 1;
  const span = stride * support / (2 * config.character.scale);
  const step = Math.cos(2 * Math.PI * (cycle - support / 2 + .25));
  // A diagonal stride reaches farther past the opposite hip. Lower the
  // pelvis enough to keep the trailing sole on the floor until toe-off.
  const drop = side ? .107 : (run ? .091 : .077) + .04 * Math.abs(dx);
  const load = ease(c.jumpLoad ?? 0);
  out.rootOffset.y = -drop - .013 * Math.cos(4 * Math.PI * cycle) - .04*load;
  for (const foot of ['L', 'R'] as const) {
    const phase = (cycle + (foot === 'R' ? .5 : 0)) % 1;
    const u = Math.max(0, (phase - support) / (1 - support));
    const swing = Math.sin(Math.PI * u) ** 2;
    const along = span * (u > 0 ? -Math.cos(Math.PI * u) : 1 - 2 * phase / support);
    const lift = height * swing;
    plantLeg(out, foot, forward * along, (foot === 'L' ? -width : width) + dx * along,
      lift, -toe * swing);
  }
  const r = out.rot;
  const swing = side ? .16 * step : (run ? style.runSwing : style.walkSwing) * forward * step;
  const back = mode === 'back';
  // Turn the racket shoulder back on retreat. Keep the hands in front
  // during a lateral chase instead of pumping them like a forward sprint.
  r.torso.x = (run ? -.32 : back ? -.055 : side ? -.26 : -.17) - .13*load;
  r.torso.z = -.16 * dx;
  r.torso.y = -.13 * swing - (back ? motion.retreatTurn : 0);
  r.head.set(-.4 * r.torso.x + (back ? .23 : 0), -.8 * r.torso.y, -.55 * r.torso.z);
  r.armL.x = (back ? 1.15 : .66) - (back ? .34 : .8) * swing;
  r.armR.x = motion.guard + (back ? .41 : side ? .15 : -.05) + (back ? .26 : .72) * swing;
  if (side) {
    r.armL.z -= .32 + .14*dx;
    r.armR.z += .18 - .11*dx;
  }
  r.wrist.x = -1.43;
  return bendArms(out, 1.12 - .32 * swing, 1.19 + .28 * swing);
}

const extended = createPose();
/** Set the toes down after the reach. Gather the free knee first, then push
 * the trailing leg underneath the body. The IK targets stay in court space. */
function recoverDive(out: Pose, hip: number, pitch: number, brace: number, rise: number) {
  const tuck = ease((brace-.18)/.82);
  const trail = ease((rise-.05)/.78);
  const wide = 1-ease((rise-.45)/.55);
  const leftToe = 1-tuck;
  const rightToe = 1-trail;
  plantLeg(out, 'L', -.36*leftToe + .04*tuck*wide, -.072-.06*tuck*wide,
    (.062+.052*tuck)*leftToe, -1.12*leftToe, hip, .12 + .65*wide);
  plantLeg(out, 'R', -.377*rightToe, .072+.045*wide*trail,
    (.062+.052*trail)*rightToe, -1.12*rightToe, hip, .12 + .38*wide);
  // Undo the prone root pitch above the leg chain.
  out.rot.legL.x += pitch;
  out.rot.legR.x += pitch;
}

/** Sample the articulated body in the player's local frame. */
export function locomotionPose(c: LocoCtx, out: Pose): Pose {
  resetPose(out);
  const r = out.rot;
  const mode = locoMode(c);
  const motion = c.motion ?? neutralMotion;
  const t = c.actionT ?? 0;
  r.armL.set(0.31, 0, -0.19); r.armR.set(0.43, 0, 0.2);
  switch (mode) {
    case 'idle': return readyStep(c, out);
    case 'air': {
      const lift = clamp(c.vy / Math.sqrt(2 * config.jump.gravity * config.jump.height));
      out.squash = 1 + (style.takeoffStretch - 1) * lift;
      // Drive the racket-side knee through contact, then gather for landing.
      const phase = c.overheadPhase ?? 0;
      const scissor = ease((phase-.1)/motion.kneeSwitch);
      r.legL.x = .58 - .83*scissor; r.legR.x = -.27 + 1.02*scissor;
      r.kneeL.x = -.68 - .22*lift - .42*scissor;
      r.kneeR.x = -1.14 - .26*lift + .54*scissor;
      r.ankleL.x = -.24; r.ankleR.x = -.34;
      r.armL.set(0.9, 0, -0.52); r.armR.set(1.05, 0, 0.55);
      r.wrist.x = -1.38;
      r.torso.set(-.13, -.34*lift, 0);
      r.head.set(.08, -.7*r.torso.y, 0);
      return bendArms(out, .78, 1.17);
    }
    case 'land': {
      const impact = 1 - clamp(c.landingT / config.jump.landingTime);
      out.squash = 1 - (1 - style.landingSquash) * impact;
      stance(out, .028 * impact, .072 + .019 * impact, .032 + .044 * impact);
      r.torso.x = -.14 - .24 * impact;
      r.armL.x = .52 + .22 * impact; r.armR.x = .93 + .15 * impact;
      r.wrist.x = -1.41;
      return bendArms(out, .8 + .24 * impact, 1.05 + .16 * impact);
    }
    case 'lunge': {
      // Heel first, then load the bent knee. On recovery the hips move back
      // before the lead shoe leaves its contact point.
      const back = c.lunge === 'lungeRecover';
      const phase = back ? t/config.lunge.recovery : (c.actionT ?? config.lunge.duration)/config.lunge.duration;
      const step = back ? 1-ease((phase-.22)/.78) : ease(phase/motion.lungePlant);
      const weight = back ? 1-ease(phase) : ease((phase-.08)/.92);
      const lift = Math.sin(Math.PI*step);
      r.torso.set(-.14-.43*weight, .21*step, -.13*step);
      r.head.set(.1+.32*weight, -.19*step, .1*step);
      r.armR.x = motion.guard + (1.45-motion.guard)*step;
      r.armL.set(.52-1.1*step, 0, -.14-.51*step);
      r.wrist.x = -1.41 + .5*step;
      out.rootOffset.y = -.032 - .135*weight; out.rootOffset.z = -.13*weight;
      plantLeg(out, 'R', .31*step + out.rootOffset.z, .072, .05*lift, .24*lift);
      plantLeg(out, 'L', -.27*weight, -.072);
      return bendArms(out, .8 - .52 * weight, 1.05 - .9 * weight);
    }
    case 'dive':
    case 'down':
    case 'getUp': {
      const reach = diveExtension(mode, t, c.diveDuration ?? config.dive.duration);
      const pitch = DIVE_PITCH * reach;
      const kick = Math.sin(Math.PI * reach);
      const push = mode === 'getUp' ? kick : 0;
      const brace = mode === 'down' ? clamp(t / (config.dive.getUpTime*config.dive.downShare))
        : mode === 'getUp' ? 1 : 0;
      const support = ease(brace)*ease(reach/.75);
      // Rotate around the hips rather than the feet. The controller supplies
      // the ballistic lift, leaving just the change of posture here.
      r.root.x = -pitch;
      const hipHeight = diveHipHeight(reach, mode === 'getUp');
      out.rootOffset.set(0, hipHeight - athlete.hipY * Math.cos(pitch), athlete.hipY * Math.sin(pitch) + (c.diveSetback ?? 0) * reach);
      const ready = mode === 'getUp' ? ease((.72-reach)/.72) : 0;
      r.head.x = .39*reach + .1*ready;
      r.torso.x = -.17*push - .14*ready;
      r.legL.set(-.34*reach - .36*kick, 0, -.22*reach);
      r.legR.set(-0.19 * reach - 0.12 * kick, 0, 0.11 * reach);
      r.kneeL.x = -.22*reach - .47*kick;
      r.kneeR.x = -.12 * reach - .38 * kick;
      // The free palm braces against the floor. Sweep the racket outside
      // the head and counter-rotate the grip so the strings finish flat.
      const palm = .01*reach + .31 + .25*support - .04*Math.sin(Math.PI*support) + .21*ready;
      r.armL.set(palm, 0, -.19 - .25*reach + .05*ready);
      r.armR.set(.43 - .66*reach + .5*ready, 0, .2 + 1.77*reach - .06*ready);
      r.wrist.x = -1.41*ready;
      r.wrist.z = (Math.PI / 10 - 1.97)*reach - .35*kick - .13*ready;
      bendArms(out, .48 + .68*support - .22*push + .32*ready, .84*(1-reach) + .21*ready);
      if (brace > 0) {
        const settle = ease(brace/.48);
        if (settle < 1) copyPose(out, extended);
        recoverDive(out, hipHeight, pitch, brace, 1-reach);
        if (settle < 1) blendPose(extended, out, settle, out);
      }
      return out;
    }
    default: return footwork(c, out, mode);
  }
}

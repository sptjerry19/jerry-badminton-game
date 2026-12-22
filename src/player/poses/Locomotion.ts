import type { Vector3 } from 'three';
import type { Box } from '../../court/CourtGeometry';
import { config } from '../../game/GameConfig';
import { DIVE_PITCH, diveExtension, diveHipHeight, type LungeDive } from '../LungeDive';
import { RIG_JOINTS, type Pose } from '../Pose';
import { athlete } from '../Athlete';
import { bendArms, plantLeg, stance } from './Limbs';

/** A fixed-step snapshot in body coordinates (forward is -Z). */
export interface LocoCtx {
  localVel: Vector3; speed: number; grounded: boolean; vy: number;
  landingT: number; time: number; lunge: LungeDive['state'];
  distance?: number; actionT?: number; diveDuration?: number; diveSetback?: number;
  /** Optional simulation inputs for a stationary jump's visual foot placement. */
  heightAboveCourt?: number; hasPlanarInput?: boolean;
  /** Read-only fixed-step transform and limits for visual travel touchdown. */
  courtPosition?: Readonly<Vector3>; courtYaw?: number; courtBounds?: Readonly<Box>;
}
export type LocoMode = 'idle' | 'stepLeft' | 'stepRight' | 'forward' | 'back' |
  'sprint' | 'air' | 'land' | 'lunge' | 'dive' | 'down' | 'getUp';

const style = { idleSpeed: 0.3, stride: 1.32, sideStride: 0.94, runStride: 1.8,
  walkSwing: 0.55, runSwing: 0.92, landingSquash: 0.85, takeoffStretch: 1.08 };
const clamp = (x: number) => Math.max(0, Math.min(1, x));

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
export function gaitFootwork(side: boolean, run: boolean, dx: number) {
  return { stride: side ? style.sideStride : run ? style.runStride : style.stride,
    support: side ? .35 : run ? .32 : .42, width: side ? .116 : .036 + .053 * Math.abs(dx),
    height: side ? .057 : run ? .155 : .104, toe: side ? .16 : run ? .69 : .42 };
}

/** Advance the feet by distance travelled. During support, the foot moves
 * backwards in body space at court speed. Only the returning foot lifts. */
function footwork(c: LocoCtx, out: Pose, mode: LocoMode) {
  const side = mode === 'stepLeft' || mode === 'stepRight';
  const run = mode === 'sprint';
  const dx = c.localVel.x / c.speed, forward = -c.localVel.z / c.speed;
  const { stride, support, width, height, toe } = gaitFootwork(side, run, dx);
  const cycle = ((c.distance ?? c.time * c.speed) / stride) % 1;
  const span = stride * support / (2 * config.character.scale);
  const step = Math.cos(2 * Math.PI * (cycle - support / 2 + .25));
  // A diagonal stride reaches farther past the opposite hip. Lower the
  // pelvis enough to keep the trailing sole on the floor until toe-off.
  const drop = side ? .092 : (run ? .091 : .077) + .04 * Math.abs(dx);
  out.rootOffset.y = -drop - .013 * Math.cos(4 * Math.PI * cycle);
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
  r.torso.x = run ? -.32 : mode === 'back' ? .1 : -.17;
  r.torso.z = -.16 * dx;
  r.torso.y = -.13 * swing;
  r.head.set(-.4 * r.torso.x, -.65 * r.torso.y, -.45 * r.torso.z);
  r.armL.x = .66 - .8 * swing;
  r.armR.x = .88 + .72 * swing;
  r.wrist.x = -1.43;
  return bendArms(out, 1.12 - .32 * swing, 1.19 + .28 * swing);
}

/** Sample the articulated body in the player's local frame. */
export function locomotionPose(c: LocoCtx, out: Pose): Pose {
  resetPose(out);
  const r = out.rot;
  const mode = locoMode(c);
  const t = c.actionT ?? 0;
  r.armL.set(0.31, 0, -0.19); r.armR.set(0.43, 0, 0.2);
  switch (mode) {
    case 'idle':
      stance(out, 0, .072, .032 + .004 * Math.sin(c.time * 4));
      r.torso.x = -.14; r.head.x = .1;
      r.armL.set(.52, 0, -.14);
      r.armR.set(.93, 0, .14);
      r.wrist.set(-1.41, 0, -.13);
      return bendArms(out, .8, 1.05);
    case 'air': {
      const lift = clamp(c.vy / Math.sqrt(2 * config.jump.gravity * config.jump.height));
      out.squash = 1 + (style.takeoffStretch - 1) * lift;
      r.legL.x = 0.58; r.legR.x = -0.27;
      r.kneeL.x = -.68 - .22 * lift; r.kneeR.x = -1.14 - .26 * lift;
      r.ankleL.x = -.24; r.ankleR.x = -.34;
      r.armL.set(0.9, 0, -0.52); r.armR.set(1.05, 0, 0.55);
      r.wrist.x = -1.38;
      r.torso.x = -0.13; r.head.x = 0.08;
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
      const f = c.lunge === 'lungeRecover' ? 1 - clamp(t / config.lunge.recovery)
        : clamp((c.actionT ?? config.lunge.duration) / (.7 * config.lunge.duration));
      const weight = f * f * (3 - 2 * f);
      r.torso.x = -.14 - .41 * weight; r.armR.x = .93 + .52 * weight;
      r.armL.x = .52 - .96 * weight; r.wrist.x = -1.41 + .5 * weight;
      out.rootOffset.y = -.032 - .11 * weight; out.rootOffset.z = -.13 * weight;
      plantLeg(out, 'R', .18 * weight, .072, .032 * Math.sin(Math.PI * weight));
      plantLeg(out, 'L', -.276 * weight, -.072);
      return bendArms(out, .8 - .52 * weight, 1.05 - .9 * weight);
    }
    case 'dive':
    case 'down':
    case 'getUp': {
      const reach = diveExtension(mode, t, c.diveDuration ?? config.dive.duration);
      const pitch = DIVE_PITCH * reach;
      const kick = Math.sin(Math.PI * reach);
      const push = mode === 'getUp' ? kick : 0;
      // Rotate around the hips rather than the feet. The controller supplies
      // the ballistic lift, leaving just the change of posture here.
      r.root.x = -pitch;
      const hipHeight = diveHipHeight(reach, mode === 'getUp');
      out.rootOffset.set(0, hipHeight - athlete.hipY * Math.cos(pitch), athlete.hipY * Math.sin(pitch) + (c.diveSetback ?? 0) * reach);
      r.head.x = 0.39 * reach;
      r.torso.x = 0.21 * push;
      r.legL.set(-0.34 * reach - 0.36 * kick + 0.62 * push, 0, -0.22 * reach);
      r.legR.set(-0.19 * reach - 0.12 * kick, 0, 0.11 * reach);
      r.kneeL.x = -.22 * reach - .47 * kick - .76 * push;
      r.kneeR.x = -.12 * reach - .38 * kick;
      // The free palm braces against the floor. Sweep the racket outside
      // the head and counter-rotate the grip so the strings finish flat.
      r.armL.set(0.21 * reach + 0.31, 0, -0.19 - 0.25 * reach);
      r.armR.set(0.43 - 0.66 * reach, 0, 0.2 + 1.77 * reach);
      r.wrist.z = (Math.PI / 10 - 1.97) * reach - 0.35 * kick;
      return bendArms(out, .48 + .64 * push, .84 * (1 - reach));
    }
    default: return footwork(c, out, mode);
  }
}

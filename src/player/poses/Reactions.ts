import { Euler, Quaternion } from 'three';
import type { Pose } from '../Pose';
import { plantLeg } from './Limbs';
import { resetPose } from './Locomotion';

/** Sample a clean victory or disappointment pose; scoring can compose it later. */
export function reactionPose(kind: 'celebrate' | 'sad', t: number, out: Pose): Pose {
  resetPose(out);
  const r = out.rot;
  if (kind === 'celebrate') {
    const bounce = Math.sin(t * 13);
    r.armL.set(2.25 + bounce * 0.18, 0, -0.38);
    r.armR.set(2.35 - bounce * 0.18, 0, 0.4);
    r.head.x = 0.16;
    r.torso.y = Math.sin(t * 6) * 0.19;
    out.rootOffset.y = Math.max(0, bounce) * 0.13;
  } else {
    r.torso.x = -0.39;
    r.head.x = -0.23 - 0.035 * Math.sin(t * 4);
    r.armL.set(0.08, 0, -0.07); r.armR.set(0.08, 0, 0.07);
    out.squash = 0.95;
  }
  return out;
}

/** Turn of the racket in the ready stance, seen from the hips: up, ahead and a little in front of the face. */
const GUARD = new Euler(-.6, -.25, .18);
const held = new Quaternion(), joint = new Quaternion();

/** An athlete waiting for the shuttle, for the menus: wide feet, knees and hips low, both hands in front, racket up. `t` in seconds lets them breathe and shift their weight. */
export function readyStance(t: number, out: Pose): Pose {
  resetPose(out);
  const r = out.rot, bounce = Math.sin(t * 2.9), sway = Math.sin(t * 1.1), width = .145, side = .010 * sway;
  // The feet stay where they are while the hips move over them.
  out.rootOffset.set(side, -.066 + .006 * bounce, 0);
  plantLeg(out, 'R', .09, width - side, 0, 0, undefined, .3);
  plantLeg(out, 'L', .03, -width - side, 0, 0, undefined, .3);
  r.torso.set(-.39 - .012 * bounce, .06, -.02 * sway);
  r.head.set(.31, -.06, .02 * sway);
  r.armL.set(1 + .02 * bounce, -.7, -.3 - .02 * sway);
  r.elbowL.x = 1.3 + .03 * sway;
  r.armR.set(.9 + .02 * bounce, .35, .16);
  r.elbowR.x = 1.3 + .02 * sway;
  // The wrist takes up what the arm does, so the racket stays quiet.
  held.identity();
  for (const j of ['torso', 'armR', 'elbowR'] as const) held.multiply(joint.setFromEuler(r[j]));
  r.wrist.setFromQuaternion(held.invert().multiply(joint.setFromEuler(GUARD)));
  return out;
}

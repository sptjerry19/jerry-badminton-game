import type { Pose } from '../Pose';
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

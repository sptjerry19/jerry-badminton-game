import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { athlete as a } from '../src/player/Athlete';
import { createPose, type Pose, type RigJoint } from '../src/player/Pose';
import { readyStance } from '../src/player/poses/Reactions';

const turn = (p: Pose, ...joints: RigJoint[]) => joints.reduce((q, j) => q.multiply(new Quaternion().setFromEuler(p.rot[j])), new Quaternion());
/** Where a joint ends up, in model metres, following the links from the waist or the hip. */
const ankle = (p: Pose, side: 'L' | 'R') => {
  const s = side === 'L' ? -1 : 1;
  return new Vector3(s * a.hipX, a.hipY, 0).add(p.rootOffset)
    .add(new Vector3(s * (a.kneeX - a.hipX), a.kneeY - a.hipY, -a.kneeZ).applyQuaternion(turn(p, `leg${side}`)))
    .add(new Vector3(s * (a.ankleX - a.kneeX), a.ankleY - a.kneeY, a.kneeZ).applyQuaternion(turn(p, `leg${side}`, `knee${side}`)));
};
const wrist = (p: Pose, side: 'L' | 'R') => {
  const s = side === 'L' ? -1 : 1;
  return new Vector3(0, a.waistY, 0).add(p.rootOffset)
    .add(new Vector3(s * a.shoulderX, a.shoulderY - a.waistY, 0).applyQuaternion(turn(p, 'torso')))
    .add(new Vector3(s * (a.elbowX - a.shoulderX), a.elbowY - a.shoulderY, -a.elbowZ).applyQuaternion(turn(p, 'torso', `arm${side}`)))
    .add(new Vector3(s * (a.wristX - a.elbowX), a.wristY - a.elbowY, a.elbowZ - a.wristZ).applyQuaternion(turn(p, 'torso', `arm${side}`, `elbow${side}`)));
};
const poses = Array.from({ length: 120 }, (_, i) => readyStance(i / 10, createPose()));

describe('readyStance', () => {
  it('keeps both feet planted while the weight shifts', () => {
    for (const side of ['L', 'R'] as const) {
      const first = ankle(poses[0]!, side);
      for (const p of poses) expect(ankle(p, side).distanceTo(first)).toBeLessThan(1e-3);
      expect(first.y).toBeCloseTo(a.ankleY, 3);
    }
  });
  it('holds the racket still and both hands up in front of the body', () => {
    const racket = (p: Pose) => turn(p, 'torso', 'armR', 'elbowR', 'wrist'), first = racket(poses[0]!);
    for (const p of poses) {
      expect(racket(p).angleTo(first)).toBeLessThan(1e-3);
      for (const side of ['L', 'R'] as const) { expect(wrist(p, side).z).toBeLessThan(-.15); expect(wrist(p, side).y).toBeGreaterThan(a.waistY); }
    }
  });
});

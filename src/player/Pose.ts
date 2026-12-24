import * as THREE from 'three';

export const RIG_JOINTS = ['root', 'hips', 'torso', 'head', 'armL', 'armR', 'elbowL', 'elbowR',
  'wrist', 'legL', 'legR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'] as const;
export type RigJoint = typeof RIG_JOINTS[number];

/**
 * Pure pose data in the racket frame: forward −z, racket side +x, up +y (so a lunge `rootOffset.z < 0` goes forward).
 * Positive rotation about +x swings a hanging limb forward (−z); positive about y turns toward −x.
 *  `squash` = 1 is normal: y × squash, xz × 1/√squash (volume kept). */
export interface Pose {
  rot: Record<RigJoint, THREE.Euler>;
  rootOffset: THREE.Vector3;
  squash: number;
}

export function createPose(): Pose {
  const rot = {} as Record<RigJoint, THREE.Euler>;
  for (const j of RIG_JOINTS) rot[j] = new THREE.Euler(0, 0, 0, 'XYZ');
  return { rot, rootOffset: new THREE.Vector3(), squash: 1 };
}

export function copyPose(src: Pose, out: Pose): Pose {
  for (const j of RIG_JOINTS) out.rot[j].copy(src.rot[j]);
  out.rootOffset.copy(src.rootOffset);
  out.squash = src.squash;
  return out;
}

const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();

/** out = a → b at t (quaternion slerp per joint). `out` may be `a` or `b`. */
export function blendPose(a: Pose, b: Pose, t: number, out: Pose): Pose {
  for (const j of RIG_JOINTS) {
    // Exact endpoints: avoid Euler round-trip drift at t = 0 / 1.
    if (t <= 0) out.rot[j].copy(a.rot[j]);
    else if (t >= 1) out.rot[j].copy(b.rot[j]);
    else {
      const order = a.rot[j].order;
      qa.setFromEuler(a.rot[j]); qb.setFromEuler(b.rot[j]);
      out.rot[j].setFromQuaternion(qa.slerp(qb, t), order);
    }
  }
  out.rootOffset.lerpVectors(a.rootOffset, b.rootOffset, t);
  out.squash = a.squash + (b.squash - a.squash) * t;
  return out;
}

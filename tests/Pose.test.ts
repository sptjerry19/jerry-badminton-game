import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createPose, blendPose, copyPose, RIG_JOINTS } from '../src/player/Pose';

function quatOf(e: THREE.Euler): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(e);
}

describe('Pose', () => {
  it('createPose is neutral', () => {
    const p = createPose();
    expect(p.squash).toBe(1);
    expect(p.rootOffset.lengthSq()).toBe(0);
    for (const j of RIG_JOINTS) expect(p.rot[j].toArray().slice(0, 3)).toEqual([0, 0, 0]);
  });

  function sample() {
    const a = createPose();
    const b = createPose();
    a.rot.armR.set(0.2, 0.1, -0.3);
    b.rot.armR.set(1.4, -0.4, 0.5);
    b.rot.head.set(0, 0.8, 0);
    a.rootOffset.set(0, 0, 0);
    b.rootOffset.set(0.2, 0.4, -0.6);
    a.squash = 1;
    b.squash = 0.8;
    return { a, b };
  }

  it('t=0 gives a and t=1 gives b', () => {
    const { a, b } = sample();
    const out = createPose();
    blendPose(a, b, 0, out);
    for (const j of RIG_JOINTS) expect(quatOf(out.rot[j]).angleTo(quatOf(a.rot[j]))).toBeCloseTo(0, 6);
    expect(out.squash).toBeCloseTo(a.squash, 9);
    blendPose(a, b, 1, out);
    for (const j of RIG_JOINTS) expect(quatOf(out.rot[j]).angleTo(quatOf(b.rot[j]))).toBeCloseTo(0, 6);
    expect(out.rootOffset.distanceTo(b.rootOffset)).toBeCloseTo(0, 9);
    expect(out.squash).toBeCloseTo(b.squash, 9);
  });

  it('t=0.5 is halfway in angle (slerp)', () => {
    const { a, b } = sample();
    const out = createPose();
    blendPose(a, b, 0.5, out);
    for (const j of RIG_JOINTS) {
      const full = quatOf(a.rot[j]).angleTo(quatOf(b.rot[j]));
      expect(quatOf(out.rot[j]).angleTo(quatOf(a.rot[j]))).toBeCloseTo(full / 2, 6);
      expect(quatOf(out.rot[j]).angleTo(quatOf(b.rot[j]))).toBeCloseTo(full / 2, 6);
    }
    expect(out.rootOffset.y).toBeCloseTo(0.2, 9);
    expect(out.squash).toBeCloseTo(0.9, 9);
  });

  it('out may alias an input', () => {
    const { a, b } = sample();
    const ref = blendPose(a, b, 0.25, createPose());
    const r = blendPose(a, b, 0.25, a);
    expect(r).toBe(a);
    for (const j of RIG_JOINTS) expect(quatOf(a.rot[j]).angleTo(quatOf(ref.rot[j]))).toBeCloseTo(0, 6);
  });

  it('copyPose deep-copies', () => {
    const { b } = sample();
    const c = copyPose(b, createPose());
    c.rot.armR.x = 9;
    c.rootOffset.x = 9;
    expect(b.rot.armR.x).toBe(1.4);
    expect(b.rootOffset.x).toBe(0.2);
    expect(c.squash).toBe(0.8);
  });
});

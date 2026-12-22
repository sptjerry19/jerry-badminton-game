import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createPose } from '../src/player/Pose';
import { locomotionPose, locoMode, type LocoCtx } from '../src/player/poses/Locomotion';
import { reactionPose } from '../src/player/poses/Reactions';

const ctx = (v = new Vector3(), rest: Partial<LocoCtx> = {}): LocoCtx => ({
  localVel: v, speed: v.length(), grounded: true, vy: 0, landingT: Infinity,
  time: 0.25, lunge: 'none', ...rest,
});

describe('chibi locomotion', () => {
  it('selects body-relative motions and sprint', () => {
    expect(locoMode(ctx())).toBe('idle');
    expect(locoMode(ctx(new Vector3(-3, 0, 0.5)))).toBe('stepLeft');
    expect(locoMode(ctx(new Vector3(3, 0, 0.5)))).toBe('stepRight');
    expect(locoMode(ctx(new Vector3(0, 0, 3)))).toBe('back');
    expect(locoMode(ctx(new Vector3(0, 0, -4)))).toBe('forward');
    expect(locoMode(ctx(new Vector3(0, 0, -5.8)))).toBe('sprint');
  });
  it('gives actions priority over air and landing', () => {
    expect(locoMode(ctx(undefined, { grounded: false }))).toBe('air');
    expect(locoMode(ctx(undefined, { grounded: false, lunge: 'lunge' }))).toBe('lunge');
    expect(locoMode(ctx(undefined, { lunge: 'lungeRecover' }))).toBe('lunge');
    expect(locoMode(ctx(undefined, { lunge: 'getUp' }))).toBe('getUp');
    expect(locoMode(ctx(undefined, { landingT: 0 }))).toBe('land');
  });
  it('uses distance for steps and replaces all previously written joints', () => {
    const c = ctx(new Vector3(0, 0, -4), { distance: 0.21 });
    const out = reactionPose('celebrate', 0.3, createPose());
    expect(locomotionPose(c, out)).toEqual(locomotionPose(c, createPose()));
    expect(locomotionPose(c, out).rot.legL.x)
      .not.toBe(locomotionPose({ ...c, distance: 0.55 }, createPose()).rot.legL.x);
  });
  it('squashes at touch-down and stretches at lift-off', () => {
    expect(locomotionPose(ctx(undefined, { landingT: 0 }), createPose()).squash).toBe(0.85);
    expect(locomotionPose(ctx(undefined, { grounded: false, vy: 7 }), createPose()).squash).toBe(1.08);
  });
});

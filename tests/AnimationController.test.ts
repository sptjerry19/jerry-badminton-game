import { describe, expect, it, vi } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { AnimationController } from '../src/player/AnimationController';
import { copyPose, createPose, type Pose } from '../src/player/Pose';
import { locomotionPose, type LocoCtx } from '../src/player/poses/Locomotion';

describe('AnimationController', () => {
  it('crossfades upper-body sources without taking over the legs', () => {
    const shown = createPose();
    const apply = vi.fn((p: Pose) => copyPose(p, shown));
    const anim = new AnimationController({ apply });
    const c: LocoCtx = { localVel: new Vector3(0, 0, -4), speed: 4, grounded: true,
      vy: 0, landingT: Infinity, time: 0.2, lunge: 'none', distance: 0.35 };
    anim.update(0.01, c, null);
    const leg = shown.rot.legL.x;
    const upper = (out: Pose) => { out.rot.armR.x = 1.1; out.rot.legL.x = 2; return out; };
    anim.update(0.04, c, upper);
    expect(shown.rot.armR.x).not.toBeCloseTo(1.1);
    anim.update(0.04, c, upper);
    expect(shown.rot.armR.x).toBeCloseTo(1.1);
    expect(shown.rot.legL.x).toBeCloseTo(leg);
    anim.update(0.08, c, null);
    expect(shown.rot.armR.x).not.toBeCloseTo(1.1);
    expect(apply).toHaveBeenCalledTimes(4);
  });
});

function state(localVel = new Vector3(), extra: Partial<LocoCtx> = {}): LocoCtx {
  return { localVel, speed: localVel.length(), grounded: true, vy: 0, landingT: Infinity,
    time: 0, lunge: 'none', distance: 0.33, ...extra };
}

describe('locomotion mode blends', () => {
  it('eases the elbow into a new stride without interrupting racket control', () => {
    const shown = createPose();
    const a = new AnimationController({ apply: p => copyPose(p, shown) });
    const running = state(new Vector3(0,0,-5.8), {distance: .75});
    a.update(.12, state(), null);
    const from = shown.rot.elbowR.x;
    const to = locomotionPose(running, createPose()).rot.elbowR.x;
    a.update(.04, running, null);
    expect(shown.rot.elbowR.x).toBeCloseTo((from + to)/2, 6);
    a.update(.04, running, null);
    expect(shown.rot.elbowR.x).toBeCloseTo(to);
    const swing = (p: Pose) => { p.rot.elbowR.x = .34; return p; };
    a.update(.1, running, swing);
    a.update(.01, state(new Vector3(3,0,0)), swing);
    expect(shown.rot.elbowR.x).toBeCloseTo(.34);
  });

  it('uses stroke footwork only while planted and blends back to idle', () => {
    const shown = createPose();
    const a = new AnimationController({ apply: p => copyPose(p, shown) });
    const stroke = (p: Pose) => { p.rot.legR.x = .39; p.rot.elbowR.x = 1.4; return p; };
    a.update(.12, state(), stroke);
    expect(shown.rot.legR.x).toBeCloseTo(.39);
    expect(shown.rot.elbowR.x).toBeCloseTo(1.4);
    const start = new Quaternion().setFromEuler(shown.rot.legR);
    const end = new Quaternion().setFromEuler(locomotionPose(state(), createPose()).rot.legR);
    a.update(.04, state(), null);
    const halfway = new Quaternion().setFromEuler(shown.rot.legR);
    expect(start.angleTo(halfway)).toBeCloseTo(start.angleTo(end)/2, 6);
    expect(end.angleTo(halfway)).toBeCloseTo(start.angleTo(end)/2, 6);
    a.update(.12, state(undefined, {grounded:false,vy:1}), stroke);
    expect(shown.rot.legR.x).toBeCloseTo(-.27);
    a.update(.12, state(undefined, {lunge:'lunge'}), stroke);
    expect(shown.rot.legR.x).toBeGreaterThan(.79);
    expect(shown.rot.kneeR.x).toBeLessThan(-1);
  });
  it('eases landing legs toward idle instead of snapping at the end of the landing', () => {
    const shown = createPose();
    const a = new AnimationController({ apply: p => copyPose(p, shown) });
    a.update(1 / 120, state(undefined, { grounded: false, vy: -3 }), null);
    const airLeg = shown.rot.legL.x;
    a.update(1 / 120, state(undefined, { landingT: 0 }), null);
    expect(shown.rot.legL.x).toBeGreaterThan(0.29);
    expect(shown.rot.legL.x).toBeLessThan(airLeg);
    a.update(0.1, state(undefined, { landingT: 0.06 }), null);
    const landingLeg = shown.rot.legL.x;
    a.update(1 / 120, state(), null);
    expect(shown.rot.legL.x).toBeGreaterThan(0);
    expect(shown.rot.legL.x).toBeLessThan(landingLeg);
    a.update(0.15, state(), null);
    const ready = locomotionPose(state(), createPose());
    expect(shown.rot.legL.x).toBeCloseTo(ready.rot.legL.x);
    expect(shown.rot.kneeL.x).toBeCloseTo(ready.rot.kneeL.x);
    expect(shown.rootOffset.y).toBeCloseTo(ready.rootOffset.y);
  });

  it('prioritizes the fully prone root and racket pose while easing the legs', () => {
    const shown = createPose();
    const a = new AnimationController({ apply: p => copyPose(p, shown) });
    const upper = (p: Pose) => { p.rot.armR.set(0.7, 0.2, 0.3); return p; };
    a.update(0.08, state(), upper);
    a.update(1 / 120, state(undefined, { lunge: 'dive', actionT: .14 }), upper);
    a.update(.08, state(undefined, { lunge: 'down' }), upper);
    expect(shown.rot.root.x).toBeCloseTo(-1.42);
    expect(shown.rootOffset.y + .45 * Math.cos(shown.rot.root.x)).toBeCloseTo(.114);
    expect(shown.rot.armR.x).toBeCloseTo(-.23);
    expect(shown.rot.wrist.z).toBeCloseTo(Math.PI / 10 - 1.97);
    expect(shown.rot.legL.x).toBeGreaterThan(-0.34);
    expect(shown.rot.legL.x).toBeLessThan(0);
  });
});

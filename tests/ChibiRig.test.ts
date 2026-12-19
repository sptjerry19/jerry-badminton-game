import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ChibiRig, KAI_RIG_DEF, faceForward } from '../src/player/ChibiRig';
import { createPose } from '../src/player/Pose';

function part(name: string, x: number, y: number, z: number, geo = true): THREE.Object3D {
  const o = geo ? new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04)) : new THREE.Object3D();
  o.name = name;
  o.position.set(x, y, z);
  return o;
}

function fakeModel() {
  const model = new THREE.Group();
  const racket = part('Racket', -0.197, 0.37, -0.03, false);
  racket.rotation.y = -0.3;
  const strings = part('Strings', 0, 0.3, 0);
  racket.add(strings);
  model.add(
    part('Torso', 0, 0.475, 0), part('Arm_R', -0.17, 0.46, 0), part('Hand_R', -0.2, 0.37, 0),
    racket, part('Leg_L', 0.06, 0.18, 0), part('Head', 0, 0.76, 0), part('Hair', 0, 0.8, 0.01),
    part('ShortsHip', 0, 0.36, 0),
  );
  model.updateMatrixWorld(true);
  return { model, racket, strings };
}

const world = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
const isDesc = (a: THREE.Object3D, anc: THREE.Object3D) => { for (let p = a.parent; p; p = p.parent) if (p === anc) return true; return false; };

describe('ChibiRig', () => {
  it('groups parts under pivots and keeps the hierarchy sane', () => {
    const { model, racket, strings } = fakeModel();
    const rig = new ChibiRig(model, KAI_RIG_DEF);
    const { pivots } = rig;
    expect(isDesc(racket, pivots.armR)).toBe(true);
    expect(isDesc(model.getObjectByName('Head')!, pivots.head)).toBe(true);
    expect(isDesc(model.getObjectByName('Hair')!, pivots.head)).toBe(true);
    expect(strings.parent).toBe(racket);
    expect(isDesc(pivots.head, pivots.torso)).toBe(true);
    expect(isDesc(pivots.armR, pivots.torso)).toBe(true);
    expect(isDesc(pivots.torso, pivots.hips)).toBe(true);
    expect(isDesc(pivots.legL, pivots.hips)).toBe(true);
    expect(isDesc(model.getObjectByName('Torso')!, pivots.torso)).toBe(true);
    expect(isDesc(model.getObjectByName('ShortsHip')!, pivots.hips)).toBe(true);
    expect(isDesc(model.getObjectByName('Leg_L')!, pivots.legL)).toBe(true);
  });

  it('does not move any part in world space', () => {
    const { model } = fakeModel();
    const names = ['Torso', 'Arm_R', 'Hand_R', 'Racket', 'Strings', 'Leg_L', 'Head', 'Hair', 'ShortsHip'];
    const before = names.map((n) => world(model.getObjectByName(n)!));
    const rig = new ChibiRig(model, KAI_RIG_DEF);
    model.updateMatrixWorld(true);
    names.forEach((n, i) => expect(world(model.getObjectByName(n)!).distanceTo(before[i])).toBeLessThan(1e-6));
    expect(rig.pivots.root).toBeDefined();
  });

  it('apply rotates armR about the shoulder (game body frame) and moves the racket face accordingly', () => {
    const { model } = fakeModel();
    const holder = faceForward(model);
    const rig = new ChibiRig(model, KAI_RIG_DEF);
    holder.updateMatrixWorld(true);
    const rest = rig.racketFaceWorld(new THREE.Vector3());
    const shoulder = rig.pivots.armR.getWorldPosition(new THREE.Vector3());
    const pose = createPose();
    pose.rot.armR.set(Math.PI / 2, 0, 0);
    rig.apply(pose);
    holder.updateMatrixWorld(true);
    const moved = rig.racketFaceWorld(new THREE.Vector3());
    const expected = rest.clone().sub(shoulder).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).add(shoulder);
    expect(moved.distanceTo(expected)).toBeLessThan(1e-6);
    expect(moved.distanceTo(rest)).toBeGreaterThan(0.1);
  });

  it('racketFaceWorld is fresh right after apply, with no manual matrix update', () => {
    const { model } = fakeModel();
    const holder = faceForward(model);
    const rig = new ChibiRig(model, KAI_RIG_DEF);
    holder.updateMatrixWorld(true);
    const rest = rig.racketFaceWorld(new THREE.Vector3());
    const shoulder = rig.pivots.armR.getWorldPosition(new THREE.Vector3());
    const pose = createPose();
    pose.rot.armR.set(Math.PI / 2, 0, 0);
    rig.apply(pose);
    const moved = rig.racketFaceWorld(new THREE.Vector3()); // no updateMatrixWorld here
    const expected = rest.clone().sub(shoulder).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).add(shoulder);
    expect(moved.distanceTo(expected)).toBeLessThan(1e-6);
  });

  it('Pose is in the game body frame: rootOffset −z moves the character toward its facing (−z)', () => {
    const { model } = fakeModel();
    const holder = faceForward(model);
    const rig = new ChibiRig(model, KAI_RIG_DEF);
    holder.updateMatrixWorld(true);
    const head = model.getObjectByName('Head')!;
    const before = world(head);
    const pose = createPose();
    pose.rootOffset.set(0.2, 0, -0.5);
    rig.apply(pose);
    holder.updateMatrixWorld(true);
    const d = world(head).sub(before);
    expect(d.x).toBeCloseTo(0.2, 6);   // +x = body right
    expect(d.z).toBeCloseTo(-0.5, 6);  // −z = forward
  });

  it('positive rotation about +x swings a hanging arm forward (−z), right is +x', () => {
    const { model } = fakeModel();
    const holder = faceForward(model);
    const rig = new ChibiRig(model, KAI_RIG_DEF);
    holder.updateMatrixWorld(true);
    const hand = model.getObjectByName('Hand_R')!;
    const before = world(hand);
    expect(before.x).toBeGreaterThan(0.1); // right hand is on +x in the body frame
    const pose = createPose();
    pose.rot.armR.set(0.6, 0, 0);
    rig.apply(pose);
    holder.updateMatrixWorld(true);
    expect(world(hand).z).toBeLessThan(before.z - 0.05);
    pose.rot.armR.set(0, 0, 0.6);
    rig.apply(pose);
    holder.updateMatrixWorld(true);
    expect(Math.abs(world(hand).z - before.z)).toBeLessThan(1e-6);
  });

  it('racket face centre sits on the Strings, in armR pivot space', () => {
    const { model, strings } = fakeModel();
    faceForward(model);
    const rig = new ChibiRig(model, KAI_RIG_DEF);
    model.updateMatrixWorld(true);
    expect(rig.racketFaceWorld(new THREE.Vector3()).distanceTo(world(strings))).toBeLessThan(1e-6);
  });

  it('squash keeps y×squash, xz×1/√squash on the root pivot and resets', () => {
    const { model } = fakeModel();
    const rig = new ChibiRig(model, KAI_RIG_DEF);
    const pose = createPose();
    pose.squash = 0.81;
    rig.apply(pose);
    expect(rig.pivots.root.scale.y).toBeCloseTo(0.81, 9);
    expect(rig.pivots.root.scale.x).toBeCloseTo(1 / 0.9, 9);
    expect(rig.pivots.root.scale.z).toBeCloseTo(1 / 0.9, 9);
    rig.apply(createPose());
    expect(rig.pivots.root.position.length()).toBeCloseTo(0, 9);
    expect(rig.pivots.root.scale.y).toBeCloseTo(1, 9);
  });
});

import * as THREE from 'three';
import type { ChibiRig } from './ChibiRig';

type Point = readonly [number, number, number];
/** The visible rest pose of a modelled body, left side, in model metres; written by scripts/characters/human/body.mjs. */
export interface HumanRest { readonly S: Point; readonly E: Point; readonly W: Point; readonly G: Point; readonly F: Point; readonly A: Point; readonly hip: Point; readonly knee: Point; readonly ankle: Point }
export interface Human { readonly rest: HumanRest; readonly stature: number }

/** The order of `BONES` in scripts/characters/human/mesh.mjs, which the vertices refer to. */
const BONES = ['hips', 'torso', 'head', 'clavL', 'clavR', 'armL', 'armR', 'foreL', 'foreR', 'twistL', 'twistR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'] as const;
const JOINTS = ['hips', 'torso', 'head', 'legL', 'legR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'] as const;
/** The fist may lean on the handle this far, and this share of the way, before the wrist has to bend. */
const LEAN = { most: .6, share: .5 };
/** How much of a raised arm the shoulder blade follows. */
const SHRUG = .22;
const { min, max, acos, sqrt } = Math;
const V = (p: Point, mirror = 1) => new THREE.Vector3(p[0] * mirror, p[1], p[2]);

/**
 * Draws a modelled body on the pivots that play the game. The pivots, the racket and both grip points stay where the
 * simulation puts them, so reach, contact and online play do not depend on the body. Only the bones of the visible skin
 * are solved here: the arms are longer than the game's, so each elbow bends to keep the hand on the grip.
 */
export function wearBody(root: THREE.Group, rig: ChibiRig, { rest, stature }: Human): void {
  const { pivots } = rig, bones = BONES.map(name => { const b = new THREE.Bone(); b.name = 'bone_' + name; b.matrixAutoUpdate = false; return b; });
  const bone = (name: typeof BONES[number]) => bones[BONES.indexOf(name)]!;
  const model = pivots.root, at = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  const sides = ([['L', 1], ['R', -1]] as const).map(([side, m]) => {
    const S = V(rest.S, m), E = V(rest.E, m), W = V(rest.W, m), G = V(rest.G, m), F = V(rest.F, m), A = V(rest.A, m);
    A.addScaledVector(F, -A.dot(F)).normalize();
    return { side, S, E, W, G, F, A, upper: E.distanceTo(S), lower: W.distanceTo(E), holds: rig.hand === (side === 'R' ? 1 : -1),
      hand: new THREE.Matrix4().makeBasis(F, A, new THREE.Vector3().crossVectors(F, A)).transpose() };
  });
  const origin: Partial<Record<typeof BONES[number], THREE.Vector3>> = {};
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  for (const j of JOINTS) origin[j] = at(pivots[j]!).applyMatrix4(toModel);
  for (const s of sides) { origin[`clav${s.side}`] = origin.torso!; origin[`arm${s.side}`] = s.S; origin[`fore${s.side}`] = origin[`twist${s.side}`] = s.E; origin[`hand${s.side}`] = s.W; }
  const skeleton = new THREE.Skeleton(bones, BONES.map(name => new THREE.Matrix4().makeTranslation(origin[name]!.clone().negate())));

  const meshes: THREE.Mesh[] = [];
  root.traverse(o => { if (o instanceof THREE.Mesh && o.geometry.getAttribute('skinIndex')) meshes.push(o); });
  for (const mesh of meshes) {
    const limb = sides.find(s => mesh.parent!.name === 'Forearm_' + s.side), parent = mesh.parent!;
    if (mesh.name === (limb?.holds ? 'SkinOpen' : 'SkinGrip')) { parent.remove(mesh); continue; }
    const skin = new THREE.SkinnedMesh(mesh.geometry, mesh.material);
    skin.name = mesh.name; skin.castShadow = mesh.castShadow; skin.receiveShadow = mesh.receiveShadow;
    // Its rest box says nothing about where the pose has carried it.
    skin.frustumCulled = false;
    skin.bind(skeleton, new THREE.Matrix4());
    // Keep the place in the list: the first skin of a part is the one accessories are worn on.
    const place = parent.children.indexOf(mesh); parent.add(skin); parent.remove(mesh);
    parent.children.splice(parent.children.indexOf(skin), 1); parent.children.splice(place, 0, skin);
  }

  const joints = new Set<THREE.Object3D>(Object.values(pivots)), shrink = new THREE.Matrix4(), size = new THREE.Vector3();
  const lower = (node: THREE.Object3D): void => { for (const child of node.children) if (!joints.has(child)) { child.matrixWorld.premultiply(shrink); lower(child); } };
  const turnOf = (o: THREE.Object3D) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(o.matrixWorld));
  const swing = (from: THREE.Vector3, to: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(from, to);

  function arm(s: typeof sides[number], k: number): void {
    const upper = pivots[`arm${s.side}`], fore = pivots[`elbow${s.side}`]!, torso = bone('torso').matrixWorld;
    const armTurn = turnOf(upper), foreTurn = turnOf(fore), torsoTurn = turnOf(pivots.torso);
    const grip = s.holds && rig.racket ? at(pivots.wrist) : s.G.clone().sub(elbowRest[s.side]).applyMatrix4(fore.matrixWorld);
    // The shoulder blade goes part of the way with the arm.
    const lift = new THREE.Quaternion().slerp(armTurn.clone().multiply(torsoTurn.clone().invert()), SHRUG), base = s.S.clone().setX(s.S.x * .25).sub(origin.torso!).applyMatrix4(torso);
    const from = s.S.clone().sub(origin.torso!).applyMatrix4(torso).sub(base).applyQuaternion(lift).add(base);
    const clav = bone(`clav${s.side}`), clavTurn = lift.clone().multiply(torsoTurn);
    clav.matrixWorld.compose(base.clone().sub(s.S.clone().setX(s.S.x * .25).sub(origin.torso!).multiplyScalar(k).applyQuaternion(clavTurn)), clavTurn, size);

    const hand = foreTurn.clone();
    if (s.holds && rig.racket) {
      // The fist lies along the handle and turns round it until the wrist is straightest.
      const u = new THREE.Vector3(0, 1, 0).applyQuaternion(turnOf(rig.racket)), f = grip.clone().sub(at(fore)).normalize(), flat = f.clone().addScaledVector(u, -f.dot(u)).normalize();
      const over = new THREE.Vector3().crossVectors(flat, u), off = flat.angleTo(f) * Math.sign(f.dot(u)), lean = new THREE.Quaternion().setFromAxisAngle(over, max(-LEAN.most, min(LEAN.most, off * LEAN.share)));
      hand.setFromRotationMatrix(new THREE.Matrix4().makeBasis(flat, u, over).multiply(s.hand)).premultiply(lean);
    }
    const wrist = grip.clone().sub(s.G.clone().sub(s.W).multiplyScalar(k).applyQuaternion(hand));
    let a = s.upper * k, b = s.lower * k;
    const way = wrist.clone().sub(from), d = max(way.length(), Math.abs(a - b) * 1.05), stretch = max(1, d / ((a + b) * .998));
    a *= stretch; b *= stretch; way.normalize();
    const along = (a * a - b * b + d * d) / (2 * d), out = sqrt(max(0, a * a - along * along)), bend = at(fore).sub(from);
    bend.addScaledVector(way, -bend.dot(way));
    if (bend.lengthSq() < 1e-8) bend.set(0, 0, -1).applyQuaternion(armTurn);
    const elbow = from.clone().addScaledVector(way, along).addScaledVector(bend.normalize(), out);
    const aim = (rest: THREE.Vector3, turn: THREE.Quaternion, to: THREE.Vector3) => turn.premultiply(swing(rest.clone().normalize().applyQuaternion(turn), to.normalize()));
    aim(s.E.clone().sub(s.S), armTurn, elbow.clone().sub(from)); aim(s.W.clone().sub(s.E), foreTurn, wrist.clone().sub(elbow));
    size.setScalar(k * stretch);
    bone(`arm${s.side}`).matrixWorld.compose(from, armTurn, size); bone(`fore${s.side}`).matrixWorld.compose(elbow, foreTurn, size);
    // The lower half of the forearm turns with the hand, as the two bones in it do.
    const axis = wrist.clone().sub(elbow).normalize(), rel = hand.clone().multiply(foreTurn.clone().invert()), twist = 2 * Math.atan2(axis.dot(new THREE.Vector3(rel.x, rel.y, rel.z)), rel.w), angle = Math.atan2(Math.sin(twist), Math.cos(twist));
    bone(`twist${s.side}`).matrixWorld.compose(elbow, foreTurn.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle * .6)), size);
    size.setScalar(k); bone(`hand${s.side}`).matrixWorld.compose(wrist, hand, size);
  }
  const elbowRest = { L: at(pivots.elbowL!).applyMatrix4(toModel), R: at(pivots.elbowR!).applyMatrix4(toModel) };

  root.updateMatrixWorld = (force?: boolean): void => {
    THREE.Object3D.prototype.updateMatrixWorld.call(root, force);
    const feet = at(root), k = root.matrixWorld.getMaxScaleOnAxis();
    shrink.makeTranslation(feet.x, feet.y, feet.z).scale(new THREE.Vector3(stature, stature, stature)).multiply(new THREE.Matrix4().makeTranslation(-feet.x, -feet.y, -feet.z));
    for (const j of JOINTS) { bone(j).matrixWorld.multiplyMatrices(shrink, pivots[j]!.matrixWorld); if (stature !== 1) lower(pivots[j]!); }
    for (const s of sides) { size.setScalar(k * stature); arm(s, k * stature); }
    // Their own matrices moved with the stature; the bones already say where the skin is.
    if (stature !== 1) root.traverse(o => { if (o instanceof THREE.SkinnedMesh) o.bindMatrixInverse.copy(o.matrixWorld).invert(); });
  };
}

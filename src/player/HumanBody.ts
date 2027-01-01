import * as THREE from 'three';
import type { ChibiRig } from './ChibiRig';
import type { Controls, Part } from './motion/Controls';

type Point = readonly [number, number, number];
/** The visible rest pose of a modelled body, left side, in model metres; written by scripts/characters/human/body.mjs. */
export interface HumanRest { readonly S: Point; readonly E: Point; readonly W: Point; readonly G: Point; readonly F: Point; readonly A: Point; readonly hip: Point; readonly knee: Point; readonly ankle: Point }
/** A joint of the left hand as it was modelled: where it turns, and the axis about which it closes. */
export interface FingerRest { readonly at: Point; readonly axis: Point }
/** `fingers` has fifteen joints for each of the two modelled hands, thumb first, root to tip. */
export interface Human { readonly rest: HumanRest; readonly stature: number; readonly fingers?: { readonly open: readonly FingerRest[]; readonly grip: readonly FingerRest[] } }

/** The order of `BONES` in scripts/characters/human/mesh.mjs, which the vertices refer to. */
const BONES = ['hips', 'torso', 'head', 'clavL', 'clavR', 'armL', 'armR', 'foreL', 'foreR', 'twistL', 'twistR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR', 'ankleL', 'ankleR',
  // Helpers of the picture, from scripts/characters/human/rig.mjs: halfway joints that keep their volume, upper arms that roll, toes that bend.
  'spine', 'neck', 'humL', 'humR', 'groinL', 'groinR', 'elbowL', 'elbowR', 'shankL', 'shankR', 'toeL', 'toeR',
  // Three joints for each finger from the thumb on: `FINGERS` of mesh.mjs.
  ...(['L', 'R'] as const).flatMap(s => ([1, 2, 3, 4, 5] as const).flatMap(f => ([1, 2, 3] as const).map(j => `finger${f}-${j}${s}` as const)))] as const;
/** Radians by joint from the modelled hand to a fist, to an easy hold of the racket, and sideways by finger when the hand is spread. */
const FINGERS = { fist: [1.2, 1.3, .75], thumb: [.3, .5, .6], loose: [.2, .26, .16], looseThumb: [.1, .14, .1], index: .55, spread: [-.55, -.2, -.02, .14, .3] };
/** How much of the upper arm's roll the shoulder takes, and where the shoe bends: metres in front of the ankle and under it. */
const ROLL = .15, BALL = { ahead: .062, under: .055 };
/** Joints that carry their bone as they are; arms, thighs and shins are solved. */
const JOINTS = ['hips', 'torso', 'head', 'ankleL', 'ankleR'] as const;
/** The fist may lean on the handle this far, and this share of the way, before the wrist has to bend. */
const LEAN = { most: .6, share: .5 };
/** How firmly the palm keeps its place on the handle, against turning after the forearm. Without it the fist spins when the arm and the shaft line up. */
const HOLD = .45;
/** How much further back the open hand sits, in model metres; a dive braces on it. */
const OPEN = .0225;
/** A drawn limb bends exactly as much as the game's. What its length is off by then, shoulder blade (metres of the model) and limb (share of its length) give and take. */
const GIVE = { blade: .014, limb: .08 };
/** How much a joint that is almost straight still knows which way it folds. */
const HINGE = .12;
/** Share of the hand's turn that each half of the forearm takes on. The upper arm takes none: it follows the elbow's hinge. */
const TWIST = { fore: .4, twist: .75 };
/** Pull of the toes on the way a knee points, against 1 for the game's thigh. */
const TOES = .8;
/** How much of a raised arm the shoulder blade follows, and between which angles (radians) it comes in: a low arm leaves the shoulder down. */
const SHRUG = { most: .3, from: .5, full: 1.7 };
/** Bends of a drawn arm that a person is comfortable with, in radians, and how much each weighs when the elbow picks its place. */
const EASE = { roll: 1.1, rollWeight: 1.4, wrist: .5, wristWeight: 1, wish: .55, steps: 9 };
/** Turns a second that an elbow and a fist may make about arm and handle. */
const PACE = { roll: 20, elbow: 16, fist: 15, lean: 14 };
const { min, max, cos, sin, sqrt } = Math;
const V = (p: Point, mirror = 1) => new THREE.Vector3(p[0] * mirror, p[1], p[2]);

/** Rotation whose first axis runs along `way` and whose third is the hinge `axis` square to it. */
function frame(way: THREE.Vector3, axis: THREE.Vector3): THREE.Matrix4 {
  const x = way.normalize(), z = axis.clone().addScaledVector(x, -axis.dot(x)).normalize();
  return new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z);
}

/** Straight-line length of a limb of two parts that is folded by `fold` from straight. */
const length = (a: number, b: number, fold: number) => sqrt(a * a + b * b + 2 * a * b * cos(fold));
/** Lays two parts over the distance `d`, folded by `fold`: they stretch or shrink a little, and only beyond that the fold gives way. */
function span(a: number, b: number, d: number, fold: number): { along: number; out: number; stretch: number } {
  const wanted = max(1 - GIVE.limb, min(1 + GIVE.limb, d / length(a, b, fold))), stretch = max(wanted, d / ((a + b) * .9995));
  a *= stretch; b *= stretch;
  const along = (a * a - b * b + d * d) / (2 * d);
  return { along, out: sqrt(max(0, a * a - along * along)), stretch };
}

/** A modelled body on its figure. With `controls` it is drawn where they say; without, where the game's joints are. */
export interface WornBody {
  controls: Controls | null;
  readonly stature: number;
  /** The game's own pose as controls, for blending from and to it. */
  readGame(out: Controls): void;
  /** Visible lengths in model metres, already `stature` high: hip height over the ankle's, whole leg, whole arm up to the grip. */
  readonly reach: { readonly hip: number; readonly leg: number; readonly arm: number };
}
const bodies = new WeakMap<THREE.Object3D, WornBody>();
/** The modelled body of a figure's root, if it has one. */
export const bodyOf = (root: THREE.Object3D): WornBody | undefined => bodies.get(root);

/**
 * Draws a modelled body on the pivots that play the game. The pivots, the racket and both grip points stay where the
 * simulation puts them, so reach, contact and online play do not depend on the body. Only the bones of the visible skin
 * are solved here: arms and legs are longer than the game's, so elbows and knees bend to keep the hand on the grip and
 * the shoe on the floor.
 */
export function wearBody(root: THREE.Group, rig: ChibiRig, { rest, stature, fingers }: Human): WornBody {
  const { pivots } = rig, bones = BONES.map(name => { const b = new THREE.Bone(); b.name = 'bone_' + name; b.matrixAutoUpdate = false; return b; });
  const bone = (name: typeof BONES[number]) => bones[BONES.indexOf(name)]!;
  const model = pivots.root, at = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  const sides = ([['L', 1], ['R', -1]] as const).map(([side, m]) => {
    const S = V(rest.S, m), E = V(rest.E, m), W = V(rest.W, m), G = V(rest.G, m), F = V(rest.F, m), A = V(rest.A, m);
    A.addScaledVector(F, -A.dot(F)).normalize();
    const way = W.clone().sub(S).normalize(), bend = E.clone().sub(S), hinge = new THREE.Vector3().crossVectors(bend.addScaledVector(way, -bend.dot(way)).normalize(), way);
    return { side, S, E, W, G, F, A, upper: E.distanceTo(S), lower: W.distanceTo(E), holds: rig.hand === (side === 'R' ? 1 : -1),
      hip: V(rest.hip, m), knee: V(rest.knee, m), ankle: V(rest.ankle, m),
      upperRest: frame(E.clone().sub(S), hinge).transpose(), lowerRest: frame(W.clone().sub(E), hinge).transpose(),
      thighRest: frame(V(rest.knee, m).sub(V(rest.hip, m)), new THREE.Vector3(1, 0, 0)).transpose(), shinRest: frame(V(rest.ankle, m).sub(V(rest.knee, m)), new THREE.Vector3(1, 0, 0)).transpose(), bend: null as THREE.Vector3 | null, roll: 0, upRoll: 0, out: E.clone().sub(S).normalize(), fist: 0, lean: 0, shown: new THREE.Quaternion(),
      thigh: V(rest.knee).distanceTo(V(rest.hip)), shin: V(rest.ankle).distanceTo(V(rest.knee)),
      hand: new THREE.Matrix4().makeBasis(F, A, new THREE.Vector3().crossVectors(F, A)).transpose() };
  });
  const origin: Partial<Record<typeof BONES[number], THREE.Vector3>> = {};
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  for (const j of JOINTS) origin[j] = at(pivots[j]!).applyMatrix4(toModel);
  for (const s of sides) { origin[`clav${s.side}`] = origin.torso!; origin[`arm${s.side}`] = s.S; origin[`fore${s.side}`] = origin[`twist${s.side}`] = s.E; origin[`hand${s.side}`] = s.W; origin[`leg${s.side}`] = s.hip; origin[`knee${s.side}`] = s.knee;
    origin[`hum${s.side}`] = s.S; origin[`elbow${s.side}`] = s.E; origin[`groin${s.side}`] = s.hip; origin[`shank${s.side}`] = s.knee; origin[`toe${s.side}`] = origin[`ankle${s.side}`]!.clone().add(new THREE.Vector3(0, -BALL.under, BALL.ahead)); }
  const knuckles = sides.map(s => (fingers?.[s.holds ? 'grip' : 'open'] ?? []).map((f, i, all) => {
    const m = s.side === 'L' ? 1 : -1, name = `finger${Math.floor(i / 3) + 1}-${i % 3 + 1}${s.side}` as typeof BONES[number], place = V(f.at, m), axis = new THREE.Vector3(f.axis[0], f.axis[1] * m, f.axis[2] * m);
    // Out of the palm: square to the finger and to the axis about which it closes.
    const out = new THREE.Vector3().crossVectors(axis, V(all[i % 3 === 2 ? i - 1 : i + 1]!.at, m).sub(V(all[i % 3 === 2 ? i - 1 : i]!.at, m))).normalize();
    origin[name] = place; return { name, place, axis, out };
  }));
  for (const name of BONES) origin[name] ??= origin[`hand${name.at(-1) as 'L' | 'R'}`]?.clone();
  origin.spine = origin.torso!; origin.neck = origin.head!;
  const skeleton = new THREE.Skeleton(bones, BONES.map(name => new THREE.Matrix4().makeTranslation(origin[name]!.clone().negate())));

  const meshes: THREE.Mesh[] = [];
  root.traverse(o => { if (o instanceof THREE.Mesh && o.geometry.getAttribute('skinIndex')) meshes.push(o); });
  for (const mesh of meshes) {
    const limb = sides.find(s => mesh.parent!.name === 'Forearm_' + s.side), parent = mesh.parent!;
    // The loader numbers names that come twice, so the second arm has `SkinOpen_1`.
    if (mesh.name.startsWith(limb?.holds ? 'SkinOpen' : 'SkinGrip')) { parent.remove(mesh); continue; }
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

  const aim = (rest: THREE.Vector3, turn: THREE.Quaternion, to: THREE.Vector3) => turn.premultiply(swing(rest.clone().normalize().applyQuaternion(turn), to.normalize()));

  function arm(s: typeof sides[number], k: number): void {
    const upper = pivots[`arm${s.side}`], fore = pivots[`elbow${s.side}`]!, torso = bone('torso').matrixWorld;
    const armTurn = turnOf(upper), foreTurn = turnOf(fore), torsoTurn = turnOf(pivots.torso);
    const grip = s.holds && rig.racket ? at(pivots.wrist) : s.G.clone().sub(elbowRest[s.side]).applyMatrix4(fore.matrixWorld), held = grip.clone();
    // The shoulder blade goes part of the way with the arm.
    const raised = armTurn.clone().multiply(torsoTurn.clone().invert()), share = SHRUG.most * max(0, min(1, (raised.angleTo(new THREE.Quaternion()) - SHRUG.from) / (SHRUG.full - SHRUG.from)));
    const lift = new THREE.Quaternion().slerp(raised, share), base = s.S.clone().setX(s.S.x * .25).sub(origin.torso!).applyMatrix4(torso);
    const from = s.S.clone().sub(origin.torso!).applyMatrix4(torso).sub(base).applyQuaternion(lift).add(base);
    const clav = bone(`clav${s.side}`), clavTurn = lift.clone().multiply(torsoTurn);
    clav.matrixWorld.compose(base.clone().sub(s.S.clone().setX(s.S.x * .25).sub(origin.torso!).multiplyScalar(k).applyQuaternion(clavTurn)), clavTurn, size);

    const hand = foreTurn.clone();
    if (s.holds && rig.racket) {
      // The fist lies along the handle, in the place of a real grip, so it only turns part of the way after the forearm.
      const u = new THREE.Vector3().setFromMatrixColumn(rig.racket.matrixWorld, 1).normalize(), palm = new THREE.Vector3().setFromMatrixColumn(rig.racket.matrixWorld, 2).normalize();
      const f = grip.clone().sub(at(fore)).normalize(), flat = f.clone().addScaledVector(u, -f.dot(u)).addScaledVector(palm, HOLD).normalize();
      const over = new THREE.Vector3().crossVectors(flat, u), off = Math.asin(max(-1, min(1, f.dot(u)))), lean = new THREE.Quaternion().setFromAxisAngle(over, max(-LEAN.most, min(LEAN.most, off * LEAN.share)));
      hand.setFromRotationMatrix(new THREE.Matrix4().makeBasis(flat, u, over).multiply(s.hand)).premultiply(lean);
    }
    // An open hand reaches less far than a fist holds: its palm, not the handle, is at the game's point.
    else {
      const f = s.F.clone().normalize().applyQuaternion(hand); hand.premultiply(swing(f, grip.clone().sub(at(fore)).normalize()));
      grip.addScaledVector(s.F.clone().normalize().applyQuaternion(hand), -OPEN * k);
    }
    const wrist = grip.clone().sub(s.G.clone().sub(s.W).multiplyScalar(k).applyQuaternion(hand));
    const shoulder = at(upper), joint = at(fore), way = wrist.clone().sub(from), first = joint.clone().sub(shoulder), second = held.sub(joint);
    const fold = first.angleTo(second), full = length(s.upper, s.lower, fold) * k, blade = max(-GIVE.blade * k, min(GIVE.blade * k, way.length() - full));
    way.normalize(); from.addScaledVector(way, blade); clav.matrixWorld.premultiply(new THREE.Matrix4().makeTranslation(way.clone().multiplyScalar(blade)));
    const d = wrist.distanceTo(from), { along, out, stretch } = span(s.upper * k, s.lower * k, d, fold);
    const across = (v: THREE.Vector3) => v.addScaledVector(way, -v.dot(way));
    // The game's elbow turns about the first axis of its upper arm.
    const bend = across(first.normalize().sub(second.normalize())).addScaledVector(across(new THREE.Vector3().crossVectors(new THREE.Vector3(1, 0, 0).applyQuaternion(armTurn), way)).normalize(), HINGE);
    if (bend.lengthSq() < 1e-8) bend.set(0, 0, -1).applyQuaternion(armTurn);
    const elbow = from.clone().addScaledVector(way, along).addScaledVector(bend.normalize(), out);
    // Both halves turn with the hinge of the elbow, so its crease always faces the bend and the forearm never flips over.
    const hinge = new THREE.Vector3().crossVectors(bend, way);
    armTurn.setFromRotationMatrix(frame(elbow.clone().sub(from), hinge).multiply(s.upperRest)); foreTurn.setFromRotationMatrix(frame(wrist.clone().sub(elbow), hinge).multiply(s.lowerRest));
    // The turn of the hand runs out along the forearm, so the wrist is not wrung.
    const axis = wrist.clone().sub(elbow).normalize(), rel = hand.clone().multiply(foreTurn.clone().invert()), turned = 2 * Math.atan2(axis.dot(new THREE.Vector3(rel.x, rel.y, rel.z)), rel.w), angle = Math.atan2(Math.sin(turned), Math.cos(turned));
    const rolled = (share: number) => foreTurn.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle * share));
    const lowerTurn = rolled(TWIST.twist); foreTurn.copy(rolled(TWIST.fore));
    size.setScalar(k * stretch);
    bone(`arm${s.side}`).matrixWorld.compose(from, armTurn, size); bone(`fore${s.side}`).matrixWorld.compose(elbow, foreTurn, size);
    bone(`twist${s.side}`).matrixWorld.compose(elbow, lowerTurn, size);
    size.setScalar(k); bone(`hand${s.side}`).matrixWorld.compose(wrist, hand, size);
  }
  /** Hip to ankle over a knee that points where the game's knee does. */
  function leg(s: typeof sides[number], k: number): void {
    const hips = bone('hips').matrixWorld, thighTurn = turnOf(pivots[`leg${s.side}`]), shinTurn = turnOf(pivots[`knee${s.side}`]!);
    const from = s.hip.clone().sub(origin.hips!).applyMatrix4(hips), to = s.ankle.clone().sub(origin[`ankle${s.side}`]!).applyMatrix4(bone(`ankle${s.side}`).matrixWorld);
    const first = at(pivots[`knee${s.side}`]!).sub(at(pivots[`leg${s.side}`])), second = at(pivots[`ankle${s.side}`]!).sub(at(pivots[`knee${s.side}`]!));
    const way = to.clone().sub(from), { along, out, stretch } = span(s.thigh * k, s.shin * k, way.length(), first.angleTo(second)); way.normalize();
    // The knee goes over the toes, or the leg looks bowed from the front.
    const bend = first.normalize().addScaledVector(new THREE.Vector3().setFromMatrixColumn(bone(`ankle${s.side}`).matrixWorld, 2).normalize(), TOES);
    bend.addScaledVector(way, -bend.dot(way)).normalize();
    // An almost straight leg still knows which way its knee faces.
    bend.addScaledVector(way, -bend.dot(way)).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(thighTurn), .05).addScaledVector(way, -bend.dot(way)).normalize();
    const knee = from.clone().addScaledVector(way, along).addScaledVector(bend, out);
    aim(s.knee.clone().sub(s.hip), thighTurn, knee.clone().sub(from)); aim(s.ankle.clone().sub(s.knee), shinTurn, to.clone().sub(knee));
    size.setScalar(k * stretch); bone(`leg${s.side}`).matrixWorld.compose(from, thighTurn, size); bone(`knee${s.side}`).matrixWorld.compose(knee, shinTurn, size);
  }
  const elbowRest = { L: at(pivots.elbowL!).applyMatrix4(toModel), R: at(pivots.elbowR!).applyMatrix4(toModel) };

  // ---- Drawing from controls -------------------------------------------------------------------------------------
  const body: WornBody = { controls: null, stature, readGame, reach: { hip: (rest.hip[1] - rest.ankle[1]) * stature, leg: (sides[0]!.thigh + sides[0]!.shin) * stature, arm: (sides[0]!.upper + sides[0]!.lower + sides[0]!.G.distanceTo(sides[0]!.W)) * stature } };
  bodies.set(root, body);
  const about = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), mirrored = rig.hand === -1, unit = new THREE.Vector3(1, 1, 1);
  /** The joint a control moves, on the anatomical side. */
  const jointOf = (name: 'ankle' | 'arm', side: 'R' | 'L') => `${name}${mirrored ? (side === 'R' ? 'L' : 'R') : side}` as 'ankleL' | 'ankleR' | 'armL' | 'armR';
  /** World matrix of a part: out of the racket-side frame, and turned to the model, which faces +Z. */
  function place(p: Part, scale: number, out: THREE.Matrix4): THREE.Matrix4 {
    const at = p.at.clone(), turn = p.turn.clone(); if (mirrored) { at.x *= -1; turn.y *= -1; turn.z *= -1; }
    return out.compose(at, turn.multiply(about), size.setScalar(scale)).premultiply(root.matrixWorld);
  }
  function readPart(m: THREE.Matrix4, share: number, out: Part): void {
    const local = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(m); local.decompose(out.at, out.turn, size); out.at.multiplyScalar(share); out.turn.multiply(about);
    if (mirrored) { out.at.x *= -1; out.turn.y *= -1; out.turn.z *= -1; }
  }
  function readGame(out: Controls): void {
    THREE.Object3D.prototype.updateMatrixWorld.call(root, true);
    for (const j of ['hips', 'torso', 'head'] as const) readPart(pivots[j].matrixWorld, stature, out[j]);
    for (const side of ['R', 'L'] as const) readPart(pivots[jointOf('ankle', side) as 'ankleL']!.matrixWorld, stature, out.feet[side]);
    readPart(pivots.wrist.matrixWorld, 1, out.racket);
    const free = sides.find(s => !s.holds)!, fore = pivots[`elbow${free.side}`]!, m = fore.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(free.G.clone().sub(elbowRest[free.side])));
    readPart(m, stature, out.free);
    out.elbows.R.set(.5, -1, .35); out.elbows.L.set(-.5, -1, .35);
  }
  const wantedAt = new THREE.Matrix4(), by = new THREE.Matrix4();
  /** Carries everything worn on a joint, but no further joint, with the joint's drawn place. */
  function bring(joint: THREE.Object3D, to: THREE.Matrix4): void { shrink.copy(by.copy(to).multiply(by.clone().copy(joint.matrixWorld).invert())); lower(joint); }

  function controlledArm(s: typeof sides[number], k: number, wish: THREE.Vector3, free: Part): void {
    const torso = bone('torso').matrixWorld, torsoTurn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(torso));
    const hand = new THREE.Quaternion(), grip = new THREE.Vector3(); let u: THREE.Vector3 | null = null, palm: THREE.Vector3 | null = null;
    if (s.holds && rig.racket) { grip.setFromMatrixPosition(rig.racket.matrixWorld); u = new THREE.Vector3().setFromMatrixColumn(rig.racket.matrixWorld, 1).normalize(); palm = new THREE.Vector3().setFromMatrixColumn(rig.racket.matrixWorld, 2).normalize(); }
    else { place(free, 1, wantedAt); grip.setFromMatrixPosition(wantedAt); hand.setFromRotationMatrix(by.extractRotation(wantedAt)); }
    const palmFromWrist = s.G.clone().sub(s.W).multiplyScalar(k);
    // The shoulder blade follows a raised arm, and a little of every far reach.
    const base = s.S.clone().setX(s.S.x * .25).sub(origin.torso!).applyMatrix4(torso), rest0 = s.S.clone().sub(origin.torso!).applyMatrix4(torso);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(torsoTurn), toGrip = grip.clone().sub(rest0), far = toGrip.length() / ((s.upper + s.lower + palmFromWrist.length() / k) * k); toGrip.normalize();
    const raised = down.angleTo(toGrip), share = SHRUG.most * max(0, min(1, (raised - SHRUG.from) / (SHRUG.full - SHRUG.from))) * min(1, max(0, far * 1.6 - .5));
    const lift = new THREE.Quaternion().slerp(swing(down, toGrip), share), from = rest0.clone().sub(base).applyQuaternion(lift).add(base);
    const clav = bone(`clav${s.side}`), clavTurn = lift.clone().multiply(torsoTurn), inner = s.S.clone().setX(s.S.x * .25).sub(origin.torso!);
    size.setScalar(k); clav.matrixWorld.compose(base.clone().sub(inner.multiplyScalar(k).applyQuaternion(clavTurn)), clavTurn, size);

    const since = body.controls!.since, first = !s.bend || since === 0, still = torsoTurn.clone().invert();
    /** The fist lies along the handle, turned `fist` about it, and leans a little to the forearm. */
    const clench = (): void => {
      if (!u || !palm) return;
      const flat = new THREE.Vector3().crossVectors(u, palm).multiplyScalar(cos(s.fist)).addScaledVector(palm, sin(s.fist)), over = new THREE.Vector3().crossVectors(flat, u);
      hand.setFromRotationMatrix(by.makeBasis(flat, u, over).multiply(s.hand)).premultiply(new THREE.Quaternion().setFromAxisAngle(over, s.lean));
    };
    /** Let the fist follow the forearm round the handle; where both are in line, it stays. */
    const follow = (elbow: THREE.Vector3, turn: number, lean: number): void => {
      if (!u || !palm) return;
      const f = grip.clone().sub(elbow).normalize(), x = f.dot(new THREE.Vector3().crossVectors(u, palm)), y = f.dot(palm), off = Math.atan2(sin(Math.atan2(y, x) - s.fist), cos(Math.atan2(y, x) - s.fist)), most = turn * (x * x + y * y);
      s.fist += max(-most, min(most, off)); const goal = max(-LEAN.most, min(LEAN.most, Math.asin(max(-1, min(1, f.dot(u)))) * LEAN.share)); s.lean += max(-lean, min(lean, goal - s.lean));
    };
    const a = s.upper * k, b = s.lower * k, want = wish.clone().setX(mirrored ? -wish.x : wish.x).applyQuaternion(about).applyQuaternion(torsoTurn).normalize();
    const solve = (swivel: number, guess: THREE.Quaternion) => {
      const wrist = grip.clone().sub(palmFromWrist.clone().applyQuaternion(guess)), way = wrist.clone().sub(from), d = way.length(), stretch = max(1, d / ((a + b) * .9992)); way.normalize();
      const A = a * stretch, B = b * stretch, near = max(d, Math.abs(A - B) * 1.02), along = (A * A - B * B + near * near) / (2 * near), out = sqrt(max(1e-8, A * A - along * along));
      // The circle the elbow may take, counted from where it was on the torso.
      const last = s.bend && !first ? s.bend.clone().applyQuaternion(torsoTurn) : down, zero = last.clone().addScaledVector(way, -last.dot(way)); if (zero.lengthSq() < .02) zero.addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(torsoTurn), .3).addScaledVector(way, -zero.dot(way)); zero.normalize();
      const side = new THREE.Vector3().crossVectors(way, zero), bend = zero.multiplyScalar(cos(swivel)).addScaledVector(side, sin(swivel));
      return { wrist, way, stretch, bend, elbow: from.clone().addScaledVector(way, along).addScaledVector(bend, out) };
    };
    /** Turn of the hand about the forearm, and the bend that is left for the wrist. */
    const judge = (at: ReturnType<typeof solve>, h: THREE.Quaternion) => {
      const hinge = new THREE.Vector3().crossVectors(at.bend, at.way), fore = new THREE.Quaternion().setFromRotationMatrix(frame(at.wrist.clone().sub(at.elbow), hinge).multiply(s.lowerRest));
      const axis = at.wrist.clone().sub(at.elbow).normalize(), rel = h.clone().multiply(fore.clone().invert()), turned = 2 * Math.atan2(axis.dot(new THREE.Vector3(rel.x, rel.y, rel.z)), rel.w), roll = Math.atan2(sin(turned), cos(turned));
      const swingOnly = new THREE.Quaternion().setFromAxisAngle(axis, -roll).multiply(rel), wrist = 2 * Math.acos(min(1, Math.abs(swingOnly.w)));
      return { hinge, fore, axis, roll, wrist };
    };
    const cost = (swivel: number): number => {
      const at = solve(swivel, hand), { roll, wrist } = judge(at, hand);
      return EASE.rollWeight * (max(0, Math.abs(roll) - EASE.roll) * 2 + roll * roll * .12) + EASE.wristWeight * max(0, wrist - EASE.wrist) + EASE.wish * at.bend.angleTo(want);
    };
    // The elbow slides along its circle to the easiest place, and the fist along the handle, never in a jump.
    let best = 0;
    if (first) for (let round = 0; round < 4; round++) { clench(); let least = Infinity; for (let i = 0; i < 36; i++) { const x = (i / 36 - .5) * 2 * Math.PI, c = cost(x); if (c < least) { least = c; best = x; } } follow(solve(best, hand).elbow, 9, 9); }
    clench();
    if (!first && since > 0) {
      const most = PACE.elbow * since; let step = most / 2, least = cost(best);
      for (let i = 0; i < EASE.steps; i++) { const up = best + step <= most ? cost(best + step) : Infinity, dn = best - step >= -most ? cost(best - step) : Infinity; if (up < least && up <= dn) { best += step; least = up; } else if (dn < least) { best -= step; least = dn; } else step /= 2; }
      follow(solve(best, hand).elbow, PACE.fist * since, PACE.lean * since); clench();
    }
    const at = solve(best, hand), { hinge, fore, axis, roll } = judge(at, hand), upperTurn = new THREE.Quaternion().setFromRotationMatrix(frame(at.elbow.clone().sub(from), hinge).multiply(s.upperRest));
    s.bend = at.bend.clone().applyQuaternion(still);
    // Half a turn either way is the same hand: the forearm rolls over to the other side, it does not jump.
    // An arm that is almost straight may swap the side of its hinge in one picture; the roll takes that up, so what is seen keeps turning evenly.
    if (first) s.roll = roll; else if (since > 0) {
      const now = s.shown.clone().premultiply(torsoTurn), rel = fore.clone().multiply(now.invert()), spun = 2 * Math.atan2(axis.dot(new THREE.Vector3(rel.x, rel.y, rel.z)), rel.w), stay = s.roll + Math.atan2(sin(-spun - s.roll), cos(-spun - s.roll));
      s.roll = stay + max(-PACE.roll * since, min(PACE.roll * since, roll - stay));
    }
    if (first || since > 0) s.shown.setFromAxisAngle(axis, s.roll).multiply(fore).premultiply(still);
    const rolled = (share: number) => fore.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(axis, s.roll * share));
    size.setScalar(k * at.stretch);
    bone(`arm${s.side}`).matrixWorld.compose(from, upperTurn, size); bone(`fore${s.side}`).matrixWorld.compose(at.elbow, rolled(TWIST.fore), size); bone(`twist${s.side}`).matrixWorld.compose(at.elbow, rolled(TWIST.twist), size);
    size.setScalar(k); bone(`hand${s.side}`).matrixWorld.compose(at.wrist, hand, size);
  }
  function controlledLeg(s: typeof sides[number], k: number): void {
    const from = s.hip.clone().sub(origin.hips!).applyMatrix4(bone('hips').matrixWorld), ankle = bone(`ankle${s.side}`).matrixWorld, to = s.ankle.clone().sub(origin[`ankle${s.side}`]!).applyMatrix4(ankle);
    const way = to.clone().sub(from), d = way.length(), a0 = s.thigh * k, b0 = s.shin * k, stretch = max(1, d / ((a0 + b0) * .9985)), a = a0 * stretch, b = b0 * stretch; way.normalize();
    const along = (a * a - b * b + d * d) / (2 * d), out = sqrt(max(1e-8, a * a - along * along)), out1 = new THREE.Vector3(Math.sign(s.hip.x) * .16, 0, 1).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(by.extractRotation(bone('hips').matrixWorld)));
    // The knee points between where the hips and the toes look.
    const toes = new THREE.Vector3().setFromMatrixColumn(ankle, 2).normalize(); toes.y = max(-.35, min(.35, toes.y));
    const bend = toes.multiplyScalar(.9).add(out1); bend.addScaledVector(way, -bend.dot(way)).normalize();
    const knee = from.clone().addScaledVector(way, along).addScaledVector(bend, out), hinge = new THREE.Vector3().crossVectors(way, bend).negate();
    const thighTurn = new THREE.Quaternion().setFromRotationMatrix(frame(knee.clone().sub(from), hinge).multiply(s.thighRest)), shinTurn = new THREE.Quaternion().setFromRotationMatrix(frame(to.clone().sub(knee), hinge).multiply(s.shinRest));
    size.setScalar(k * stretch); bone(`leg${s.side}`).matrixWorld.compose(from, thighTurn, size); bone(`knee${s.side}`).matrixWorld.compose(knee, shinTurn, size);
  }
  const halfTurn = new THREE.Quaternion(), otherTurn = new THREE.Quaternion(), joint3 = new THREE.Vector3();
  const facing = (name: typeof BONES[number], out: THREE.Quaternion) => out.setFromRotationMatrix(by.extractRotation(bone(name).matrixWorld));
  /** A bone in the joint of `b` with half of its turn against `a`. */
  function halfway(name: typeof BONES[number], a: typeof BONES[number], b: typeof BONES[number], k: number): void {
    facing(a, halfTurn).slerp(facing(b, otherTurn), .5); bone(name).matrixWorld.compose(joint3.copy(origin[name]!).applyMatrix4(wantedAt.multiplyMatrices(bone(b).matrixWorld, by.makeTranslation(-origin[b]!.x, -origin[b]!.y, -origin[b]!.z))), halfTurn, size.setScalar(k));
  }
  /** The helper bones follow from the solved ones. `since` < 0 draws the same picture again. */
  function helpers(k: number, since: number, toes: Controls['toes'] | null): void {
    halfway('spine', 'hips', 'torso', k); halfway('neck', 'torso', 'head', k);
    for (const s of sides) {
      // The shoulder swings with the arm but leaves its roll to the elbow's end.
      const arm = bone(`arm${s.side}`).matrixWorld, turn = facing(`arm${s.side}`, new THREE.Quaternion()), rel = facing(`clav${s.side}`, otherTurn).clone().invert().multiply(turn), full = 2 * Math.atan2(rel.x * s.out.x + rel.y * s.out.y + rel.z * s.out.z, rel.w), roll = Math.atan2(sin(full), cos(full));
      s.upRoll += since > 0 && since < 1 ? max(-PACE.roll * since, min(PACE.roll * since, roll - s.upRoll)) : since < 0 ? 0 : roll - s.upRoll;
      bone(`hum${s.side}`).matrixWorld.copy(arm); joint3.setFromMatrixPosition(arm); size.setFromMatrixScale(arm);
      halfway(`elbow${s.side}`, `hum${s.side}`, `fore${s.side}`, k); joint3.setFromMatrixPosition(bone(`hum${s.side}`).matrixWorld); size.setFromMatrixScale(bone(`hum${s.side}`).matrixWorld);
      arm.compose(joint3, turn.multiply(otherTurn.setFromAxisAngle(s.out, -s.upRoll * (1 - ROLL))), size);
      halfway(`groin${s.side}`, 'hips', `leg${s.side}`, k); halfway(`shank${s.side}`, `leg${s.side}`, `knee${s.side}`, k);
      const foot = bone(`ankle${s.side}`).matrixWorld, lift = toes ? toes[mirrored === (s.side === 'L') ? 'R' : 'L'] : 0;
      bone(`toe${s.side}`).matrixWorld.copy(foot).multiply(by.makeTranslation(0, -BALL.under, BALL.ahead)).multiply(wantedAt.makeRotationX(-lift));
    }
  }
  const turn1 = new THREE.Matrix4(), turnQ = new THREE.Quaternion(), FIRM = { loose: 0, curl: 0, spread: 0 };
  /** The fingers hang on the hand one after the other, each turned about its own knuckle. */
  function closeHands(c: Controls['fingers']): void {
    sides.forEach((s, n) => {
      const hand = bone(`hand${s.side}`).matrixWorld;
      wantedAt.copy(hand).multiply(by.makeTranslation(-s.W.x, -s.W.y, -s.W.z));
      if (!knuckles[n]!.length) for (const b of bones) if (b.name.startsWith('bone_finger') && b.name.endsWith(s.side)) b.matrixWorld.copy(hand);
      knuckles[n]!.forEach((k, i) => {
        const f = Math.floor(i / 3), j = i % 3; if (!j) turn1.copy(wantedAt);
        const close = s.holds ? -c.loose * (f ? FINGERS.loose[j]! * (f === 1 ? FINGERS.index : 1) : FINGERS.looseThumb[j]!) : c.curl * (f ? FINGERS.fist[j]! : FINGERS.thumb[j]!);
        turnQ.setFromAxisAngle(k.axis, close); if (!j && !s.holds && c.spread) turnQ.premultiply(otherTurn.setFromAxisAngle(k.out, c.spread * FINGERS.spread[f]! * (s.side === 'L' ? 1 : -1)));
        turn1.multiply(by.makeRotationFromQuaternion(turnQ).setPosition(k.place)); bone(k.name).matrixWorld.copy(turn1); turn1.multiply(by.makeTranslation(-k.place.x, -k.place.y, -k.place.z));
      });
    });
  }
  function drawControls(c: Controls): void {
    const k = root.matrixWorld.getMaxScaleOnAxis() * stature;
    for (const j of ['hips', 'torso', 'head'] as const) { bring(pivots[j], place(c[j], stature, wantedAt)); bone(j).matrixWorld.copy(wantedAt); }
    for (const side of ['R', 'L'] as const) { const j = jointOf('ankle', side) as 'ankleL' | 'ankleR'; bring(pivots[j]!, place(c.feet[side], stature, wantedAt)); bone(j).matrixWorld.copy(wantedAt); }
    bring(pivots.wrist, place(c.racket, 1, wantedAt));
    for (const s of sides) { controlledArm(s, k, s.holds ? c.elbows.R : c.elbows.L, c.free); controlledLeg(s, k); }
    helpers(k, c.since, c.toes); closeHands(c.fingers); c.since = -1;
  }
  // ----------------------------------------------------------------------------------------------------------------

  root.updateMatrixWorld = (force?: boolean): void => {
    THREE.Object3D.prototype.updateMatrixWorld.call(root, body.controls ? true : force);
    if (body.controls) { drawControls(body.controls); root.traverse(o => { if (o instanceof THREE.SkinnedMesh) o.bindMatrixInverse.copy(o.matrixWorld).invert(); }); return; }
    const feet = at(root), k = root.matrixWorld.getMaxScaleOnAxis();
    shrink.makeTranslation(feet.x, feet.y, feet.z).scale(new THREE.Vector3(stature, stature, stature)).multiply(new THREE.Matrix4().makeTranslation(-feet.x, -feet.y, -feet.z));
    for (const j of JOINTS) bone(j).matrixWorld.multiplyMatrices(shrink, pivots[j]!.matrixWorld);
    if (stature !== 1) for (const j of [...JOINTS, 'legL', 'legR', 'kneeL', 'kneeR'] as const) lower(pivots[j]!);
    for (const s of sides) { size.setScalar(k * stature); arm(s, k * stature); leg(s, k * stature); }
    helpers(k * stature, 1, null); closeHands(FIRM);
    // Their own matrices moved with the stature; the bones already say where the skin is.
    if (stature !== 1) root.traverse(o => { if (o instanceof THREE.SkinnedMesh) o.bindMatrixInverse.copy(o.matrixWorld).invert(); });
  };  return body;
}

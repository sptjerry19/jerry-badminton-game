import * as THREE from 'three';
import { athlete } from './Athlete';
import { RIG_JOINTS, type Pose, type RigJoint } from './Pose';

type BodyJoint = Exclude<RigJoint, 'root'>;
type Hinge = 'elbowL' | 'elbowR' | 'kneeL' | 'kneeR' | 'ankleL' | 'ankleR';
type JointMap<T> = Record<Exclude<BodyJoint, Hinge>, T> & Partial<Record<Hinge, T>>;

export interface JointDef {
  /** Pivot position, model coordinates (before scaling). */
  at: [number, number, number];
  /** Names of the top-level parts that move with this joint. */
  parts: RegExp;
  parent: RigJoint;
}

export interface RigDef {
  /**
   * The model's front is +Z (Blender export). The game's body frame is forward −z, right +x, up +y, and
   * `Pose` is expressed in it. The loader turns the model by π about Y (`faceForward`); `apply` then
   * conjugates every pose rotation/offset by that turn so callers never convert.
   */
  modelFacesPlusZ?: boolean;
  /** Optional name of the model's root node (pivots are added under it). */
  rootName?: string;
  joints: JointMap<JointDef>;
  /** The racket group, attached at the dominant wrist. */
  racket: string;
  /** Parts whose bounding box centre is the racket face. */
  racketFace: RegExp;
}

// Kai and Mai share part names and joint positions (model faces +Z, Y up, metres).
export const KAI_RIG_DEF: RigDef = {
  modelFacesPlusZ: true,
  rootName: undefined,
  racket: 'Racket',
  racketFace: /^(Strings|RacketFrame)$/,
  joints: {
    hips: { at: [0, 0.32, 0], parent: 'root', parts: /^(ShortsHip|ShortsStripe.*|ShortsLeg.*)$/ },
    torso: { at: [0, 0.4, 0], parent: 'hips', parts: /^(Torso|Collar|Emblem|Neck|Sleeve_.*)$/ },
    head: {
      at: [0, 0.62, 0],
      parent: 'torso',
      parts: /^(Head|Hair|Ahoge|Blush|Brow|Ear|EyeWhite|Iris|Pupil|Shine|Lash|Mouth|Nose)/,
    },
    armL: { at: [0.14, 0.53, 0], parent: 'torso', parts: /^(Arm|Wristband|Hand)_L$/ },
    armR: { at: [-0.14, 0.53, 0], parent: 'torso', parts: /^(Arm|Wristband|Hand)_R$/ },
    wrist: { at: [-0.197, 0.37, 0.03], parent: 'armR', parts: /^Racket$/ },
    legL: { at: [0.055, 0.32, 0], parent: 'hips', parts: /^(Leg|Sock|Shoe|Sole|ShoeStripe)_L$/ },
    legR: { at: [-0.055, 0.32, 0], parent: 'hips', parts: /^(Leg|Sock|Shoe|Sole|ShoeStripe)_R$/ },
  },
};

/** The articulated athlete grips the racket at the end of the forearm. */
export const ATHLETE_RIG_DEF: RigDef = {
  ...KAI_RIG_DEF,
  joints: {
    hips: { ...KAI_RIG_DEF.joints.hips, at: [0, athlete.hipY, 0] },
    torso: { ...KAI_RIG_DEF.joints.torso, at: [0, athlete.waistY, 0] },
    head: { ...KAI_RIG_DEF.joints.head, at: [0, athlete.neckY, 0] },
    armL: { ...KAI_RIG_DEF.joints.armL, at: [athlete.shoulderX, athlete.shoulderY, 0] },
    armR: { ...KAI_RIG_DEF.joints.armR, at: [-athlete.shoulderX, athlete.shoulderY, 0] },
    elbowL: { parent: 'armL', parts: /^Forearm_L$/, at: [athlete.elbowX, athlete.elbowY, athlete.elbowZ] },
    elbowR: { parent: 'armR', parts: /^Forearm_R$/, at: [-athlete.elbowX, athlete.elbowY, athlete.elbowZ] },
    wrist: { parent: 'elbowR', parts: /^Racket$/, at: [-athlete.wristX, athlete.wristY, athlete.wristZ] },
    legL: { parent: 'hips', parts: /^Leg_L$/, at: [athlete.hipX, athlete.hipY, 0] },
    legR: { parent: 'hips', parts: /^Leg_R$/, at: [-athlete.hipX, athlete.hipY, 0] },
    kneeL: { parent: 'legL', parts: /^Shin_L$/, at: [athlete.kneeX, athlete.kneeY, athlete.kneeZ] },
    kneeR: { parent: 'legR', parts: /^Shin_R$/, at: [-athlete.kneeX, athlete.kneeY, athlete.kneeZ] },
    ankleL: { parent: 'kneeL', parts: /^Shoe_L$/, at: [athlete.ankleX, athlete.ankleY, 0] },
    ankleR: { parent: 'kneeR', parts: /^Shoe_R$/, at: [-athlete.ankleX, athlete.ankleY, 0] },
  },
};

/** Wrap `model` in a group turned π about Y so a +Z-facing model faces −z (the game's front). */
export function faceForward(model: THREE.Object3D): THREE.Group {
  const holder = new THREE.Group();
  holder.name = 'faceForward';
  holder.rotation.y = Math.PI;
  holder.add(model);
  return holder;
}

const BODY_ORDER = RIG_JOINTS.filter(j => j !== 'root');
const opposite: Partial<Record<RigJoint, RigJoint>> = {
  armR: 'armL', armL: 'armR', elbowR: 'elbowL', elbowL: 'elbowR',
  legR: 'legL', legL: 'legR', kneeR: 'kneeL', kneeL: 'kneeR', ankleR: 'ankleL', ankleL: 'ankleR',
};

/**
 * Part-pivot rig: the model is a set of rigid parts with no skeleton, so parts are grouped under
 * pivot groups (hips → torso → head/arms, hips → legs) and posed by rotating the pivots.
 */
export class ChibiRig {
  readonly pivots = {} as JointMap<THREE.Object3D> & { root: THREE.Object3D };
  /** The anatomical shoulder used for contact and reach fitting. */
  get racketArm(): THREE.Object3D { return this.hand === 1 ? this.pivots.armR : this.pivots.armL; }
  /** Racket face centre in the racket shoulder's frame. */
  readonly racketFaceLocal = new THREE.Vector3();
  private readonly faceFromGrip = new THREE.Vector3();
  readonly racket: THREE.Object3D | null;
  private readonly baseRootPos: THREE.Vector3;
  private readonly baseRootScale: THREE.Vector3;
  private readonly flip: number; // −1 when the model is turned π about Y below the body frame

  constructor(model: THREE.Object3D, def: RigDef, readonly hand: 1 | -1 = 1) {
    const root = (def.rootName && model.getObjectByName(def.rootName)) || model;
    this.flip = def.modelFacesPlusZ ? -1 : 1;
    this.pivots.root = root;
    this.baseRootPos = root.position.clone();
    this.baseRootScale = root.scale.clone();
    model.updateMatrixWorld(true);

    // Collect first, regroup after: do not edit the tree while traversing it.
    const nodes: THREE.Object3D[] = [];
    model.traverse((o) => { if (o !== model && o !== root) nodes.push(o); });

    const test = (j: BodyJoint, o: THREE.Object3D) => def.joints[j]?.parts.test(o.name);
    const claimed = (o: THREE.Object3D) => BODY_ORDER.some((j) => test(j, o));

    // Pivots in the root's frame; each local position is relative to its parent pivot (identity rotations).
    for (const j of BODY_ORDER) {
      const d = def.joints[j];
      if (!d) continue;
      const pivot = new THREE.Group();
      pivot.name = `pivot_${j}`;
      const parent = this.pivots[d.parent]!;
      const parentAt = d.parent === 'root' ? [0, 0, 0] : def.joints[d.parent]!.at;
      pivot.position.set(d.at[0] - parentAt[0], d.at[1] - parentAt[1], d.at[2] - parentAt[2]);
      parent.add(pivot);
      this.pivots[j] = pivot;
    }
    model.updateMatrixWorld(true);

    // Only top-level matches move: children (Racket → Strings) ride along with their parent node.
    for (const n of nodes) {
      if (n.parent && claimed(n.parent)) continue;
      const j = BODY_ORDER.find((k) => test(k, n));
      if (j) this.pivots[j]!.attach(n);
    }
    this.racket = model.getObjectByName(def.racket) ?? null;
    if (hand === -1) {
      // Only reflect the racket geometry. Jersey lettering and asymmetric
      // character details keep their original orientation.
      const { wrist, elbowL, armL } = this.pivots;
      (elbowL ?? armL).add(wrist);
      wrist.position.x *= -1;
      if (this.racket) {
        this.racket.position.x *= -1;
        this.racket.quaternion.y *= -1;
        this.racket.quaternion.z *= -1;
        this.racket.scale.x *= -1;
      }
    }
    model.updateMatrixWorld(true);
    this.computeRacketFace(model, def);
  }

  private computeRacketFace(model: THREE.Object3D, def: RigDef): void {
    const box = new THREE.Box3();
    const parts: THREE.Object3D[] = [];
    model.traverse((o) => { if (def.racketFace.test(o.name)) parts.push(o); });
    for (const p of parts) box.expandByObject(p);
    const c = new THREE.Vector3();
    if (!box.isEmpty()) box.getCenter(c);
    else if (parts.length) { for (const p of parts) c.add(p.getWorldPosition(new THREE.Vector3())); c.divideScalar(parts.length); }
    else if (this.racket) this.racket.getWorldPosition(c);
    this.racketArm.updateMatrixWorld(true);
    this.faceFromGrip.copy(c);
    this.pivots.wrist.worldToLocal(this.faceFromGrip);
    this.racketFaceLocal.copy(this.racketArm.worldToLocal(c));
  }

  /**
   * The authored pose uses R for the racket side and L for the free side.
   * Convert to anatomical joints here. Positive pitch swings a hanging limb forward (−Z).
   */
  apply(pose: Pose): void {
    const f = this.flip, h = this.hand;
    for (const j of RIG_JOINTS) {
      const e = pose.rot[h === 1 ? j : opposite[j] ?? j];
      // Reflection across X negates yaw and roll, preserving flexion.
      this.pivots[j]?.rotation.set(e.x * f, e.y * h, e.z * f * h, e.order);
    }
    const wrist = this.pivots.wrist;
    this.racketFaceLocal.copy(this.faceFromGrip).applyQuaternion(wrist.quaternion).add(wrist.position);
    const elbow = h === 1 ? this.pivots.elbowR : this.pivots.elbowL;
    if (elbow) this.racketFaceLocal.applyQuaternion(elbow.quaternion).add(elbow.position);
    const root = this.pivots.root;
    const o = pose.rootOffset;
    root.position.set(this.baseRootPos.x + o.x * f * h, this.baseRootPos.y + o.y, this.baseRootPos.z + o.z * f);
    const xz = 1 / Math.sqrt(pose.squash);
    root.scale.set(this.baseRootScale.x * xz, this.baseRootScale.y * pose.squash, this.baseRootScale.z * xz);
  }

  /**
   * World position of the racket face. Refreshes the playing arm itself, so it is valid right after
   * `apply` inside the sim step. The outer character root (and the `faceForward` holder) must already
   * hold the SIM position/yaw (not the interpolated render one) when this is called.
   */
  racketFaceWorld(out: THREE.Vector3): THREE.Vector3 {
    this.racketArm.updateWorldMatrix(true, false);
    return out.copy(this.racketFaceLocal).applyMatrix4(this.racketArm.matrixWorld);
  }
}

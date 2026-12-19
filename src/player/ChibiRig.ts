import * as THREE from 'three';
import type { Pose, RigJoint } from './Pose';

type BodyJoint = Exclude<RigJoint, 'root'>;

export interface JointDef {
  /** Pivot position, model coordinates (before scaling). */
  at: [number, number, number];
  /** Names of the top-level parts that move with this joint. */
  parts: RegExp;
  parent: RigJoint;
}

export interface RigDef {
  /** Optional name of the model's root node (pivots are added under it). */
  rootName?: string;
  joints: Record<BodyJoint, JointDef>;
  /** The racket group (follows armR). */
  racket: string;
  /** Parts whose bounding box centre is the racket face. */
  racketFace: RegExp;
}

// Kai and Mai share part names and joint positions (model faces +Z, Y up, metres).
export const KAI_RIG_DEF: RigDef = {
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
    armR: { at: [-0.14, 0.53, 0], parent: 'torso', parts: /^(Arm|Wristband|Hand)_R$|^Racket$/ },
    legL: { at: [0.055, 0.32, 0], parent: 'hips', parts: /^(Leg|Sock|Shoe|Sole|ShoeStripe)_L$/ },
    legR: { at: [-0.055, 0.32, 0], parent: 'hips', parts: /^(Leg|Sock|Shoe|Sole|ShoeStripe)_R$/ },
  },
};

const BODY_ORDER: BodyJoint[] = ['hips', 'torso', 'head', 'armL', 'armR', 'legL', 'legR'];

/**
 * Part-pivot rig: the model is a set of rigid parts with no skeleton, so parts are grouped under
 * pivot groups (hips → torso → head/arms, hips → legs) and posed by rotating the pivots.
 */
export class ChibiRig {
  readonly pivots = {} as Record<RigJoint, THREE.Object3D>;
  /** Racket face centre in the `armR` pivot's frame. */
  readonly racketFaceLocal = new THREE.Vector3();
  readonly racket: THREE.Object3D | null;
  private readonly baseRootPos: THREE.Vector3;
  private readonly baseRootScale: THREE.Vector3;

  constructor(model: THREE.Object3D, def: RigDef) {
    const root = (def.rootName && model.getObjectByName(def.rootName)) || model;
    this.pivots.root = root;
    this.baseRootPos = root.position.clone();
    this.baseRootScale = root.scale.clone();
    model.updateMatrixWorld(true);

    // Collect first, regroup after: do not edit the tree while traversing it.
    const nodes: THREE.Object3D[] = [];
    model.traverse((o) => { if (o !== model && o !== root) nodes.push(o); });

    const test = (j: BodyJoint, o: THREE.Object3D) => def.joints[j].parts.test(o.name);
    const claimed = (o: THREE.Object3D) => BODY_ORDER.some((j) => test(j, o));

    // Pivots in the root's frame; each local position is relative to its parent pivot (identity rotations).
    for (const j of BODY_ORDER) {
      const d = def.joints[j];
      const pivot = new THREE.Group();
      pivot.name = `pivot_${j}`;
      const parent = this.pivots[d.parent];
      const parentAt = d.parent === 'root' ? [0, 0, 0] : def.joints[d.parent as BodyJoint].at;
      pivot.position.set(d.at[0] - parentAt[0], d.at[1] - parentAt[1], d.at[2] - parentAt[2]);
      parent.add(pivot);
      this.pivots[j] = pivot;
    }
    model.updateMatrixWorld(true);

    // Only top-level matches move: children (Racket → Strings) ride along with their parent node.
    for (const n of nodes) {
      if (n.parent && claimed(n.parent)) continue;
      const j = BODY_ORDER.find((k) => test(k, n));
      if (j) this.pivots[j].attach(n);
    }
    model.updateMatrixWorld(true);

    this.racket = model.getObjectByName(def.racket) ?? null;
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
    this.pivots.armR.updateMatrixWorld(true);
    this.racketFaceLocal.copy(this.pivots.armR.worldToLocal(c));
  }

  apply(pose: Pose): void {
    for (const j of Object.keys(this.pivots) as RigJoint[]) {
      const e = pose.rot[j];
      this.pivots[j].rotation.set(e.x, e.y, e.z, e.order);
    }
    const root = this.pivots.root;
    root.position.copy(this.baseRootPos).add(pose.rootOffset);
    const xz = 1 / Math.sqrt(pose.squash);
    root.scale.set(this.baseRootScale.x * xz, this.baseRootScale.y * pose.squash, this.baseRootScale.z * xz);
  }

  /** Needs `updateMatrixWorld` on the pivot chain first. */
  racketFaceWorld(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.racketFaceLocal).applyMatrix4(this.pivots.armR.matrixWorld);
  }
}

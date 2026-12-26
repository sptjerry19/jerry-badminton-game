import * as THREE from 'three';
import { athlete } from './Athlete';
import type { ChibiRig } from './ChibiRig';

/** How a character's visible body differs from the shared one. The model file carries it as `stature`. */
export interface Stature {
  /** Size of the visible body; 1 is the shared height. */
  readonly scale: number;
  /** Extra shoulder width and height, in model metres, for a broader body. */
  readonly shoulderOut: number;
  readonly shoulderUp: number;
}

/** World matrix that turns the segment `from`→`to` onto `newFrom`→`newTo`, stretching it evenly to fit. */
function carry(from: THREE.Vector3, to: THREE.Vector3, newFrom: THREE.Vector3, newTo: THREE.Vector3): THREE.Matrix4 {
  const a = to.clone().sub(from), b = newTo.clone().sub(newFrom), size = b.length() / a.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize());
  return new THREE.Matrix4().compose(newFrom, turn, new THREE.Vector3(size, size, size))
    .multiply(new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z));
}

/**
 * Draw a character shorter than the skeleton that plays for it.
 *
 * Only the world matrices that a render uses are changed, after three.js has updated them. The joints, the racket
 * and both hands stay where the simulation puts them, so reach, contact and online play are the same for everyone;
 * the arms bend or stretch a little to keep hold of the racket.
 */
export function applyStature(root: THREE.Group, rig: ChibiRig, stature: Stature): void {
  const { pivots } = rig, joints = new Set<THREE.Object3D>(Object.values(pivots));
  const move = (joint: THREE.Object3D, by: THREE.Matrix4): void => {
    const walk = (node: THREE.Object3D): void => {
      for (const child of node.children) if (!joints.has(child)) { child.matrixWorld.premultiply(by); walk(child); }
    };
    walk(joint);
  };
  const place = (node: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(node.matrixWorld);
  const shrink = new THREE.Matrix4();
  const arm = (side: 1 | -1): void => {
    const upper = side === 1 ? pivots.armL : pivots.armR, lower = side === 1 ? pivots.elbowL : pivots.elbowR;
    if (!lower) return;
    const shoulder = place(upper), elbow = place(lower);
    const hand = new THREE.Vector3(side * (athlete.wristX - athlete.elbowX), athlete.wristY - athlete.elbowY, athlete.wristZ - athlete.elbowZ)
      .applyMatrix4(lower.matrixWorld);
    const from = upper.position.clone().add(new THREE.Vector3(side * stature.shoulderOut, stature.shoulderUp, 0))
      .applyMatrix4(pivots.torso.matrixWorld).applyMatrix4(shrink);
    // Two bones from the new shoulder to the old hand, bent the way the arm already bends.
    let a = elbow.distanceTo(shoulder), b = hand.distanceTo(elbow);
    const way = hand.clone().sub(from), reach = Math.max(way.length(), Math.abs(a - b) * 1.05);
    const stretch = Math.max(1, reach / ((a + b) * .995));
    a *= stretch; b *= stretch;
    way.normalize();
    const along = (a * a - b * b + reach * reach) / (2 * reach), out = Math.sqrt(Math.max(0, a * a - along * along));
    const bend = elbow.clone().sub(from);
    bend.addScaledVector(way, -bend.dot(way));
    if (bend.lengthSq() < 1e-10) bend.set(way.y, -way.x, 0);
    const middle = from.clone().addScaledVector(way, along).addScaledVector(bend.normalize(), out);
    move(upper, carry(shoulder, elbow, from, middle));
    move(lower, carry(hand, elbow, hand, middle));
  };
  root.updateMatrixWorld = (force?: boolean): void => {
    THREE.Object3D.prototype.updateMatrixWorld.call(root, force);
    const k = stature.scale, feet = place(root);
    shrink.makeTranslation(feet.x, feet.y, feet.z).scale(new THREE.Vector3(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-feet.x, -feet.y, -feet.z));
    arm(1); arm(-1);
    for (const joint of ['hips', 'torso', 'head', 'legL', 'legR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'] as const)
      if (pivots[joint]) move(pivots[joint]!, shrink);
  };
}

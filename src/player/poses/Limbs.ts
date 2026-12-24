import { Quaternion, Vector3 } from 'three';
import { athlete as a } from '../Athlete';
import type { Pose } from '../Pose';

const xAxis = new Vector3(1, 0, 0);
const armAxis = new Vector3(a.shoulderX - a.wristX, a.shoulderY - a.wristY, a.wristZ).normalize();
const q = new Quaternion(), hinge = new Quaternion(), roll = new Quaternion();

/** The source arm points from shoulder to palm. Split its pitch between
 * upper arm and forearm without rotating the racket face along with it. */
export function bendArms(p: Pose, left: number, right: number, elbowOut = 0): Pose {
  const r = p.rot;
  function bend(arm: typeof r.armL, radians: number) {
    // The forearm accounts for about 46% of the reach.
    q.setFromEuler(arm);
    if (arm === r.armR && elbowOut) q.multiply(roll.setFromAxisAngle(armAxis, elbowOut));
    q.multiply(hinge.setFromAxisAngle(xAxis, -.46 * radians));
    arm.setFromQuaternion(q, arm.order);
  }
  bend(r.armL, left);
  bend(r.armR, right);
  r.elbowL.x = left;
  r.elbowR.x = right;
  // Open the elbow away from the head during overhead preparation. Undo
  // the shoulder roll at the grip before cancelling the forearm pitch.
  if (elbowOut) r.wrist.setFromQuaternion(q.setFromEuler(r.wrist).premultiply(roll.invert()));
  r.wrist.x -= .54 * right;
  return p;
}

// The rest mesh already has a slight knee bend and a wider ankle than hip.
function segments(sign: number) {
  const thigh = new Vector3(sign*(a.kneeX-a.hipX), a.kneeY-a.hipY, -a.kneeZ);
  const shin = new Vector3(sign*(a.ankleX-a.kneeX), a.ankleY-a.kneeY, a.kneeZ);
  return { upper: thigh.length(), lower: shin.length(), thigh: thigh.normalize(), shin: shin.normalize() };
}
const limbs = { L: segments(-1), R: segments(1) };
const target = new Vector3(), pole = new Vector3(), knee = new Vector3(), calf = new Vector3();
const thighQ = new Quaternion(), shinQ = new Quaternion();

/** Two-link leg IK in model metres. Forward points towards the net (-Z).
 * Solve both segments then cancel their rotation at the planted shoe. */
export function plantLeg(p: Pose, side: 'L' | 'R', forward: number, lateral: number, lift = 0, toe = 0,
  hipHeight = a.hipY + p.rootOffset.y / p.squash, kneeOut = .12) {
  const { upper, lower, thigh, shin } = limbs[side];
  const sign = side === 'L' ? -1 : 1;
  target.set(lateral, a.ankleY + lift / p.squash - hipHeight, -forward);
  const distance = Math.min(upper + lower - .0001, target.length());
  target.normalize();
  // Knees point forwards and slightly outwards, including during side steps.
  pole.set(sign * kneeOut, 0, -1);
  pole.addScaledVector(target, -pole.dot(target)).normalize();
  const along = (upper*upper - lower*lower + distance*distance) / (2*distance);
  const height = Math.sqrt(Math.max(0, upper*upper - along*along));
  knee.copy(target).multiplyScalar(along).addScaledVector(pole, height);
  calf.copy(target).multiplyScalar(distance).sub(knee);
  thighQ.setFromUnitVectors(thigh, knee.normalize());
  shinQ.setFromUnitVectors(shin, calf.normalize());
  p.rot[`leg${side}`].setFromQuaternion(thighQ);
  p.rot[`knee${side}`].setFromQuaternion(q.copy(thighQ).invert().multiply(shinQ));
  p.rot[`ankle${side}`].setFromQuaternion(q.copy(shinQ).invert().multiply(hinge.setFromAxisAngle(xAxis, toe)));
}

/** Weight shift for a stroke from rest. Leading foot steps out for low returns. */
export function stance(p: Pose, lead: number, spread: number, drop: number) {
  p.rootOffset.y = -drop;
  plantLeg(p, 'R', lead, spread);
  plantLeg(p, 'L', -.8 * lead, -spread);
}

import { Vector3 } from 'three';
import type { CameraController } from '../camera/CameraController';

const away = new Vector3();
/** Kick the camera away from the strike, even for a coincident camera/contact. */
export function cameraImpulse(camera: Pick<CameraController, 'position' | 'addImpulse'>, contact: Vector3, magnitude: number): void {
  away.copy(camera.position).sub(contact);
  if (away.lengthSq() < 1e-9) away.set(0, 1, 0);
  camera.addImpulse(away.normalize(), magnitude);
}

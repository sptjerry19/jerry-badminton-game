import * as THREE from 'three';
import { config } from '../game/GameConfig';
import { clamp, damp, wrapAngle } from '../core/math';
import { HALL } from '../court/CourtGeometry';

/** Pure pose: yaw 0 looks toward -z; positive pitch looks up. Camera sits `distance` behind the pivot. */
export function cameraPose(
  yaw: number, pitch: number, pivot: THREE.Vector3, distance: number, outPos: THREE.Vector3, outForward: THREE.Vector3,
): void {
  const cp = Math.cos(pitch);
  outForward.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
  outPos.copy(pivot).addScaledVector(outForward, -distance);
}

const WALL_MARGIN = 0.4;
const _fwd = new THREE.Vector3(), _pos = new THREE.Vector3();

export class CameraController {
  yaw = 0;
  pitch = 0.15;
  private aimLevel: -1 | 0 | 1 = 0;
  distance = config.camera.distance;
  readonly position = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3(0, 0, -1);
  private pivot = new THREE.Vector3();
  private havePivot = false;
  private fov = config.camera.fov;
  private impulse = new THREE.Vector3();
  private impulseVel = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera) {}

  /** Raw mouse delta applied immediately: no smoothing, so aim has zero added latency. */
  applyMouse(dx: number, dy: number, wheel: number): void {
    const c = config.camera;
    const sy = c.invertY ? -1 : 1;
    this.yaw = wrapAngle(this.yaw - dx * c.sensitivity);
    this.pitch = clamp(this.pitch - dy * c.sensitivity * sy, c.pitchMin, c.pitchMax);
    if (wheel) this.distance = clamp(this.distance + wheel * 0.4, c.minDistance, c.maxDistance);
  }

  /** Selected vertical aim relative to the camera's court-tracking pitch. */
  get aimHeight(): -1 | 0 | 1 { return this.aimLevel; }

  /** Move one step between low, automatic and high without changing the tracked court point. */
  adjustAimHeight(delta: -1 | 1): void {
    this.aimLevel = clamp(this.aimLevel + delta, -1, 1) as -1 | 0 | 1;
  }

  /** Next height for one button: automatic, high, low. */
  cycleAimHeight(): void { this.aimLevel = this.aimLevel === 0 ? 1 : this.aimLevel === 1 ? -1 : 0; }

  /** Restore automatic vertical aim for a new match or training session. */
  resetAimHeight(): void { this.aimLevel = 0; }

  addImpulse(dir: THREE.Vector3, magnitude: number): void { this.impulseVel.addScaledVector(dir, magnitude * 40); }

  /** Camera pose from the CURRENT yaw/pitch/pivot/distance (no impulse), hall-clamped. For aiming in the sim. */
  poseNow(outPos: THREE.Vector3, outFwd: THREE.Vector3): void {
    const c = config.camera;
    const viewPitch = clamp(this.pitch + this.aimLevel * c.aimHeightPitchStep, c.pitchMin, c.pitchMax);
    cameraPose(this.yaw, viewPitch, this.pivot, this.distance, outPos, outFwd);
    this.clampToHall(outPos);
  }

  private clampToHall(p: THREE.Vector3): void {
    p.x = clamp(p.x, HALL.minX + WALL_MARGIN, HALL.maxX - WALL_MARGIN);
    p.z = clamp(p.z, HALL.minZ + WALL_MARGIN, HALL.maxZ - WALL_MARGIN);
    p.y = clamp(p.y, config.camera.minHeight, HALL.ceilingY - WALL_MARGIN);
  }

  /** How far a hit or a landing shakes the picture now; for views that do not follow the player. */
  get offset(): Readonly<THREE.Vector3> { return this.impulse; }

  /** Unit view direction (after the last update). */
  forward(out: THREE.Vector3): THREE.Vector3 { return out.copy(this.fwd); }

  update(frameDt: number, pivotTarget: THREE.Vector3, o: { sprinting: boolean }): void {
    const c = config.camera;
    if (!this.havePivot) { this.pivot.copy(pivotTarget); this.havePivot = true; }
    else {
      this.pivot.x = damp(this.pivot.x, pivotTarget.x, 25, frameDt);
      this.pivot.z = damp(this.pivot.z, pivotTarget.z, 25, frameDt);
      this.pivot.y = damp(this.pivot.y, pivotTarget.y, 10, frameDt);
    }
    this.poseNow(_pos, _fwd);

    // Damped spring for hit/landing impulses (visual only).
    const k = 220, d = 22;
    this.impulseVel.addScaledVector(this.impulse, -k * frameDt).multiplyScalar(Math.max(0, 1 - d * frameDt));
    this.impulse.addScaledVector(this.impulseVel, frameDt);
    _pos.add(this.impulse);

    this.clampToHall(_pos);

    this.fov = damp(this.fov, c.fov + (o.sprinting ? c.sprintFovBoost : 0), 8, frameDt);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    this.position.copy(_pos);
    this.fwd.copy(_fwd);
    this.camera.position.copy(_pos);
    this.camera.lookAt(_pos.x + _fwd.x, _pos.y + _fwd.y, _pos.z + _fwd.z);
  }
}

import * as THREE from 'three';
import { config } from '../game/GameConfig';
import type { Side } from '../game/types';
import { COURT, inSingles } from '../court/CourtGeometry';
import { other } from '../game/types';
import { clamp } from '../core/math';

/**
 * Floor aim point of a camera ray. The ray's floor hit is used when it lies within aimMaxDist (planar);
 * otherwise the point aimMaxDist ahead along the ray's yaw. A point on the player's own half, or closer
 * than aimNetMargin to the net, is moved to z = ∓aimNetMargin (x kept). Always finite.
 */
export function computeAimPoint(camPos: THREE.Vector3, camDir: THREE.Vector3, side: Side, out: THREE.Vector3): THREE.Vector3 {
  const c = config.camera;
  const hLen = Math.hypot(camDir.x, camDir.z);
  let hx = 0, hz = -1; // fallback yaw 0 when looking straight up/down
  if (hLen > 1e-6) { hx = camDir.x / hLen; hz = camDir.z / hLen; }
  let x: number, z: number;
  let hit = false;
  if (camDir.y < -1e-6) {
    const t = -camPos.y / camDir.y; // ray parameter at y = 0
    const planar = t * hLen;
    if (t >= 0 && planar <= c.aimMaxDist) { x = camPos.x + camDir.x * t; z = camPos.z + camDir.z * t; hit = true; }
  }
  if (!hit) { x = camPos.x + hx * c.aimMaxDist; z = camPos.z + hz * c.aimMaxDist; }
  x = x!; z = z!;
  if (!Number.isFinite(x)) x = 0;
  const m = c.aimNetMargin;
  if (side === 'near') { if (!Number.isFinite(z) || z > -m) z = -m; }
  else if (!Number.isFinite(z) || z < m) z = m;
  return out.set(x, 0, z);
}

/** Is the aim point inside the opponent's singles court (ring green) or not (red)? */
export function aimIsValid(point: THREE.Vector3, side: Side): boolean {
  return inSingles(point.x, point.z, other(side));
}

/** Mouse deltas select a point directly on the far court; doubles passes its wider half width. */
export function moveCourtAim(point: THREE.Vector3, dx: number, dy: number, invertY = false, w: number = COURT.singlesHalfWidth): void {
  shiftCourtAim(point, Number.isFinite(dx) ? dx * 0.016 : 0, Number.isFinite(dy) ? dy * 0.022 : 0, invertY, w);
}
/** Move the near player's aim by metres on the floor, `z` towards the net, and keep it on the opponent's court. */
export function shiftCourtAim(point: THREE.Vector3, x: number, z: number, invertY = false, w: number = COURT.singlesHalfWidth): void {
  point.set(clamp(point.x + x, -w, w), 0, clamp(point.z + (invertY ? -z : z), -COURT.halfLength, -config.camera.aimNetMargin));
}

const GREEN = 0x3ddc84, RED = 0xff4d4d, LIME = 0xd8ff3e, EDGE = 0x06203f;

/** Flat ring on the floor marking where the shot will land. */
export class AimRing {
  readonly root = new THREE.Group();
  private ring: THREE.Mesh;
  private dot: THREE.Mesh;
  private mat = new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.9, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, depthTest: false });

  /** Dark rim that lifts the ring off a green court seen from afar. */
  private edge = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.5, 40), new THREE.MeshBasicMaterial({ color: EDGE, transparent: true, opacity: 0.75, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, depthTest: false }));
  private bold = false;

  constructor(scene: THREE.Scene) {
    this.edge.rotation.x = -Math.PI / 2; this.edge.position.y = 0.028; this.edge.renderOrder = 19; this.edge.visible = false; this.root.add(this.edge);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 40), this.mat);
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.10, 20), this.mat);
    for (const m of [this.ring, this.dot]) { m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.renderOrder = 20; this.root.add(m); }
    scene.add(this.root);
  }

  update(point: THREE.Vector3, valid: boolean): void {
    this.root.position.set(point.x, 0, point.z);
    this.mat.color.setHex(valid ? this.bold ? LIME : GREEN : RED);
  }

  /** Larger, brighter and rimmed, for the high camera. */
  setBold(on: boolean): void {
    if (on === this.bold) return;
    this.bold = this.edge.visible = on; this.root.scale.setScalar(on ? config.camera.high.ringScale : 1);
  }

  setVisible(v: boolean): void { this.root.visible = v; }
}

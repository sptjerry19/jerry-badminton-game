import * as THREE from 'three';
import { config } from '../game/GameConfig';

export interface DebugCapsule { a: THREE.Vector3; b: THREE.Vector3; radius: number }
/** Render non-colliding debug meshes for the active racket, bodies and path. */
export class HitboxDebugView {
  private readonly group = new THREE.Group();
  private readonly face = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffcc22, wireframe: true }));
  private readonly bodyMaterial = new THREE.MeshBasicMaterial({ color: 0x44ddff, wireframe: true });
  private readonly path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xcc77ff }));
  private readonly bodies: THREE.Mesh[] = [];
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly delta = new THREE.Vector3();

  /** Add an initially hidden overlay to the game scene. */
  constructor(scene: THREE.Scene) { this.group.visible = false; this.group.add(this.face, this.path); scene.add(this.group); }

  /** Toggle all debug meshes together. */
  setVisible(on: boolean): void { this.group.visible = on; }

  /** Rebuild the debug snapshot on demand while visible. */
  update(face: THREE.Vector3 | null, capsules: readonly DebugCapsule[], path: readonly THREE.Vector3[] = []): void {
    if (!this.group.visible) return;
    this.face.visible = face !== null;
    if (face) { this.face.position.copy(face); this.face.scale.setScalar(config.swing.hitRadius); }
    capsules.forEach(({ a, b, radius }, i) => {
      const distance = this.delta.subVectors(b, a).length();
      let mesh = this.bodies[i];
      if (!mesh) {
        mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, distance, 4, 8), this.bodyMaterial);
        mesh.userData.shape = [radius, distance]; this.bodies.push(mesh); this.group.add(mesh);
      }
      const old = mesh.userData.shape as number[];
      if (old[0] !== radius || Math.abs(old[1] - distance) > 0.001) {
        mesh.geometry.dispose(); mesh.geometry = new THREE.CapsuleGeometry(radius, distance, 4, 8);
        mesh.userData.shape = [radius, distance];
      }
      mesh.visible = true; mesh.position.copy(a).lerp(b, 0.5);
      if (distance > 0) mesh.quaternion.setFromUnitVectors(this.up, this.delta.divideScalar(distance));
      else mesh.quaternion.identity();
    });
    for (let i = capsules.length; i < this.bodies.length; i++) this.bodies[i].visible = false;
    this.path.geometry.dispose();
    this.path.geometry = new THREE.BufferGeometry().setFromPoints([...path]);
  }

  /** Remove debug objects and free their GPU resources. */
  dispose(): void {
    this.group.removeFromParent(); this.face.geometry.dispose(); this.face.material.dispose();
    for (const mesh of this.bodies) mesh.geometry.dispose();
    this.bodyMaterial.dispose(); this.path.geometry.dispose(); this.path.material.dispose();
  }
}

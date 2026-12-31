import * as THREE from 'three';
import { GLTFLoader } from '../core/GltfLoader';
import { config } from '../game/GameConfig';
import type { ShuttleController } from './ShuttleController';

const SKIRT_DIAMETER = 0.068;

/** Shuttlecock model. Model +y = skirt, −y = cork; the controller's orientation puts the cork along the velocity. */
export class ShuttleView {
  readonly root = new THREE.Group();
  private model = new THREE.Group();

  constructor(private shuttle: ShuttleController, url = `${import.meta.env.BASE_URL}models/shuttle.glb`) {
    this.root.name = 'shuttle';
    this.root.add(this.model);
    this.model.add(this.placeholder());
    new GLTFLoader().load(url, (gltf) => this.setModel(gltf.scene), undefined, (e) => console.error('shuttle.glb', e));
  }

  /** Simple cork + cone stand-in until the glb arrives. */
  private placeholder(): THREE.Object3D {
    const g = new THREE.Group();
    const cork = new THREE.Mesh(new THREE.SphereGeometry(config.shuttle.corkRadius * 1.3, 12, 8), new THREE.MeshStandardMaterial({ color: 0xf2e6c9 }));
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(SKIRT_DIAMETER / 2, 0.06, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    skirt.position.y = 0.03; g.add(cork, skirt);
    return g;
  }

  private setModel(scene: THREE.Object3D): void {
    this.model.clear();
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const k = SKIRT_DIAMETER / Math.max(size.x, size.z);
    scene.scale.setScalar(k);
    const c = box.getCenter(new THREE.Vector3());
    scene.position.set(-c.x * k, -(box.min.y + config.shuttle.corkRadius / k) * k, -c.z * k); // cork tip centre ≈ origin (position = cork centre)
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.castShadow = true;
        const mat = m.material as THREE.Material & { side?: THREE.Side };
        if (mat) mat.side = THREE.DoubleSide;
        // Light passes through feathers, so they are bright from the shaded side too. This also keeps the shuttle clear of any background.
        if (mat instanceof THREE.MeshStandardMaterial) { mat.emissive.set(0xffffff); mat.emissiveMap = mat.map; mat.emissiveIntensity = .7; }
      }
    });
    this.model.add(scene);
  }

  sync(alpha: number): void {
    this.shuttle.renderPosition(alpha, this.root.position);
    this.root.quaternion.copy(this.shuttle.orientation);
  }
}

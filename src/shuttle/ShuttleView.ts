import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { config } from '../game/GameConfig';
import { addOutline } from '../court/ToonMaterials';
import type { ShuttleController } from './ShuttleController';

const SKIRT_DIAMETER = 0.068;
const OUTLINE = 0.0015;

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
    const cork = new THREE.Mesh(new THREE.SphereGeometry(config.shuttle.corkRadius * 1.3, 12, 8), new THREE.MeshToonMaterial({ color: 0xf2e6c9 }));
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(SKIRT_DIAMETER / 2, 0.06, 14, 1, true), new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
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
      }
    });
    this.model.add(scene);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    const inv = OUTLINE / k; // outline thickness is in the mesh's local units
    for (const m of meshes) addOutline(m, inv);
  }

  sync(alpha: number): void {
    this.shuttle.renderPosition(alpha, this.root.position);
    this.root.quaternion.copy(this.shuttle.orientation);
  }
}

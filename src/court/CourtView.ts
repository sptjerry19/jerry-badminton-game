import * as THREE from 'three';
import { HALL } from './CourtGeometry';
import { courtMatTexture, woodTexture } from './CourtTextures';

export const MAT = { width: 8.2, length: 15.0 };

/** Wood hall floor plus the green mat with painted lines. */
export function buildCourt(): THREE.Group {
  const g = new THREE.Group();
  const fw = HALL.maxX - HALL.minX, fl = HALL.maxZ - HALL.minZ;

  const wood = woodTexture();
  wood.repeat.set(fw / 1.92, fl / 1.92);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(fw, fl),
    new THREE.MeshStandardMaterial({ map: wood, roughness: 0.45 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  g.add(floor);

  const mat = new THREE.Mesh(new THREE.PlaneGeometry(MAT.width, MAT.length),
    new THREE.MeshStandardMaterial({ map: courtMatTexture(MAT.width, MAT.length), roughness: 0.8 }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = 0.004;
  mat.receiveShadow = true;
  g.add(mat);
  return g;
}

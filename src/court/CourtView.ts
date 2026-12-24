import * as THREE from 'three';
import { courtMatTexture, clayTexture } from './CourtTextures';

export const MAT = { width: 7.2, length: 15 };

function surface(w: number, l: number, y: number, map: THREE.Texture): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l),
    new THREE.MeshStandardMaterial({ map, roughness: .94 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildPlayableMat(): THREE.Mesh {
  return surface(MAT.width, MAT.length, .004, courtMatTexture(MAT.width, MAT.length));
}

/** Paving around the mat; `base` is its colour and `leafy` adds leaves and tree shadows. */
export function buildOutdoorApron(base?: string, leafy?: boolean): THREE.Mesh { return surface(20, 27.2, 0, clayTexture(base, leafy)); }

/** Outdoor sprung surface surrounded by warm red paving. */
export function buildCourt(): THREE.Group {
  return new THREE.Group().add(buildOutdoorApron(), buildPlayableMat());
}
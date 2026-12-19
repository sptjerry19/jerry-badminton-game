import * as THREE from 'three';

let gradient: THREE.DataTexture | null = null;

/** Shared 3-step lighting ramp. */
export function toonGradient(): THREE.DataTexture {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

export function toonMaterial(color: THREE.ColorRepresentation): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
}

/** Inverted-hull outline: back-faces of a scaled-out copy, child of `mesh`. */
export function addOutline(mesh: THREE.Mesh, thickness: number): THREE.Mesh {
  const geo = mesh.geometry;
  geo.computeBoundingSphere();
  const r = geo.boundingSphere?.radius || 1;
  const hull = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide }));
  hull.scale.setScalar(1 + thickness / r);
  hull.name = 'outline';
  mesh.add(hull);
  return hull;
}

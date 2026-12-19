import * as THREE from 'three';

export function buildLighting(): { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight } {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xb9a98a, 1.25);
  const sun = new THREE.DirectionalLight(0xfff6e6, 2.2);
  sun.position.set(4, 14, 5);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  c.left = -7; c.right = 7; c.top = 10; c.bottom = -10; c.near = 2; c.far = 40;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  return { sun, hemi };
}

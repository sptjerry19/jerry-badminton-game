import * as THREE from 'three';

export function buildLighting(style: 'jerry-outdoor' | 'training-center' | 'professional-arena' = 'jerry-outdoor'): { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight } {
  const hemi = new THREE.HemisphereLight(0xe2f2ff, 0xffd8b0, 1.37);
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.15);
  sun.position.set(10, 16, 7);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  c.left = -11; c.right = 11; c.top = 11; c.bottom = -11; c.near = 2; c.far = 40;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.012;
  if (style === 'training-center') { sun.color.set(0xf2f5ff); sun.intensity = 1.65; sun.position.set(2, 10.5, 2); }
  if (style === 'professional-arena') { sun.color.set(0xdde6ff); sun.intensity = 3.2; sun.position.set(-5, 11, -3); hemi.intensity = .65; }
  return { sun, hemi };
}

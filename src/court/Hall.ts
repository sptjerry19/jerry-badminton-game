import * as THREE from 'three';
import { HALL } from './CourtGeometry';

const STAND_INNER_X = 5.6;
const STEPS = 3, STEP_DEPTH = 1.1, STEP_H = 0.5;

function standSide(g: THREE.Group, side: 1 | -1): void {
  const len = HALL.maxZ - HALL.minZ - 2;
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8d97a3, roughness: 0.9 });
  const crowdSpots: THREE.Vector3[] = [];
  for (let i = 0; i < STEPS; i++) {
    const h = STEP_H * (i + 1);
    const x = side * (STAND_INNER_X + STEP_DEPTH * (i + 0.5));
    const step = new THREE.Mesh(new THREE.BoxGeometry(STEP_DEPTH, h, len), concrete);
    step.position.set(x, h / 2, 0);
    step.receiveShadow = true;
    g.add(step);
    for (let z = -len / 2 + 0.6; z <= len / 2 - 0.6; z += 0.75) {
      // deterministic thinning so the crowd isn't a perfect grid
      if (((Math.round(z * 10) * 7 + i * 13 + (side > 0 ? 3 : 0)) % 9) === 0) continue;
      crowdSpots.push(new THREE.Vector3(x + side * 0.1, h, z));
    }
  }
  const n = crowdSpots.length;
  const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.35, 3, 8),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
  const palette = [0xe8505b, 0x4a90d9, 0xf5c542, 0xffffff, 0x7bc67e, 0xf08a3c, 0x9b6bd6];
  const skins = [0xf2c9a0, 0xd9a273, 0xb67b52, 0xf6d7b8];
  const m = new THREE.Matrix4(), col = new THREE.Color();
  crowdSpots.forEach((p, k) => {
    m.makeTranslation(p.x, p.y + 0.4, p.z); bodies.setMatrixAt(k, m);
    bodies.setColorAt(k, col.setHex(palette[(k * 5 + 1) % palette.length]));
    m.makeTranslation(p.x, p.y + 0.95, p.z); heads.setMatrixAt(k, m);
    heads.setColorAt(k, col.setHex(skins[(k * 3) % skins.length]));
  });
  g.add(bodies, heads);
}

/** Walls, ceiling with light strips, low side stands with an instanced crowd. */
export function buildHall(style: 'legacy' | 'training' | 'arena' = 'legacy'): THREE.Group {
  const g = new THREE.Group();
  const w = HALL.maxX - HALL.minX, l = HALL.maxZ - HALL.minZ, h = HALL.ceilingY;
  const wallMat = new THREE.MeshStandardMaterial({ color: style === 'arena' ? 0x303a52 : 0xeef2f6, roughness: 0.95, emissive: 0xdfe6ee, emissiveIntensity: style === 'arena' ? 0.08 : 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2f7d4f, roughness: 0.9 });

  const wall = (pw: number, ph: number, x: number, y: number, z: number, ry: number, mat = wallMat): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
    m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; g.add(m);
  };
  wall(w, h, 0, h / 2, HALL.minZ, 0);
  wall(w, h, 0, h / 2, HALL.maxZ, Math.PI);
  wall(l, h, HALL.minX, h / 2, 0, Math.PI / 2);
  wall(l, h, HALL.maxX, h / 2, 0, -Math.PI / 2);
  // green wainscot band on the end walls
  wall(w, 1.6, 0, 0.8, HALL.minZ + 0.01, 0, trimMat);
  wall(w, 1.6, 0, 0.8, HALL.maxZ - 0.01, Math.PI, trimMat);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshStandardMaterial({ color: style === 'arena' ? 0x20283b : 0xdfe5ec, roughness: 1, emissive: 0xdfe6ee, emissiveIntensity: 0.5 }));
  ceil.position.y = h; ceil.rotation.x = Math.PI / 2; g.add(ceil);

  const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.1, l - 4),
    new THREE.MeshBasicMaterial({ color: 0xfffbea }), 5);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 5; i++) { m.makeTranslation(-6.4 + i * 3.2, h - 0.06, 0); strips.setMatrixAt(i, m); }
  g.add(strips);

  if (style === 'legacy') { standSide(g, 1); standSide(g, -1); }
  return g;
}

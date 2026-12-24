import * as THREE from 'three';
import { HALL } from './CourtGeometry';
import { canvasTex } from './CourtTextures';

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

/** Cosmetic training gym furnishings; never used by court collision or rules. */
function trainingDecor(g: THREE.Group): void {
  const mat = (color: number, roughness = .8) => new THREE.MeshStandardMaterial({ color, roughness });
  const navy = mat(0x16365d), steel = mat(0x355d83,.65), orange = mat(0xff9b23), wood = mat(0xd2a169), glass = mat(0x7fb9df,.28);
  const lamp = new THREE.MeshBasicMaterial({ color: 0xd7f8ff });
  const box = (w:number,h:number,d:number,x:number,y:number,z:number,material:THREE.Material) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    o.position.set(x,y,z);o.receiveShadow=true;g.add(o);return o;
  };
  // Padded lower walls, framed upper panels and orange/cyan accent rails.
  for (const end of [-1,1]) {
    const z=end*12.72;
    box(17.4,.16,.22,0,2.22,z,orange);
    box(17.4,.14,.22,0,6.4,z,steel);
    for(const x of [-7.8,-5.2,-2.6,0,2.6,5.2,7.8])box(.18,8.4,.35,x,4.2,z,navy);
    for(const x of [-6.6,6.6]) {
      box(3.1,2.65,.22,x,4.45,z,navy);
      box(2.85,2.4,.14,x,4.45,z-end*.13,glass);
      for(const dx of [-.95,0,.95])box(.075,2.4,.15,x+dx,4.45,z-end*.23,steel);
      box(2.85,.08,.15,x,4.45,z-end*.23,steel);
    }
  }
  for(const side of [-1,1]){
    const x=side*8.7;
    box(.18,.16,25, x,2.22,0,orange);
    for(const z of [-9,-5,0,5,9]){
      box(.38,8.8,.22,x,4.4,z,navy);
      box(.16,.18,3.0,x-side*.18,5.8,z,lamp);
    }
    // Rest benches and lockers remain well outside the playing mat.
    for(const z of [-8.8,8.8]){
      box(.72,.16,2.8,side*7.15,.55,z,wood);
      box(.18,.55,.14,side*7.15,.275,z-1.0,steel);
      box(.18,.55,.14,side*7.15,.275,z+1.0,steel);
      box(.16,.64,2.8,side*7.55,.85,z,navy);
    }
    box(.90,1.55,3.2,side*8.1,.775,-3.7,navy);
    for(const z of [-4.8,-3.7,-2.6]){
      box(.06,1.35,.94,side*7.61,.79,z,steel);
      box(.09,.1,.32,side*7.55,1.02,z,orange);
    }
    box(.07,.012,15,side*4.2,.007,0,orange);
  }
  // Soft modern brand panel; no adverts or in-game controls baked into it.
  const sign=canvasTex(1536,512,c=>{
    const grad=c.createLinearGradient(0,0,1536,512);grad.addColorStop(0,'#071c43');grad.addColorStop(.6,'#1557a0');grad.addColorStop(1,'#082b51');c.fillStyle=grad;c.fillRect(0,0,1536,512);
    c.fillStyle='#ffa52c';c.beginPath();c.moveTo(0,0);c.lineTo(180,0);c.lineTo(72,512);c.lineTo(0,512);c.fill();
    c.fillStyle='#3ee6ff';c.fillRect(190,452,1200,8);c.textAlign='center';c.fillStyle='#fff';c.font='italic 900 132px Arial';c.fillText('JERRY BADMINTON',800,222,1200);c.font='900 76px Arial';c.fillText('TRAINING CENTER',800,342,1150);
    c.fillStyle='#a8e9ff';c.font='600 30px Arial';c.fillText('FOOTWORK  /  TECHNIQUE  /  PRECISION',800,412,1100);
  });
  const signMat=new THREE.MeshBasicMaterial({map:sign});
  for(const end of [-1,1]){
    const o=new THREE.Mesh(new THREE.PlaneGeometry(9.0,3.0),signMat);o.position.set(0,4.7,end*12.46);o.rotation.y=end===1?Math.PI:0;g.add(o);
  }
}
/** Walls, ceiling with light strips, low side stands with an instanced crowd. */
export function buildHall(style: 'legacy' | 'training' | 'arena' = 'legacy'): THREE.Group {
  const g = new THREE.Group();
  const w = HALL.maxX - HALL.minX, l = HALL.maxZ - HALL.minZ, h = HALL.ceilingY;
  const wallMat = new THREE.MeshStandardMaterial({ color: style === 'arena' ? 0x303a52 : style === 'training' ? 0x6887a7 : 0xeef2f6, roughness: 0.95, emissive: 0xdfe6ee, emissiveIntensity: style === 'arena' ? 0.08 : style === 'training' ? 0.22 : 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: style === 'training' ? 0x193b65 : 0x2f7d4f, roughness: 0.9 });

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

  if (style === 'training') trainingDecor(g);
  if (style === 'legacy') { standSide(g, 1); standSide(g, -1); }
  return g;
}

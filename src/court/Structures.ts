import * as THREE from 'three';
import { canvasTex } from './CourtTextures';

const up = new THREE.Vector3(0,1,0);
const V = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);

/** Batch static, repeated stadium pieces with independent transforms and paint. */
export class Fixtures {
  private readonly boxes: THREE.Matrix4[] = [];
  private readonly poles: THREE.Matrix4[] = [];
  private readonly boxColors: number[] = [];
  private readonly poleColors: number[] = [];

  box(color:number, x:number,y:number,z:number, w:number,h:number,d:number, tilt=0): void {
    this.boxes.push(new THREE.Matrix4().makeRotationX(tilt).scale(V(w,h,d)).setPosition(x,y,z));
    this.boxColors.push(color);
  }

  pole(color:number, a:THREE.Vector3, b:THREE.Vector3, radius:number): void {
    const length = a.distanceTo(b);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up,b.clone().sub(a).normalize());
    this.poles.push(new THREE.Matrix4().compose(a.clone().lerp(b,.5), rotation, V(radius,length,radius)));
    this.poleColors.push(color);
  }

  addTo(group: THREE.Group, shadows=true, taper=1, mat:THREE.Material = new THREE.MeshLambertMaterial()): void {
    const add = (geometry:THREE.BufferGeometry, matrices:THREE.Matrix4[], colors:number[]) => {
      if (!matrices.length) return;
      const inst = new THREE.InstancedMesh(geometry,mat,matrices.length);
      const color = new THREE.Color();
      matrices.forEach((m,i) => {
        inst.setMatrixAt(i,m);
        inst.setColorAt(i,color.setHex(colors[i]));
      });
      inst.castShadow = inst.receiveShadow = shadows;
      group.add(inst);
    };
    add(new THREE.BoxGeometry(),this.boxes,this.boxColors);
    add(new THREE.CylinderGeometry(taper,1,1,7,1,true),this.poles,this.poleColors);
  }
}

/** Woven wire fence round the court area, on tubes with caps. */
export function fence(g: THREE.Group, metal = 0x3d4a48, wire = '#39504a', tall = 3.1) {
  const grid = canvasTex(256, 256, c => {
    c.strokeStyle = wire; c.lineWidth = 3.4;
    for (let i = 0; i < 8; i++) for (const s of [1, -1]) {
      // Each wire bends where it hooks into the next one.
      c.beginPath();
      for (let k = -1; k <= 17; k++) c.lineTo(i * 32 + 16 + s * (k % 2 ? 15 : -15), k * 16);
      c.stroke();
    }
  });
  grid.wrapS = grid.wrapT = THREE.RepeatWrapping;
  const fabric = new THREE.MeshBasicMaterial({ map: grid, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const f = new Fixtures(), caps: THREE.Vector3[] = [];
  for (const side of [-1, 1]) for (const along of [true, false]) {
    const length = along ? 27.2 : 20, at = (p: number, h: number) => along ? V(side * 10, h, p) : V(p, h, side * 13.6), count = Math.ceil(length / 2.5);
    const sheet = new THREE.PlaneGeometry(length, tall - .08), uv = sheet.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length / .62, uv.getY(i) * tall / .62);
    const mesh = new THREE.Mesh(sheet, fabric);
    mesh.rotation.y = along ? Math.PI / 2 : 0; mesh.position.copy(at(0, tall / 2)); g.add(mesh);
    for (let i = 0; i <= count; i++) { const p = length * (i / count - .5); f.pole(metal, at(p, 0), at(p, tall + .06), .04); caps.push(at(p, tall + .06)); }
    for (const y of [.08, tall]) f.pole(metal, at(-length / 2, y), at(length / 2, y), .026);
  }
  const steel = new THREE.MeshStandardMaterial({ roughness: .5, metalness: .4 });
  f.addTo(g, false, 1, steel);
  const cap = new THREE.InstancedMesh(new THREE.SphereGeometry(.046, 10, 6), new THREE.MeshStandardMaterial({ color: metal, roughness: .5, metalness: .4 }), caps.length);
  caps.forEach((p, i) => cap.setMatrixAt(i, new THREE.Matrix4().setPosition(p)));
  g.add(cap);
}

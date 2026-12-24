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
    add(new THREE.CylinderGeometry(taper,1,1,9),this.poles,this.poleColors);
  }
}

/** Three tiers of seats along one side (`side` ±1). */
export function bleachers(f: Fixtures, side: number) {
  const metal = 0xd5e4f3;
  for (let i=0; i<3; i++) {
    const x=side*(5.6+i*.9), y=.42+i*.46;
    f.box(0x929fb4,x,y/2,0,.9,y,17);
    f.box(0xd4dae1,x,y,0,.91,.055,17.05);
    f.box(0x233967,x-side*.46,y-.054,0,.018,.054,17.04);
    for (let j=-8; j<=8; j+=2) f.box(0x677390,x-side*.451,y-.25,j,.01,.32,.014);
  }
  for (const x of [side*4.95,side*7.9]) {
    const y = x*side<6 ? .95 : 2.32;
    for (let i=0;i<11;i++) f.pole(metal,V(x,0,-8.5+i*1.7),V(x,y,-8.5+i*1.7),.032);
    for (const h of [y,y-.37]) f.pole(metal,V(x,h,-8.5),V(x,h,8.5),.038);
  }
  for (const z of [-8.5,8.5]) {
    for(const y of [.95,.58]) f.pole(metal,V(side*4.95,y,z),V(side*7.9,y+1.37,z),.038);
    for(let i=1;i<3;i++) {
      const x=side*(4.95+i*.96);
      f.pole(metal,V(x,.42*i,z),V(x,.95+i*.45,z),.03);
    }
  }
}

/** Wire fence around the court area. */
export function fence(g:THREE.Group, f:Fixtures) {
  const grid = canvasTex(128,128,c=>{
    c.strokeStyle='#1e4c4f'; c.lineWidth=1.6;
    c.beginPath();
    for(let i=-128;i<=128;i+=16){
      c.moveTo(i,0); c.lineTo(i+128,128);
      c.moveTo(i+128,0); c.lineTo(i,128);
    }
    c.stroke();
  });
  const fabric = new THREE.MeshBasicMaterial({map:grid,transparent:true,opacity:.55,depthWrite:false,side:THREE.DoubleSide});
  const metal=0x284863;
  for(const side of [-1,1]){
    for(const along of [true,false]){
      const length=along?27.2:20;
      const at=(p:number,h:number)=>along?V(side*10,h,p):V(p,h,side*13.6);
      const count=Math.ceil(length/2.5);
      const sheet = new THREE.PlaneGeometry(length,3.1);
      const uv=sheet.getAttribute('uv');
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*length/1.1,uv.getY(i)*3);
      const mesh=new THREE.Mesh(sheet,fabric);
      mesh.rotation.y=along?Math.PI/2:0;
      mesh.position.copy(at(0,1.55));
      g.add(mesh);
      for(let i=0;i<=count;i++){
        const p=length*(i/count-.5);
        f.pole(metal,at(p,0),at(p,3.14),.041);
      }
      for(const y of [.08,1.52,3.1]) f.pole(metal,at(-length/2,y),at(length/2,y),.032);
    }
  }
  grid.wrapS = grid.wrapT = THREE.RepeatWrapping;
}

function tents(g: THREE.Group, f: Fixtures) {
  const pos:number[]=[], rgb:number[]=[];
  const tri=(color:number, ...points:THREE.Vector3[])=>{
    const c=new THREE.Color(color);
    for(const p of points) {pos.push(p.x,p.y,p.z);rgb.push(c.r,c.g,c.b);}
  };
  for(const x of [-4,0,4]) {
    const z=-11.6;
    for (const s of [-1,1]) for (const t of [-1,1]){
      const pole=V(x+s*1.81,0,z+t*1.56);
      f.pole(0xd1d9ef,pole,pole.clone().setY(2.4),.033);
    }
    const corners=[V(-1.95,0,1.72),V(1.95,0,1.72),V(1.95,0,-1.72),V(-1.95,0,-1.72)];
    for(let i=0;i<4;i++) {
      const point=(u:number,v:number)=>{
        const p=corners[i].clone().lerp(corners[(i+1)%4],u).multiplyScalar(v);
        return V(x+p.x,2.48+Math.pow(1-v,1.65)*(x===0?.95:.72)-Math.sin(Math.PI*u)*.08*v,z+p.z);
      };
      for(let j=0;j<8;j++) {
        const a=j/8,b=(j+1)/8;
        const white=(i%2===0?j>=4:j<4);
        const paint=white?0xf5f7ff:(j%2?0x2d58d7:0x335ee2);
        const A=point(a,1),B=point(b,1);
        const C=A.clone().setY(A.y-.22),D=B.clone().setY(B.y-.22);
        const skirt=white?0xcbddfc:0x1742b4;
        tri(skirt,A,C,D); tri(skirt,A,D,B);
        for(let k=0;k<5;k++) {
          const P=point(a,k/5),Q=point(b,k/5),R=point(a,(k+1)/5),S=point(b,(k+1)/5);
          tri(paint,P,R,S);
          if(k>0) tri(paint,P,S,Q);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  const fabric=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  fabric.castShadow=true;
  g.add(fabric);
}

/** Tiered stands, welded perimeter, officials' canopies and stadium floodlights. */
export function buildStructures():THREE.Group {
  const g = new THREE.Group();
  const f = new Fixtures(), lights = new Fixtures();
  fence(g,f);
  tents(g,f);
  for(const s of [-1,1]){
    bleachers(f,s);
    for(const z of [-8.5,8.5]){
      const x=s*8.8, metal=0x495276;
      f.pole(metal,V(x,0,z),V(x,5.42,z),.085);
      f.pole(metal,V(x-.92,5.25,z),V(x+.92,5.25,z),.05);
      for(const d of [-.53,.53]){
        f.box(metal,x+d,5.69,z,1,.79,.27,.42);
        lights.box(0xfffaee,x+d,5.63,z+.13,.88,.68,.055,.42);
        f.box(metal,x+d,5.60,z+.17,.037,.69,.05,.42);
      }
    }
  }
  f.addTo(g);
  lights.addTo(g,false,1,new THREE.MeshBasicMaterial());
  return g;
}

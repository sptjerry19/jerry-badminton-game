import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import { canvasTex } from './CourtTextures';
import { Fixtures } from './Structures';

const TAU = 2*Math.PI;
const V = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);

/** What the sky dome is painted with. `cloud`: lit top, middle and shaded foot; left out for a clear sky. */
export interface SkyLook {
  stops: readonly (readonly [number,string])[];
  streak?: string;
  cloud?: readonly [string,string,string];
  /** Sun, moon or stars behind the clouds. The canvas is 4096 × 1024 with the horizon at y 512; x 3072 is far (−z), x 1024 near (+z). A circle has to be drawn twice as wide as high. */
  paint?: (c:CanvasRenderingContext2D)=>void;
}
const DAY_SKY:SkyLook = {
  stops:[[0,'#1060ce'],[.58,'#2293f2'],[.77,'#4eb8ff'],[.94,'#a9e5ff'],[1,'#fffce6']],
  streak:'rgba(250,254,255,.28)', cloud:['#ffffff','#f5faff','#bfdafe'],
};

/** Painted dome around the whole scene. */
export function sky(look=DAY_SKY): THREE.Mesh {
  const rand=mulberry32(83);
  const map=canvasTex(4096,1024,c=>{
    const grad=c.createLinearGradient(0,0,0,540);
    for(const [at,color] of look.stops) grad.addColorStop(at,color);
    c.fillStyle=grad;
    c.fillRect(0,0,4096,1024);
    look.paint?.(c);
    // Wind streaks behind bright cumulus banks.
    if(look.streak) for(let i=0;i<95;i++){
      c.fillStyle=look.streak;
      c.beginPath();
      c.ellipse(rand()*4096,290+rand()*210,20+rand()*99,.4+rand()*1.4,-.03,0,TAU);
      c.fill();
    }
    if(look.cloud) for(let i=0;i<32;i++){
      const x=110+i*125+rand()*40, y=370+rand()*123;
      const r=10+rand()*25;
      const shade=c.createLinearGradient(0,y-r*1.6,0,y+.5*r);
      shade.addColorStop(0,look.cloud[0]);
      shade.addColorStop(.57,look.cloud[1]);
      shade.addColorStop(1,look.cloud[2]);
      c.fillStyle=shade;
      for(let j=0;j<47;j++) {
        const u=rand()*2-1, w=r*(1-u*u);
        c.beginPath();
        c.ellipse(x+u*r*3,y-rand()*w*.85,1+rand()*r,2+rand()*w*.8,0,0,TAU);
        c.fill();
      }
    }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(128,64,32),
    new THREE.MeshBasicMaterial({map,side:THREE.BackSide,depthWrite:false,fog:false}));
  dome.renderOrder=10;
  return dome;
}

/** Paint and placing of the towers. `near` scales their distance, `drop` sinks their feet below the court. */
export interface SkylineLook {
  wall: string; window: string; lit: string; litShare: number; lintel: string;
  tints: readonly number[];
  /** Light added to a sunlit wall. Left out, the walls glow by themselves, as at night. */
  glow?: number; near?: number; drop?: number;
}
const DAY_CITY:SkylineLook = {
  wall:'#fff9ec', window:'#7696c4', lit:'#c4daee', litShare:.1, lintel:'#496698',
  tints:[0xffffff,0xd8eaff,0xffddbc,0xd6e0fb], glow:0x72779a,
};

/** Fifty towers in a ring around the court. */
export function skyline(g:THREE.Group, look=DAY_CITY) {
  const {near=1,drop=0}=look;
  const rand=mulberry32(4581);
  const wall=canvasTex(256,512,c=>{
    c.fillStyle=look.wall; c.fillRect(0,0,256,512);
    for(let j=0;j<16;j++) for(let i=0;i<8;i++){
      c.fillStyle=rand()<look.litShare?look.lit:look.window;
      c.fillRect(7+i*32,9+j*32,18,21);
      c.fillStyle=look.lintel; c.fillRect(7+i*32,9+j*32,18,4);
    }
  });
  const towers = new Fixtures(), roofs = new Fixtures();
  for(let i=0;i<50;i++) {
    const a=i*TAU/50, r=(49+rand()*19)*near;
    const x=Math.sin(a)*r,z=-Math.cos(a)*r;
    const y=i===0?16:6+rand()*14;
    const height=[17,15,12,10][Math.min(i,50-i)] ?? y;
    const w=5+rand()*6;
    const color=look.tints[i%4];
    towers.box(color,x,(height-drop)/2,z,w,height+drop,7);
    roofs.box(color,x,height,z,w+.2,.55,7.2);
    roofs.box(color,x,height+.5,z,w*.48,1.3,5);
    if(i%3===0) roofs.box(0x6e86a8,x+.5,height+1.8,z,.1,1.8,.1);
  }
  towers.addTo(g,false,1,look.glow===undefined?new THREE.MeshBasicMaterial({map:wall}):new THREE.MeshLambertMaterial({map:wall,emissive:look.glow}));
  roofs.addTo(g,false);
}

const GREEN_LEAVES=['#143b43','#164b38','#236238','#35833a','#63a32a','#93c32d','#bcdb39','#f6ef69'];

/** Layered leaf clusters baked once. Gold tips face the sun, with cool occluded undersides. */
function leaves(seed:number,palette:readonly string[]) {
  const rand=mulberry32(seed);
  return canvasTex(512,384,c=>{
    for(let i=0; i<100; i++) {
      const a=rand()*TAU, r=Math.sqrt(rand());
      const x=256+Math.cos(a)*r*198;
      const y=192+Math.sin(a)*r*136;
      const tone=Math.max(0,Math.floor((335-y+x*.19)/73+rand()*2-1));
      c.fillStyle=palette[Math.min(5,tone)];
      c.beginPath();
      c.ellipse(x,y,25+rand()*18,20+rand()*13,0,0,TAU);
      c.fill();
      for(let j=0; j<44; j++) {
        const t=rand()*TAU, radius=rand();
        const dy=Math.sin(t)*radius*42;
        const index=Math.max(0,Math.min(7,Math.floor(tone+.6-dy/18+rand()*1.6)));
        c.fillStyle=palette[index];
        c.beginPath();
        c.ellipse(x+Math.cos(t)*radius*47,y+dy,5+rand()*9,3+rand()*4,t*.7,0,TAU);
        c.fill();
      }
    }
  });
}

/** Trees along both sides, and hedges closing both ends unless `ends` is off. `palette`: eight leaf colours, dark to light; `trunk` tints the bark. */
export function grove(g:THREE.Group, palette:readonly string[]=GREEN_LEAVES, ends=true, trunk=0xffffff) {
  const rand=mulberry32(5461);
  const branches=new Fixtures();
  const bark=canvasTex(256,384,c=>{
    const detail=mulberry32(372);
    c.fillStyle='#e7d5c1'; c.fillRect(0,0,256,384);
    for(let i=0;i<520;i++) {
      const x=detail()*256, y=detail()*430-55;
      c.strokeStyle=['#684a47a1','#fffbd8aa','#db923a80','#753d3266'][i%4];
      c.lineWidth=1+detail()*6;
      c.beginPath();
      c.moveTo(x,y);
      c.lineTo(x+6,y+detail()*20);
      c.lineTo(x+detail()*14-6,y+detail()*64+24);
      c.stroke();
    }
  });
  const foliage:THREE.Matrix4[][]=[[],[],[]];
  const temp=new THREE.Object3D();
  const cluster=(p:THREE.Vector3,size:number)=>{
    temp.position.copy(p);
    temp.rotation.set(-.08+rand()*.38,Math.atan2(-p.x,-p.z)+rand()*1.14-.57,rand()*.5-.25,'YXZ');
    temp.scale.set(size,size*(.64+rand()*.22),1);
    temp.updateMatrix();
    foliage[Math.floor(rand()*3)].push(temp.matrix.clone());
  };
  const tree=(x:number,z:number,h:number)=>{
    const trunk=V(x,0,z);
    const joint=V(x+rand()-.5,h*.38,z+rand()-.5);
    const top=joint.clone().add(V(.34,h*.29,-.26));
    branches.pole(0xb68368,trunk,joint,h*.055);
    branches.pole(0xb68368,joint.clone().lerp(trunk,.08),top,h*.04);
    for(let j=0;j<7;j++){
      const a=TAU*j/7, d=h*(.24+rand()*.24);
      const p=joint.clone().add(V(Math.sin(a)*d*.49,h*(.12+rand()*.24),Math.cos(a)*d*.49));
      const start=j%3===0?joint.clone().lerp(trunk,.14):joint.clone().lerp(top,.11*(j%4));
      branches.pole(0xae7a5f,start,p,h*.025);
      const q=p.clone().add(V(Math.sin(a+.2)*d*.58,h*.19,Math.cos(a+.2)*d*.58));
      branches.pole(0xab7a65,p.clone().lerp(start,.055),q,h*.017);
      cluster(q,h*(.49+rand()*.28));
      const fork=p.clone().add(V(d*.25*Math.cos(a),h*.25,d*.29*Math.sin(a)));
      branches.pole(0x8e5b45,p,fork,h*.011);
      cluster(fork,h*.47);
    }
    cluster(V(x,h*.95,z),h*.71);
  };
  for(const side of [-1,1]) {
    for(const z of [-12,-5,2,10]) tree(side*(9.05+rand()*.55),z,7.9+rand()*2.6);
    for(const z of [-17,16]) {
      if(ends) tree(side*6.9,z,6+rand()*2.2);
      tree(side*15,z,8+rand()*4);
    }
  }
  for(let i=0;i<38;i++) {
    const a=i*TAU/38;
    const x=27*Math.sin(a),z=29*Math.cos(a);
    if(!ends&&Math.abs(x)<18) continue;
    const offset=Math.abs(x)<12 ? 2.2 : 0;
    cluster(V(x,2.3-offset,z),9+rand()*4);
    cluster(V(x,5-offset,z),6+rand()*4);
  }
  if(ends) for(let i=0;i<40;i++) {
    cluster(V(-12+i*.6,.51,-14.3),1.4+rand()*.65);
  }
  branches.addTo(g,false,.67,new THREE.MeshLambertMaterial({map:bark,color:trunk,emissive:0x281626}));
  foliage.forEach((matrices,i)=>{
    const canopy=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
      map:leaves(300+i,palette),alphaTest:.47,side:THREE.DoubleSide,
    }),matrices.length);
    canopy.name='court-foliage'; matrices.forEach((m,j)=>canopy.setMatrixAt(j,m));
    g.add(canopy);
  });
}

/** Daylight park: lawn, sky, city and trees. */
export function buildPark(): THREE.Group {
  const g = new THREE.Group();
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(160,160),new THREE.MeshLambertMaterial({color:0xacd454}));
  grass.rotation.x=-Math.PI/2;
  grass.position.y=-.018;
  g.add(grass,sky());
  skyline(g);
  grove(g);
  return g;
}

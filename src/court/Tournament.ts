import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTex as artwork } from './CourtTextures';
import { buildSpectators } from './Spectators';
import type { Side } from '../game/types';

type Pen = CanvasRenderingContext2D;

/** White feather mark and two-line wordmark, centred on a 400 × 128 design grid. */
function logo(c:Pen,x:number,y:number,scale:number) {
  c.save();
  c.translate(x,y);
  c.scale(scale,scale);
  c.translate(-200,-64);
  c.fillStyle='white';
  c.save();
  c.translate(33,102);
  c.rotate(.68);
  c.beginPath();
  c.arc(0,0,17,0,Math.PI);
  c.fill();
  for(let i=-2;i<=2;i++) {
    c.save();
    c.rotate(i*.145);
    c.beginPath();
    c.moveTo(-1.8,-7);c.lineTo(-8.5,-85);
    c.quadraticCurveTo(0,-112,8.5,-85);c.lineTo(1.8,-7);
    c.fill();c.restore();
  }
  c.fillStyle='#ff9225';c.fillRect(-17,-6,34,5);
  c.restore();
  c.transform(1,0,-.19,1,0,0);
  c.font='1000 78px Arial Black, Arial';
  c.fillText('JERRY',132,72,262);
  c.font='1000 35px Arial Black, Arial';
  c.fillText('BADMINTON',129,111,266);
  c.restore();
}
/** Event colours on the hoardings, flags and court furniture. */
export interface TournamentKit {
  hoarding: readonly [string,string,string]; wedge: string; stripe: string; tip: string;
  flag: readonly [string,string]; dark: number; main: number;
}
const JERRY_OPEN:TournamentKit = {
  hoarding:['#182d96','#2851b8','#112778'], wedge:'#386bef', stripe:'#ff7319', tip:'#ffb93d',
  flag:['#fb531a','#ffad18'], dark:0x112344, main:0x1846be,
};
function sponsor(c:Pen,kit:TournamentKit) {
  const bg=c.createLinearGradient(0,0,1024,275);
  bg.addColorStop(0,kit.hoarding[0]);bg.addColorStop(.55,kit.hoarding[1]);bg.addColorStop(1,kit.hoarding[2]);
  c.fillStyle=bg;c.fillRect(0,0,1024,256);
  for(let i=0;i<2;i++) {
    c.save();
    if(i) {c.translate(1024,256);c.rotate(Math.PI);}
    c.fillStyle=kit.wedge;
    c.fill(new Path2D('M0 0 H235 L12 256 H0 Z'));
    c.fillStyle=kit.stripe;
    c.fill(new Path2D('M0 0 H75 L196 205 L0 70 Z M0 120 L138 233 L0 171 Z'));
    c.fillStyle=kit.tip;
    c.fill(new Path2D('M0 10 L146 196 L0 72 Z'));
    c.restore();
  }
  logo(c,512,128,1.48);
}
function flag(c:Pen,kit:TournamentKit) {
  const bg=c.createLinearGradient(0,0,0,512);
  bg.addColorStop(0,kit.flag[0]);bg.addColorStop(1,kit.flag[1]);
  c.fillStyle=bg;c.fill(new Path2D('M0 0 H256 V512 L0 402 Z'));
  c.strokeStyle=c.fillStyle='white';c.lineCap=c.lineJoin='round';
  c.beginPath();c.arc(122,176,24,0,2*Math.PI);c.fill();
  c.fill(new Path2D('M101 198 Q120 188 142 197 L153 272 L103 261 Z'));
  c.lineWidth=19;c.stroke(new Path2D('M105 210 L68 175 L72 119 M139 205 L172 224 L207 186'));
  c.lineWidth=26;c.stroke(new Path2D('M109 255 L68 293 L32 351 M140 262 L182 291 L152 338'));
  c.lineWidth=6;c.stroke(new Path2D('M72 126 L60 81'));
  c.beginPath();c.ellipse(54,66,15,22,-.35,0,Math.PI*2);c.stroke();
}
function drawScore(c:Pen,near:number,far:number,practice:boolean) {
  c.fillStyle='#0e1a39';c.fillRect(0,0,1024,512);
  c.fillStyle='#183783';c.fillRect(0,0,1024,177);
  logo(c,514,84,1.25);
  c.save();
  c.textAlign='center';
  if(practice) {
    c.font='bold 90px Segoe UI';c.fillStyle='white';
    c.fillText('TẬP LUYỆN',512,373);
  } else {
    for(let i=0;i<2;i++) {
      const x=260+i*504;
      c.fillStyle='#182948';c.fillRect(x-240,190,480,304);
      c.fillStyle=i===0?'#ff9944':'#69baff';
      c.font='bold 58px Arial';c.fillText(i===0?'KAI':'MAI',x,265);
      c.fillStyle='#fff9e5';c.font='bold 196px Arial';c.fillText(String(i===0?near:far),x,459);
    }
  }
  c.restore();
}

/** Courtside props and signs, independent from the playable court dimensions. */
export function buildTournament(scene:T.Object3D, withScoreboard=true, kit=JERRY_OPEN) {
  const root=new T.Group();
  root.name='Jerry Open';
  root.add(buildSpectators());
  scene.add(root);
  const objects:{matrix:T.Matrix4;color:number}[]=[];
  const item=new T.Object3D();
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,rx=0,ry=0,rz=0) {
    item.position.set(x,y,z);item.scale.set(w,h,d);item.rotation.set(rx,ry,rz,'YXZ');
    item.updateMatrix();
    objects.push({matrix:item.matrix.clone(),color});
  }
  function sign(map:T.Texture,w:number,h:number,x:number,y:number,z:number,ry=0,rx=0) {
    const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
      map,side:T.DoubleSide,transparent:true,depthWrite:false,alphaTest:.06,
    }));
    face.position.set(x,y,z);face.rotation.set(rx,ry,0,'YXZ');root.add(face);
    return face;
  }
  const navy=kit.dark, blue=kit.main, silver=0xe9f3ff;
  const ad=artwork(1024,256,c=>sponsor(c,kit));
  const banner=artwork(256,512,c=>flag(c,kit));
  const paint=artwork(1024,320,c=>logo(c,512,160,2.44));
  for(const side of [-1,1]) {
    sign(paint,1.97,.57,0,.009,side*6.32,side<0?Math.PI:0,-Math.PI/2);
    for(const z of [-6.32,-3.13,3.13,6.32]) {
      const yaw=-side*Math.PI/2;
      sign(ad,3.13,.77,4.62*side,.385,z,yaw,-.28);
      box(4.68*side,.38,z,3.16,.79,.09,navy,-.28,yaw);
    }
    const x=side*6.18;
    box(x,2.83,-3.9,.064,4.14,.064,silver);
    box(x-side*.54,4.87,-3.9,1.26,.048,.048,silver);
    sign(banner,1.13,2.43,x-side*.6,3.63,-3.87,-side*.15);
    box(side*3.36,.156,.37,.42,.306,.48,blue);
    box(side*3.36,.305,.37,.45,.042,.5,silver);
  }
  // Tables under the officials' canopy, and a long sponsor panel in front.
  box(0,.66,-10.28,7.7,.12,.64,blue);
  for(const x of [-3.65,-1.5,1.5,3.65]) box(x,.3,-10.28,.07,.6,.46,navy);
  for(const x of [-2.82,-.94,.94,2.82]) box(x,.93,-10.23,.48,.35,.045,navy,-.18);
  for(const x of [-5.46,0,5.46]) {
    const w=x===0?6.96:3.85;
    box(x,.56,-9.35,w,1.12,.1,blue);
    sign(ad,w,1.1,x,.56,-9.29);
  }
  // Raised judge's chair, side plates, ladder and court equipment.
  box(-4,.8,0,.58,1.6,.62,blue);
  box(-4,1.64,0,.7,.08,.71,navy);
  box(-4.29,1.83,0,.1,.43,.69,blue);
  for(const s of [-1,1]) {
    box(-4+s*.255,.8,.532,.044,1.65,.041,silver,-.25);
    box(-3.95,1.89,s*.34,.75,.058,.054,blue);
    box(-3.68,1.78,s*.34,.043,.21,.041,silver);
  }
  for(let i=1;i<6;i++) box(-4,i*.26,.75-i*.066,.49,.04,.062,silver);
  box(-4.11,.185,1.3,.58,.37,.42,blue);
  box(-4.11,.385,1.3,.61,.08,.45,silver);
  const bottle=new T.Mesh(new T.CylinderGeometry(.05,.065,.28,12),new T.MeshStandardMaterial({color:0x69dfff}));
  bottle.position.set(-3.76,.14,1.4);root.add(bottle);
  box(-3.76,.15,1.4,.12,.075,.12,silver);
  box(-3.76,.3,1.4,.074,.056,.074,blue);
  const bag=new T.Mesh(new RoundedBoxGeometry(.52,.38,.87,3,.105),new T.MeshStandardMaterial({color:navy}));
  bag.position.set(-4,.19,2.06);bag.castShadow=true;root.add(bag);
  box(-3.74,.15,2.06,.032,.086,.72,0xff731b,.14);
  sign(paint,.36,.096,-4,.196,2.5);
  for(const z of [1.8,2.32]) box(-3.736,.19,z,.015,.29,.034,0xffb644);
  for(const z of [1.81,2.31]) box(-4,.406,z,.054,.15,.055,navy);
  box(-4,.48,2.06,.054,.05,.55,navy);

  const scoreboard=withScoreboard?artwork(1024,512,c=>drawScore(c,0,0,false)):null;
  if(scoreboard){
  for(const x of [3.02,5.52]) box(x,1.01,-9.95,.115,2.02,.115,navy);
  box(4.27,2.88,-9.95,3.92,2.04,.19,navy);
  sign(scoreboard,3.78,1.89,4.27,2.88,-9.845);
  }
  const solids=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),objects.length);
  objects.forEach(({matrix,color},i)=>{
    solids.setMatrixAt(i,matrix);solids.setColorAt(i,new T.Color(color));
  });
  solids.castShadow=solids.receiveShadow=true;
  root.add(solids);
  let near=0,far=0,training=false;
  return (score: Record<Side,number>, practice:boolean) => {
    if (!scoreboard) return;
    if (score.near===near && score.far===far && training===practice) return;
    near=score.near;far=score.far;training=practice;
    drawScore(scoreboard.image.getContext('2d')!,near,far,training);
    scoreboard.needsUpdate=true;
  };
}

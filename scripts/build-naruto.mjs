// Model in millimetres, +Y up, +Z forward. Bake each rigid part into indexed
// vertex-coloured meshes so the runtime rig only has to attach and pose them.
import { bakeOcclusion } from './bake-occlusion.mjs';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFileSync } from 'node:fs';
import { buildAthlete } from './athlete.mjs';
import { athlete } from '../src/player/Athlete.ts';

const { PI, cos, sin, sqrt, pow, abs } = Math;
const V = (...p) => new T.Vector3(...p);
const scene = new T.Scene();
const athletic = process.argv.includes('--athlete');
scene.name = athletic ? 'Court_Athlete' : 'Naruto_Chibi';
scene.userData.gameReady = true;
const skin = 0xffceac, peach = 0xe98e64, ink = 0x211b25, charcoal = 0x33323c;
const gold = 0xffd055, orange = 0xff8829, ivory = 0xfff8ea, steel = 0xdce1eb;
const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: .75 });
const jacket = cloth.clone();
jacket.name = 'Jacket';
jacket.color.setHex(orange);
const metal = cloth.clone();
metal.name = 'Plate';
metal.metalness = .22;
metal.roughness = .32;
const parts = new Map();
let current;
function part(name, parent = scene) {
  current = new T.Group();
  current.name = name;
  parent.add(current);
  parts.set(current, new Map());
  return current;
}
function add(geometry, paint) {
  const mat = paint instanceof T.Material ? paint : cloth;
  const group = parts.get(current);
  if (!group.has(mat)) group.set(mat, []);
  const g = geometry;
  g.deleteAttribute('uv');
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position, rgb = [];
  const color = new T.Color(mat === paint ? 0xffffff : typeof paint === 'function' ? 0 : paint);
  for (let i = 0; i < pos.count; i++) {
    if (typeof paint === 'function') paint(color, pos.getX(i), pos.getY(i), pos.getZ(i));
    const materialBoost = 1 - .26 * Math.max(0, g.attributes.normal.getY(i));
    rgb.push(color.r * materialBoost, color.g * materialBoost, color.b * materialBoost);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  group.get(mat).push(g);
  return g;
}
function oval(paint, x, y, z, a, b, c, n = 12, tilt = 0) {
  return add(new T.SphereGeometry(1, n, Math.ceil(n * .65)).scale(a,b,c).rotateZ(tilt).translate(x,y,z), paint);
}
function box(paint, x, y, z, w, h, d, r, tilt = 0) {
  return add(new RoundedBoxGeometry(w,h,d,1,r).rotateZ(tilt).translate(x,y,z), paint);
}
function stroke(paint, radius, points, steps = points.length * 2, sides = 6, closed = false) {
  const path = new T.CatmullRomCurve3(points.map(p => V(...p)), closed);
  return add(new T.TubeGeometry(path, steps, radius, sides, closed), paint);
}
// Wrap a sequence of cross sections, sharing seam normals.
function rings(paint, rows, n, point) {
  const pos = [], indices = [];
  rows.forEach((row, i) => {
    for (let j = 0; j < n; j++) {
      pos.push(...point(row, j * 2 * PI / n, i));
      if (i === 0) continue;
      const a = (i-1)*n+j, b = (i-1)*n+(j+1)%n;
      indices.push(a,b,a+n, b,b+n,a+n);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(indices);
  return add(g, paint);
}
// Rows are [height, radius X, radius Z, centre X, centre Z].
function lathe(paint, rows, n = 24, exponent = 1) {
  const shape = f => Math.sign(f)*pow(abs(f), exponent);
  return rings(paint, rows, n, ([y,a,b=a,x=0,z=0],t) =>
    [x+a*shape(sin(t)), y, z+b*shape(cos(t))]);
}
function band(paint, x,y,z, rx,rz,h, n = 20) {
  const k = Math.min(h*.24, 3);
  return lathe(paint, [[-h/2,.8],[-h/2,.95],[-h/2+k,1],[h/2-k,1],[h/2,.95],[h/2,.8]]
    .map(([dy,s]) => [y+dy,rx*s,rz*s,x,z]),n);
}
function spiral(paint, x,y,z, r, width, turns) {
  stroke(paint, width, Array.from({length: 32}, (_,i) => {
    const t=i/31, a=turns*PI*t;
    return [x+r*(.07+.93*t)*cos(a), y+r*(.07+.93*t)*sin(a), z];
  }),48);
}

if (athletic) {
  buildAthlete({ part, oval, box, stroke, lathe, rings, band, jacket });
} else {
part('Head');
const face = [[584,2,2,0,40],[589,48,58,0,35],[600,84,86,0,26],[619,114,113,0,17],
  [645,140,133,0,12],[674,157,146,0,8],[704,167,153,0,5],[735,173,158,0,2],
  [770,175,160],[800,174,157],[840,164,149],[880,139,122],[916,78,68],[929,2,2]];
const faceMesh = lathe((c,x,y,z) => {
  const blush = Math.exp(-(((abs(x)-105)/43)**2+((y-688)/24)**2));
  c.setHex(skin).lerp(new T.Color(0xff806c),z>0 ? .62*blush : 0);
},face,64);
faceMesh.userData.aoStrength = .25;
function cheek(x,y) {
  const i = face.findIndex(row => row[0] >= y);
  const a = face[i-1], b = face[i], t = (y-a[0])/(b[0]-a[0]);
  const at = k => (a[k]??0)*(1-t)+(b[k]??0)*t;
  return at(4)+at(2)*sqrt(Math.max(0,1-(x/at(1))**2));
}
for (const s of [-1,1]) {
  oval(skin,s*170,724,2,35,45,23,18,-s*.25);
  oval(peach,s*178,725,16,19,30,10,14,-s*.24);
  oval(skin,s*172,717,22,12,16,6,10);
  // All eye layers conform to the face, including the catchlights.
  function eye(paint, dx,dy,w,h,offset) {
    const cx=s*(68+dx), cy=730+dy;
    rings(paint,[1,.82,.57,.29,.001],32,(r,t) => {
      const x=cx+w*r*sin(t), y=cy-h*r*cos(t)+s*(x-cx)*.1;
      return [x,y,cheek(x,y)+offset+3*(1-r*r)];
    });
  }
  eye(0x8d4d35,0,1,45,39,1.3);
  eye(0xfff9f2,0,0,44,37,2.5);
  eye(0x142539,-2,2,31,35,6);
  eye((c,x,y) => c.setHex(0x55eaff).lerp(new T.Color(0x0850a1),T.MathUtils.clamp((y-701)/53,0,1)),-2,1,27,31,8);
  eye(0x091d32,-2,5,16,23,10);
  eye(0xffffff,-2-s*11,20,8,8,14);
  eye(0xddffff,-2+s*13,-14,3.5,3.5,14);
  const line = (col,r,pts,d=3) => stroke(col,r,pts.map(([x,y])=>[x*s,y,cheek(x,y)+d]));
  line(ink,4,[[24,740],[40,756],[67,767],[91,766],[108,755],[115,744]],6);
  line(ink,2.4,[[88,766],[108,762],[121,765]],5);
  line(0x713617,4,[[23,772],[48,782],[80,791],[104,789]]);
  for (let i=0;i<3;i++) {
    line(0x9e5438,1.65,[[95+i*2,684-i*13],[116,687-i*16],[141-i*9,684-i*19]]);
  }
}
oval(0xffb389,0,682,155,12,8,8,14);
stroke(0x833f33,2.2,[[-26,641],[-13,644],[0,645],[14,644],[26,641]].map(([x,y])=>[x,y,cheek(x,y)+2]));

// Nape, fringe and layered crown. Bent, bevelled wedges taper along their own axes.
// Fluted hairline wraps around the nape, rising above the ears.
rings((c,x,y,z) => {
  c.setHex(0xe2a030).lerp(new T.Color(0xffdf70), Math.max(0,(787-y)/165));
},[[0,.38],[.04,.64],[.13,.83],[.28,.95],[.52,1],[.84,1],[1,.96]],96,([t,r],angle) => {
  const a=angle-.11*t;
  const edge=705+70*cos(a)+7*cos(16*a);
  const y=edge*(1-t)+835*t;
  const radius=r*(1+.024*cos(16*a)*(1-t));
  return [181*radius*sin(angle),y,167*radius*cos(angle)-25];
});
function lock(base,mid,tip,w,d,roll=0) {
  const a=V(...base), b=V(...mid), c=V(...tip);
  const axis=c.clone().sub(a).normalize();
  const right=V(0,0,1).cross(axis);
  if (right.lengthSq()<.05) right.copy(V(1,0,0).cross(axis));
  right.normalize().applyAxisAngle(axis,roll);
  const out=right.clone().cross(axis).normalize();
  const curve=new T.QuadraticBezierCurve3(a,b,c);
  const shade = (col,x,y,z) => {
    const t=T.MathUtils.clamp(V(x,y,z).sub(a).dot(axis)/a.distanceTo(c),0,1);
    col.setHex(0xf6b12b).lerp(new T.Color(0xffdf74),Math.min(1,t*2)).lerp(new T.Color(0xfff2bc),t*t);
  };
  rings(shade,[[0,.2],[.16,.82],[.29,1],[.46,.85],[.78,.36],[1,.008]],8,([t,r],ang) => {
    const p=curve.getPoint(t);
    return p.addScaledVector(right,w*r*sin(ang)).addScaledVector(out,d*r*cos(ang)).toArray();
  });
}
for (const s of [-1,1]) {
  lock([s*143,819,63],[s*161,767,83],[s*157,720,76],15,13,s*.5);
}
lathe(charcoal,[[777,170,161,0,-10],[781,191,192,0,-13],[788,196,196,0,-13],
  [810,199,200,0,-14],[860,199,200,0,-14],[877,190,184,0,-14],[881,170,170,0,-14]],48);
for (const y of [790,864]) lathe(0x24232c,[[y-3,194,191,0,-13],[y,199,201,0,-14],[y+3,195,193,0,-14]],48);
// Curved brushed plate with a rolled rim.
function plate(paint,w,h,z) {
  const section = [[-h/2,0],[-h/2+2,3],[-h/2+5,4],[0,4],[h/2-5,4],[h/2-2,3],[h/2,0]];
  rings(paint,section,64,([dy,dz],a) => {
    const x=(w/2-4+dz)*sin(a);
    return [x,827+dy,z+(dz+1)*Math.tanh(cos(a)*12)-x*x/402];
  });
}
plate(ink,203,83,189);
plate(metal,195,76,194);
for (const s of [-1,1]) for (const y of [803,827,851]) {
  oval(0x505361,s*85,y,181,5,5,3,10);
  oval(steel,s*85,y+1,183,3.4,3.4,2,8);
}
spiral(ink,0,825,201,18,3.3,2.3);
stroke(ink,3,[[28,852,199],[13,838,201],[-3,842,201],[-17,833,201],[-32,808,199],[0,808,201],[14,814,201]]);
oval(0x282733,0,822,-211,34,32,24);
for (const s of [-1,1]) {
  rings(charcoal,[[0,822,-215,10],[15,790,-238,16],[23,755,-251,17],[34,721,-263,19],
    [39,688,-289,21],[43,676,-317,24],[47,655,-337,25],[48,644,-340,24]],12,([x,y,z,w],a,i) =>
    [s*x+w*sin(a),y+(i>4?5*cos(a):0)+(s===1?i*4:0),z-5*cos(a)+w*.24*sin(a)+3*sin(3*a)]);
}
oval(gold,0,896,-4,196,99,190,28);
for (const [n,y,r,h,reach,width] of [[14,865,126,924,261,54],[11,885,98,1006,212,63],[7,912,42,1042,133,65]]) {
  for (let i=0;i<n;i++) {
    const t=2*PI*(i+.38)/n;
    if (n===14 && cos(t)>.62) continue;
    const polar=(radius,height,angle) => [radius*sin(angle),height,radius*cos(angle)-9];
    const dy=29*sin(i*3.72+y);
    lock(polar(r,y,t),polar((r+reach)*.55,y+(h-y)*.36,t-.07),
      polar(reach+11*cos(i*13.2),h+dy,t+.20*cos(i*13.3)),width,width*.9,t*.6);
  }
}
lock([-55,898,0],[-30,986,2],[14,1060,18],68,65);
lock([-22,870,136],[-13,935,182],[21,1001,198],60,45);
for (const s of [-1,1]) {
  lock([s*20,880,125],[s*63,936,183],[s*123,964,215],49,38,s*.4);
  lock([s*76,917,107],[s*154,912,157],[s*205,875,174],45,36);
  lock([s*57,909,146],[s*119,915,222],[s*119,810,182],35,29,-s*.3);
  lock([s*112,915,96],[s*183,877,160],[s*174,789,121],33,26,s*.3);
}

part('ShortsHip');
lathe(orange,[[264,8,8],[271,78,44],[287,119,72],[304,133,82],[322,136,86],[335,133,88],
  [348,122,83],[385,115,80],[390,5,5]],32,.77);
for (const s of [-1,1]) {
  stroke(0xe26924,2,[[s*71,343,81],[s*89,328,74],[s*110,311,59],[s*125,302,43]]);
}
part('Torso');
oval(skin,0,590,0,70,60,68);
band(charcoal,0,365,0,138,104,43,32);
lathe(jacket,[[368,125,91],[378,136,105],[393,140,108],[408,135,104],[448,126,97],[475,132,102],
  [492,136,107],[523,138,102],[545,118,90],[552,70,67]],32);
lathe(charcoal,[[495,134,104],[502,140,109],[532,144,107],[556,133,99],[579,99,79],[584,62,61]],32);
band(ivory,0,589,0,132,107,59,40);
for(let i=0;i<40;i++){
  const a=i*PI/20;
  oval(i%2 ? ivory : 0xf4e9dc,126*sin(a),590,102*cos(a),11,29,10,10);
}
const zip=[[350,104],[382,110],[401,111],[427,104],[448,101],[489,110],[513,113],[537,110],[562,104],[584,112],[616,113]];
rings(charcoal,zip,12,([y,z],a)=>[29*sin(a),y,z-4+10*cos(a)]);
for(const s of [-1,1]) stroke(0x77747b,1.3,zip.map(([y,z])=>[s*4,y,z+7]));
box(steel,0,575,123,12,26,6,3);
oval(metal,0,589,122,8,8,6);
oval(0x532025,0,487,-107,54,54,10,24);
oval(0xf05243,0,487,-112,49,49,9,24);
spiral(0x85272a,0,487,-120,40,4,3.75);
for(const s of [-1,1]) {
  const side=s>0?'L':'R';
  part('Arm_'+side);
  const sleeve=(paint,rows)=>lathe(paint,rows.map(([y,r,x,z])=>[y,r,r,s*x,z]),18);
  sleeve(jacket,[[398,40,187,23],[409,53,183,21],[423,55,181,19],[434,49,178,16],
    [445,52,175,13],[470,51,164,8],[504,55,152,3],[537,48,140,0],[550,20,138,0]]);
  oval(charcoal,s*143,525,0,57,51,57,16);
  sleeve(charcoal,[[380,34,191,26],[382,50,191,26],[390,54,190,25],[413,55,183,21],[419,51,181,20],[420,44,181,20]]);
  box(0x272632,s*190,524,0,19,60,50,6,s*.31);
  box(0x22202a,s*192,524,0,15,58,48,6,s*.31);
  box(steel,s*200,524,0,6,43,35,3,s*.31);
  oval(0x73737f,s*204,525,0,3,11,10,8);
  oval(skin,s*197,360,30,38,39,36,16);
  for(let j=0;j<4;j++) oval(skin,s*(182+j*9),348,52-14*j,16,20,11,10);
  oval(skin,s*184,364,56,16,21,14,12,-s*.55);

  part('Leg_'+side);
  const leg=(paint,rows)=>lathe(paint,rows.map(([y,r,rz=r,x=77,z=0])=>[y,r,rz,s*x,z]),20);
  const pants=leg(orange,[[119,35],[128,55],[136,62],[148,63],[155,58],[164,64],[185,62],
    [205,60,64,76],[241,64,70,71],[254,65,71,70],[261,69,73,70],[271,71,77,69],
    [286,71,78,67],[301,68,76,64],[320,63,72,61],[346,5]]);
  // The rigid thigh rolls underneath the waistband. Blend its upper edge
  // towards the hip normal so the join reads as a fold when the leg is down.
  const {position,normal}=pants.attributes;
  for(let i=0;i<position.count;i++){
    const t=T.MathUtils.smoothstep(position.getY(i),267,300);
    const n=V(position.getX(i)*.55,-12,position.getZ(i)).normalize();
    const v=V().fromBufferAttribute(normal,i).lerp(n,t).normalize();
    normal.setXYZ(i,v.x,v.y,v.z);
  }
  band(0xe8641b,s*77,144,0,64,64,9);
  if(s<0) {
    leg(ivory,[[187,61],[192,66,69,76],[218,67,73,73],[245,68,75,71],[250,62,70,70]]);
    leg(charcoal,[[201,65,68,75],[204,69,74,75],[226,70,76,73],[230,66,72,72]]);
    box(0x242530,-146,219,0,41,86,75,10);
    box(0x484651,-165,235,0,13,48,77,6);
    oval(steel,-172,220,0,3,6,6,8);
  }
  leg(charcoal,[[18,48,61],[57,51,56],[83,45],[111,46],[139,46],[147,34]]);
  band(0x21222b,s*77,108,0,49,50,14);
  lathe(0x212028,[[0,1,1,s*80,27],[0,47,84,s*80,27],[3,55,91,s*80,27],[14,57,93,s*80,27],
    [20,54,90,s*80,27],[21,1,1,s*80,27]],24,.72);
  box(skin,s*80,30,57,91,23,85,10);
  for(let j=0;j<5;j++) oval(skin,s*(48+j*16),33,99-2*j,12-j,15-j,15,10);
  // Open toe boot upper and raised instep strap.
  lathe(charcoal,[[19,54,68,s*80,16],[37,53,66,s*80,16],[55,51,64,s*80,13],
    [77,47,52,s*79,4],[83,42,44,s*77,0]],20,.78);
  stroke(0x4d4c57,4,[[s*31,26,73],[s*43,52,73],[s*80,57,77],[s*117,52,73],[s*129,26,73]]);
}

}

// The origin of the racket sits inside the palm on both rigs.
const racket = new T.Group();
racket.name='Racket';
racket.position.set(-.197,.370,.030);
if (athletic) {
  racket.position.set(-athlete.wristX, athlete.wristY, athlete.wristZ);
  racket.scale.setScalar(athlete.racket);
}
racket.rotation.z=PI/10;
scene.add(racket);
part('Handle',racket);
lathe(0x282734,[[-84,1],[-83,20],[-76,21],[-69,16],[76,16],[86,11],[88,4]],12);
for (const y of [-73,75]) band(0xf9422a,0,y,0,19,19,9,12);
lathe(0x495265,[[80,6],[257,5],[266,11],[274,8]],12);
part('RacketFrame',racket);
const hoop = Array.from({length:40},(_,i)=>[75*cos(i*PI/20),365+95*sin(i*PI/20),0]);
stroke((c,x,y)=>c.setHex(y>412||y<310 ? 0xff4e26 : 0x27364a),8.5,hoop,64,10,true);
part('Strings',racket);
for(let i=-6;i<=6;i++) {
  const y=365+i*14, w=75*sqrt(1-((y-365)/95)**2);
  stroke(ivory,1.25,[[-w,y,0],[w,y,0]],1,5);
}
for(let i=-5;i<=5;i++) {
  const x=i*13,h=95*sqrt(1-(x/75)**2);
  stroke(ivory,1.25,[[x,365-h,0],[x,365+h,0]],1,5);
}

let tris=0;
for(const [group,batches] of parts) {
  if (group.parent === scene) bakeOcclusion([...batches.values()].flat());
  for (const [material,geometries] of batches) {
    const mesh = new T.Mesh(mergeGeometries(geometries),material);
    mesh.geometry.scale(.001,.001,.001);
    tris+=mesh.geometry.index.count/3;
    group.add(mesh);
  }

}
// Node has Blob but the Three.js binary writer uses the FileReader event API.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const glb=await new GLTFExporter().parseAsync(scene,{binary:true});
// The athlete is the body that scripts/characters/assemble.mjs dresses for the game.
const asset = athletic ? 'athlete-body' : 'naruto';
writeFileSync(new URL('../assets/reference-models/'+asset+'.glb',import.meta.url),new Uint8Array(glb));
console.log(scene.name, tris, 'triangles,',glb.byteLength,'bytes');

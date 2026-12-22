import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const BASE = 'f472b3337227fab0cb4a76ac08aa2512b67d1c289281b66ebc311f5a23d0c482';
const source = readFileSync(new URL('../public/models/athlete.glb', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
if (hash(source) !== BASE) throw new Error('B04 canonical Kai input changed');
const out = process.argv[2] ? resolve(process.argv[2]) : new URL('../public/models/roster/', import.meta.url);
mkdirSync(out, { recursive: true });
const path = n => typeof out === 'string' ? join(out,n) : new URL(n,out);

globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(x => { this.result=x; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(x => { this.result='data:'+blob.type+';base64,'+Buffer.from(x).toString('base64'); this.onloadend?.(); }); }
};
const assets = {
  mai: { hair:0x26202a, strand:0x38303a, iris:0x594438, liner:0x34212b, band:0xe66d87, jaw:.92, eye:.92, type:'pony' },
  jerry: { hair:0x2b2525, strand:0x3d3130, iris:0x70482f, liner:0x382727, band:0xffa950, jaw:1.06, eye:.78, type:'wave' },
  bona: { hair:0x687ca3, strand:0x8396b8, iris:0x675cb0, liner:0x293650, band:0x55d2cb, jaw:.96, eye:1.04, type:'bob' },
};
const V = (...v) => new T.Vector3(...v);
const unit = value => value/1000;
const mat = (name,color) => new T.MeshStandardMaterial({name,color,roughness:.8});
const skin = mat('RosterSkin',0xf4b17c), ear=mat('RosterSkinShade',0xce855c), ivory=mat('RosterEyeWhite',0xfff7ee);
const pupil=mat('RosterEyePupil',0x111a27), glint=mat('RosterEyeGlint',0xffffff), lip=mat('RosterLip',0x93454a);
function add(root,name,g,m){const mesh=new T.Mesh(g,m);mesh.name=name;root.add(mesh);return mesh;}
function egg(root,name,m,[x,y,z],[a,b,c],tilt=0){
 return add(root,name,new T.SphereGeometry(1,20,14).scale(unit(a),unit(b),unit(c)).rotateZ(tilt).translate(unit(x),unit(y),unit(z)),m);
}
function curve(root,name,m,r,points){
 const line=new T.CatmullRomCurve3(points.map(p=>V(...p.map(unit))));
 return add(root,name,new T.TubeGeometry(line,Math.max(10,points.length*5),unit(r),8,false),m);
}
function loft(root,name,m,rows,samples,fn) {
 const pos=[],idx=[];
 for(let i=0;i<rows.length;i++)for(let k=0;k<samples;k++){
  pos.push(...fn(rows[i],k/samples*(2*Math.PI)).map(unit));
  if(i===0) continue;
  const a=(i-1)*samples+k,b=(i-1)*samples+(k+1)%samples;
  idx.push(a,b,a+samples,b,b+samples,a+samples);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
 return add(root,name,g,m);
}
function lock(root,name,m,points,width,depth) {
 const path=new T.CatmullRomCurve3(points.map(p=>V(...p)));
 return loft(root,name,m,Array.from({length:16},(_,i)=>i/15),18,(u,t)=>{
   const center=path.getPoint(u), along=path.getTangent(u).normalize();
   const cross=new T.Vector3(1,0,0).cross(along).normalize(), lateral=along.clone().cross(cross).normalize();
   const taper=(.005+.995*Math.pow(Math.sin(Math.PI*(.22+.78*u)),.82));
   return center.addScaledVector(lateral,Math.cos(t)*width*taper).addScaledVector(cross,-Math.sin(t)*depth*taper).toArray();
 });
}
function head(root, style) {
 const hair=mat('RosterHair',style.hair), strand=mat('RosterHairLight',style.strand);
 const iris=mat('RosterIris',style.iris), liner=mat('RosterLine',style.liner), accent=mat('RosterAccent',style.band);
 const rows=[[804,1,2,26],[811,30,33,25],[823,45,51,17],[841,60,64,10],[867,69,74,6],[892,70,77,3],[919,68,75,0],[944,58,65,0],[962,29,35,0],[966,1,1,0]]
   .map(([y,x,z,d])=>[y,x*(y<870?style.jaw:1),z,d]);
 loft(root,'Face',skin,rows,48,([y,x,z,d],t)=>[x*Math.sin(t),y,d+z*Math.cos(t)]);
 const surf=(x,y) => {
  const i=rows.findIndex(r=>r[0]>=y), a=rows[i-1], b=rows[i], q=(y-a[0])/(b[0]-a[0]);
  const interp=j=>a[j]+(b[j]-a[j])*q;
  return interp(3)+interp(2)*Math.sqrt(Math.max(0,1-(x/interp(1))**2));
 };
 for(const side of [-1,1]){
  egg(root,'Ear',skin,[side*68,861,-.5],[10,17,10],side*.13);
  egg(root,'EarShade',ear,[side*73,863,6],[4,9,6],side*.13);
  const eyeY=style.type==='wave'?872:874, eyeX=side*(style.type==='bob'?27:29);
  const draw=(name,m,x,y,w,h,d)=>loft(root,name,m,[1,.82,.54,.25,.002],24,(q,t)=>{
   const X=x+w*q*Math.sin(t),Y=y-h*q*Math.cos(t)+(X-x)*side*.12;
   return [X,Y,surf(X,Y)+d+1-q*q];
  });
  const h=10.5*style.eye;
  draw('EyeEdge',liner,eyeX,eyeY,17,h+1.6,1.2);
  draw('EyeWhite',ivory,eyeX,eyeY-.2,15.4,h,2);
  draw('Iris',iris,eyeX-side*2,eyeY,7.8,h*.9,3.2);
  draw('Pupil',pupil,eyeX-side*2,eyeY,4.6,h*.68,4.1);
  draw('Glint',glint,eyeX-3,eyeY+3.8,2,2.2,4.9);
  const brow=style.type==='wave'?[[12,890],[25,895],[37,894],[46,891]]:[[12,889],[25,894],[39,893],[46,888]];
  curve(root,'Brow',liner,style.type==='wave'?2.7:1.9,brow.map(([x,y])=>[x*side,y,surf(x,y)+2.2]));
  if(style.type==='pony')egg(root,'Stud',accent,[side*74,851,9],[3,3,2.7]);
 }
 egg(root,'Nose',skin,[0,852,76],[5,5,5.4]);
 const mouth = style.type==='wave'?[[-13,836],[-5,831],[5,831],[14,836]]:style.type==='bob'?[[-11,832],[-3,830],[6,831],[13,834]]:[[-13,834],[-4,830],[4,830],[13,834]];
 curve(root,'Smile',lip,style.type==='wave'?1.8:1.5,mouth.map(([x,y])=>[x,y,surf(x,y)+1.6]));
 // The crown shell shares the approved proportions but has a distinct lower silhouette.
 const sideLength=style.type==='bob'?830:style.type==='pony'?860:896;
 loft(root,'HairCap',hair,[[0,.95],[.07,.995],[.18,1.03],[.36,1.055],[.48,1.055],[.61,1.025],[.72,.963],[.81,.86],[.89,.73],[.946,.55],[.98,.35],[1,.02]],56,([u,r],t)=>{
  const front=Math.cos(t), edge=sideLength+Math.max(front,0)*(style.type==='wave'?36:65);
  return [74*r*Math.sin(t),edge+(985-edge)*u,83*r*front-8];
 });
 if(style.type==='pony'){
  // Preserve the pony silhouette and coral tie of the legacy Mai design.
  egg(root,'PonyRoot',hair,[0,924,-79],[36,37,24]);
  egg(root,'HairTie',accent,[0,947,-101],[18,13,13],-.25);
  curve(root,'PonyTail',hair,18,[[0,947,-112],[3,929,-139],[8,892,-135],[10,863,-113],[16,842,-103]]);
  curve(root,'PonyHighlight',strand,4,[[10,946,-117],[15,925,-148],[16,890,-145],[19,858,-123]]);
  for(let k=-2;k<=2;k++)lock(root,'SweptFringe',k===0?strand:hair,[[k*14-8,980-2*Math.abs(k),31],[k*14-1,960,65],[k*14+16,933,73],[k*12+31,922+3*k,63]],17,10);
 } else if(style.type==='wave'){
  // Offset quiff and close undercut; asymmetric forehead reads from match camera.
  for(let k=-3;k<=3;k++)lock(root,'WaveQuiff',k===0?strand:hair,[[k*15-3,968,-34],[k*14-7,992+Math.cos(k)*7,14],[k*13+9,992+2*k,44],[k*12+25,967+2*k,69]],19,12);
  for(const z of [12,32,53])curve(root,'TempleFade',strand,1.65,[[-70,905,z],[-72,914,z-7],[-70,918,z-14]]);
 } else {
  // Silver-blue bob, asymmetric blunt ends and teal sports clip.
  for(const side of [-1,1]){
   egg(root,'BobOutline',hair,[side*60,885,-5],[20,51,35],side*.18);
   curve(root,'BobLight',strand,4,[[side*51,946,26],[side*68,917,24],[side*70,884,18],[side*58,858,18]]);
  }
  for(let k=-3;k<=3;k++)lock(root,'SilverFringe',k===0?strand:hair,[[k*14+8,982,1],[k*14+13,975,43],[k*14+4,945+3*k,71],[k*12-17,922+3*k,77]],16,10);
  curve(root,'BonaClip',accent,3.4,[[41,931,67],[51,927,64],[60,921,60]]);
 }
}
function batchHead(root){
  const groups=new Map();
  for(const mesh of [...root.children]){
    const material=mesh.material, geometry=mesh.geometry;
    geometry.deleteAttribute('uv');
    if(!groups.has(material))groups.set(material,[]);
    groups.get(material).push(geometry);
  }
  root.clear();
  for(const [material,geometries] of groups){
    const merged=mergeGeometries(geometries);
    if(!merged)throw new Error('Cannot batch '+material.name);
    add(root,material.name,merged,material);
  }
}
const manifest={revision:1,source:'procedural roster heads on approved athlete rig; legacy Mai consulted only for silhouette',bodySourceSha256:BASE,variants:{}};
for(const [id,style] of Object.entries(assets)){
 const gltf=await new GLTFLoader().parseAsync(source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength),'');
 const base=gltf.scene, court=new T.Scene();
 court.name='Court_Roster_'+id;court.userData={gameReady:true,rosterId:id,sourceRevision:1};
 for(const child of [...base.children])court.add(child);
 const mesh=court.getObjectByName('Head');
 if(!mesh)throw new Error('Canonical head attachment is missing');
 mesh.clear();
 head(mesh,style);
 batchHead(mesh);
 const glb=await new GLTFExporter().parseAsync(court,{binary:true,onlyVisible:true});
 const bytes=new Uint8Array(glb), file=id+'.glb';
 manifest.variants[id]={file,bytes:bytes.length,sha256:hash(bytes),hair:style.type};
 writeFileSync(path(file),bytes);
}
writeFileSync(path('source-manifest.json'),JSON.stringify(manifest,null,2)+'\n');

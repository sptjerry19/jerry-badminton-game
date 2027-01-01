import * as THREE from 'three';
import type {HumanRest} from '../player/HumanBody';
import type {WardrobeItem} from './WardrobeCatalog';

/** Join closed outlines, lowest first, into one skin, in one colour that contact shades from above. */
function skin<Row>(paint:number,rows:readonly Row[],sides:number,point:(row:Row,angle:number)=>[number,number,number]):THREE.BufferGeometry{
 const at:number[]=[],index:number[]=[];
 rows.forEach((row,i)=>{
  for(let j=0;j<sides;j++){
   at.push(...point(row,j*2*Math.PI/sides).map(mm=>mm/1000));
   if(i===0)continue;
   const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides;
   index.push(a,b,a+sides,b,b+sides,a+sides);
  }
 });
 const shape=new THREE.BufferGeometry();
 shape.setAttribute('position',new THREE.Float32BufferAttribute(at,3));shape.setIndex(index);shape.computeVertexNormals();
 const normal=shape.getAttribute('normal'),color=new THREE.Color(paint),shades:number[]=[];
 for(let i=0;i<normal.count;i++){
  const lit=1-.26*Math.max(0,normal.getY(i));shades.push(color.r*lit,color.g*lit,color.b*lit);
 }
 shape.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
 return shape;
}

/** Rows of a band worn on a limb or the head: place along the axis from 0 to 1, height above the skin in metres. */
type Profile=readonly (readonly [at:number,out:number])[];
/**
 * A band that follows the skin under it: every point stands `out` off the widest skin met in its direction from the axis.
 * The axis runs from `from` to `to`, in model metres.
 */
function wrap(paint:number,under:readonly THREE.BufferGeometry[],from:THREE.Vector3,to:THREE.Vector3,rows:Profile,sides=32):THREE.BufferGeometry{
 const axis=to.clone().sub(from),length=axis.length(),right=new THREE.Vector3(1,0,0);axis.normalize();
 right.addScaledVector(axis,-right.dot(axis)).normalize();
 const front=new THREE.Vector3().crossVectors(right,axis),p=new THREE.Vector3(),step=2*Math.PI/sides;
 const [first,last]=[rows[0]![0],rows.at(-1)![0]].sort((a,b)=>a-b) as [number,number],near:[number,number,number][]=[];
 for(const g of under){
  const at=g.getAttribute('position');
  for(let i=0;i<at.count;i++){
   p.fromBufferAttribute(at,i).sub(from);const t=p.dot(axis)/length;
   if(t>first-.12&&t<last+.12)near.push([t,Math.atan2(p.dot(right),p.dot(front)),Math.hypot(p.dot(right),p.dot(front))]);
  }
 }
 const radius=(t:number,a:number)=>{
  // Few vertices lie exactly here, so look a little further until some do.
  for(let reach=1;reach<8;reach++){
   let wide=0;for(const [u,b,r] of near)if(Math.abs(u-t)<.06*reach&&Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<step*reach)wide=Math.max(wide,r);
   if(wide)return wide;
  }
  throw new Error('No skin under the accessory');
 };
 const girth=rows.map(([t])=>{const ring=Array.from({length:sides},(_,j)=>radius(t,j*step));return ring.map((r,j)=>(ring[(j+sides-1)%sides]!+2*r+ring[(j+1)%sides]!)/4);});
 return skin(paint,rows,sides,([t,out],a)=>{
  const r=girth[rows.findIndex(row=>row[0]===t&&row[1]===out)]![Math.round(a/step)%sides]!+out;
  p.copy(from).addScaledVector(axis,t*length).addScaledVector(right,r*Math.sin(a)).addScaledVector(front,r*Math.cos(a));
  return [p.x*1000,p.y*1000,p.z*1000];
 });
}
/** Towelling from one end to the other: tucked edges and a soft swell. */
const swell=(from:number,to:number,thick:number):Profile=>[[0,-.001],[.02,thick*.7],[.15,thick],[.5,thick*1.1],[.85,thick],[.98,thick*.7],[1,-.001]].map(([k,out])=>[from+(to-from)*k!,out!] as const);
const limb=(p:readonly [number,number,number],side:1|-1)=>new THREE.Vector3(p[0]*side,p[1],p[2]);

/** A sweatband above the hand. `side` is 1 for the left arm, -1 for the right. */
export function wristbandShape(item:WardrobeItem,side:1|-1,under:readonly THREE.BufferGeometry[],rest:HumanRest):THREE.BufferGeometry[]{
 const from=limb(rest.E,side),to=limb(rest.W,side);
 return [wrap(item.dye!,under,from,to,swell(.62,.9,.0026)),wrap(item.trim!,under,from,to,swell(.73,.79,.0034))];
}
/** A long sock over the short one, ending under the knee so the joint still folds. */
export function sockShape(item:WardrobeItem,side:1|-1,under:readonly THREE.BufferGeometry[],rest:HumanRest):THREE.BufferGeometry[]{
 const from=limb(rest.ankle,side),to=limb(rest.knee,side);
 const rows:Profile=[[.24,.0005],[.27,.0016],...[.34,.42,.5,.58,.66,.74,.8].map(t=>[t,.0016] as const),[.84,.0022],[.85,-.001]];
 return [wrap(item.dye!,under,from,to,rows),...[.71,.77].map(t=>wrap(item.trim!,under,from,to,[[t,.0010],[t+.002,.0024],[t+.030,.0024],[t+.032,.0010]]))];
}
/** Where a headband sits on this head: its height, then half width, half depth and middle of the skull; from the model file. */
export interface HeadBand{readonly y:number;readonly x:number;readonly z:number;readonly cz:number}
/** Lay hair that would stick through the headband flat beneath it. What stands well clear, like a ponytail, stays. */
export function pressUnderHeadband(hair:THREE.BufferGeometry,band:HeadBand):void{
 const at=hair.getAttribute('position'),half=.0125,clear=1.5;
 for(let i=0;i<at.count;i++){
  const off=Math.abs(at.getY(i)-band.y)/half;if(off>1.5)continue;
  const x=at.getX(i),z=at.getZ(i)-band.cz,out=Math.hypot(x/band.x,z/band.z),most=off<1?.97:.97+(off-1)*.5;
  if(out>most&&out<clear)at.setXYZ(i,x*most/out,at.getY(i),z*most/out+band.cz);
 }
}
/** A sweatband round the forehead. */
export function headbandShape(item:WardrobeItem,band:HeadBand):THREE.BufferGeometry[]{
 const ring=(paint:number,height:number,over:number)=>skin(paint,[[-.5,-.6],[-.5,.3],[-.35,.9],[0,1],[.35,.9],[.5,.3],[.5,-.6]] as const,56,
  ([dy,k],a)=>[(band.x+over*k)*1000*Math.sin(a),(band.y+dy*height)*1000,(band.cz+(band.z+over*k)*Math.cos(a))*1000]);
 return [ring(item.dye!,.021,.0024),ring(item.trim!,.005,.0032)];
}
/** Give a shape that is worn on `body` all that `body` carries: the bones of the nearest skin and a plain spot of the picture. */
export function followSkin(shape:THREE.BufferGeometry,body:THREE.BufferGeometry):THREE.BufferGeometry{
 const at=shape.getAttribute('position'),on=body.getAttribute('position'),index=body.getAttribute('skinIndex'),weight=body.getAttribute('skinWeight');
 if(body.getAttribute('uv'))shape.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(at.count*2),2));
 if(!index||!weight)return shape;
 const ids=new Uint8Array(at.count*4),ks=new Uint8Array(at.count*4),near=new Uint32Array(at.count);
 for(let i=0;i<at.count;i++){
  let least=Infinity;
  for(let j=0;j<on.count;j++){const d=(at.getX(i)-on.getX(j))**2+(at.getY(i)-on.getY(j))**2+(at.getZ(i)-on.getZ(j))**2;if(d<least){least=d;near[i]=j;}}
  for(let k=0;k<4;k++){ids[i*4+k]=index.getComponent(near[i]!,k);ks[i*4+k]=Math.round(weight.getComponent(near[i]!,k)*255);}
 }
 shape.setAttribute('skinIndex',new THREE.BufferAttribute(ids,4));shape.setAttribute('skinWeight',new THREE.BufferAttribute(ks,4,true));
 return shape;
}
/** Tongues of the flame print: points as [hundredths of a radian from the chest's middle, height in model millimetres], then half widths. */
const flames=[
 {at:[[-60,481],[-15,488],[35,512],[72,552],[104,606]],wide:[4,13,19,12,.3]},
 {at:[[-190,486],[-140,487],[-95,496],[-52,511],[-12,546]],wide:[.3,5,11,13,.3]},
 {at:[[-70,494],[-34,502],[4,524],[34,574]],wide:[6,13,12,.3]},
 {at:[[-10,500],[28,516],[54,550],[76,600]],wide:[6,13,11,.3]},
] as const;
/** How the flames lie on the folds of a loose shirt: points along and across a tongue, and how far off the cloth, in metres, the first one and each next. */
const flameLay={steps:56,across:12,off:.0017,layer:.0002};
/** Finds the outside of a shirt at an angle round the body and a height, or null beside the cloth. Only cloth at that height is searched, which keeps a dense print quick. */
function outsideOf(shirt:THREE.BufferGeometry):(angle:number,y:number)=>{point:THREE.Vector3;normal:THREE.Vector3}|null{
 const at=shirt.getAttribute('position'),index=shirt.getIndex()!,slab=.004,from=.3,rows=new Map<number,THREE.Triangle[]>(),ray=new THREE.Ray(),hit=new THREE.Vector3();
 for(let i=0;i<index.count;i+=3){
  const t=new THREE.Triangle().setFromAttributeAndIndices(at,index.getX(i),index.getX(i+1),index.getX(i+2)),ys=[t.a.y,t.b.y,t.c.y];
  for(let row=Math.floor(Math.min(...ys)/slab);row<=Math.floor(Math.max(...ys)/slab);row++)(rows.get(row)??rows.set(row,[]).get(row)!).push(t);
 }
 return (angle,y)=>{
  ray.origin.set(from*Math.sin(angle),y,from*Math.cos(angle));ray.direction.set(-Math.sin(angle),0,-Math.cos(angle));
  let least=Infinity,best:THREE.Triangle|null=null;const point=new THREE.Vector3();
  for(const t of rows.get(Math.floor(y/slab))??[]){if(!ray.intersectTriangle(t.a,t.b,t.c,false,hit))continue;const d=hit.distanceTo(ray.origin);if(d<least){least=d;best=t;point.copy(hit);}}
  if(!best)return null;
  const normal=best.getNormal(new THREE.Vector3());if(normal.dot(ray.direction)>0)normal.negate();
  return {point,normal};
 };
}
/** White flames licking up from the hem, laid on the given shirt. */
export function flamePrint(shirt:THREE.BufferGeometry,paint:number):THREE.BufferGeometry[]{
 const outside=outsideOf(shirt);
 const color=new THREE.Color(paint),{steps}=flameLay,across=Array.from({length:flameLay.across+1},(_,i)=>i*2/flameLay.across-1);
 // The flames rise from the hem, which every cut of shirt has at its own height: the lowest edge met all the way round.
 let low=0;shirt.computeBoundingBox();const {min}=shirt.boundingBox!;
 for(let k=0;k<24;k++){
  const a=-1.95+3.05*k/23;let y=min.y+.001;
  while(y<min.y+.12&&!outside(a,y))y+=.002;
  low=Math.max(low,y+.002);
 }
 const shapes=flames.map(({at,wide},layer)=>{
  const path=new THREE.CatmullRomCurve3(at.map(([u,y])=>new THREE.Vector3(u,y))),width=new THREE.SplineCurve(wide.map((w,i)=>new THREE.Vector2(i,w)));
  const position:number[]=[],normal:number[]=[],index:number[]=[],rgb:number[]=[];
  for(let i=0;i<=steps;i++){
   const p=path.getPoint(i/steps),way=path.getTangent(i/steps),w=Math.max(.2,width.getPoint(i/steps).y);
   for(const k of across){
    const a=(p.x-way.y*w*k)/100,y=Math.max(low,p.y/1000+way.x*w*k/1000);
    const hit=outside(a,y);
    if(!hit)throw new Error('The flame print misses the shirt');
    const n=hit.normal;
    position.push(...hit.point.addScaledVector(n,flameLay.off+layer*flameLay.layer).toArray());normal.push(...n.toArray());rgb.push(color.r*.94,color.g*.94,color.b*.94);
   }
   if(i)for(let j=0;j<across.length-1;j++){const b=i*across.length+j,q=b-across.length;index.push(q,b,q+1,q+1,b,b+1);}
  }
  const v=(n:number)=>new THREE.Vector3().fromArray(position,n*3),mid=Math.floor(index.length/6)*3,o=v(index[mid]!);
  const facing=v(index[mid+1]!).sub(o).cross(v(index[mid+2]!).sub(o)).dot(new THREE.Vector3().fromArray(normal,index[mid]!*3));
  if(facing<0)index.reverse();
  const shape=new THREE.BufferGeometry().setIndex(index);
  for(const [name,values] of [['position',position],['normal',normal],['color',rgb]] as const)shape.setAttribute(name,new THREE.Float32BufferAttribute(values,3));
  return shape;
 });
 return shapes;
}

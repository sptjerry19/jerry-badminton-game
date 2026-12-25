import * as THREE from 'three';
import type {WardrobeItem} from './WardrobeCatalog';

/** One section of a tube in model millimetres: height, radius X, radius Z, centre X, centre Z. */
type Section=readonly [y:number,rx:number,rz:number,x:number,z:number];

/** Join closed outlines, lowest first, into one skin, coloured and shaded like the parts baked by scripts/build-naruto.mjs. */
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
const tube=(paint:number,rows:readonly Section[],sides=28)=>
 skin(paint,rows,sides,([y,rx,rz,x,z],a)=>[x+rx*Math.sin(a),y,z+rz*Math.cos(a)]);

/** A sweatband over the short band that every forearm already has. `side` is 1 for the left arm, -1 for the right. */
export function wristbandShape(item:WardrobeItem,side:1|-1):THREE.BufferGeometry[]{
 const x=side*156.5;
 return [
  tube(item.dye!,[[494,22,22,x,24],[496,27,27,x,23.5],[500,29.5,29.5,x,22.5],[533,29.5,29.5,x,14],[537,27,27,x,13],[539,22,22,x,12.5]]),
  tube(item.trim!,[[511,29,29,x,19.6],[512,30.4,30.4,x,19.4],[521,30.4,30.4,x,17],[522,29,29,x,16.8]]),
 ];
}
/** A long sock over the short one, ending under the knee so the joint still folds. */
export function sockShape(item:WardrobeItem,side:1|-1):THREE.BufferGeometry[]{
 const x=(value:number)=>side*value;
 const stripe=(y:number)=>tube(item.trim!,[[y,37.5,40.5,x(60),-6.3],[y+1,39.4,42.4,x(60),-6.3],[y+7,39.4,42.4,x(60),-6.2],[y+8,37.5,40.5,x(60),-6.2]]);
 return [
  tube(item.dye!,[[47,24.5,26.5,x(62),0],[104,28.5,32.5,x(62),-3.5],[126,33,36,x(62),-5],[164,37,40.5,x(61),-6.6],
   [196,38,41,x(60),-6],[204,38,41,x(60),-5.4],[207,36,39,x(60),-5],[208,30,33,x(60),-4.6]]),
  stripe(178),stripe(190),
 ];
}
/** Outline of the headband at its widest, in model millimetres. */
const band={y:917.5,height:35,rx:83,rz:92,z:-3} as const;
/** Lay hair and clips that would stick through the headband flat beneath it. What stands well clear, like a ponytail, stays. */
export function pressUnderHeadband(head:THREE.BufferGeometry):void{
 const at=head.getAttribute('position'),under=.95,flat=1.1,clear=1.25;
 for(let i=0;i<at.count;i++){
  if(Math.abs(at.getY(i)*1000-band.y)>band.height/2)continue;
  const x=at.getX(i)*1000,z=at.getZ(i)*1000-band.z,out=Math.hypot(x/band.rx,z/band.rz);
  if(out<=under||out>=clear)continue;
  const k=Math.max(under,clear-(clear-out)*(clear-under)/(clear-flat))/out;
  at.setXYZ(i,x*k/1000,at.getY(i),(z*k+band.z)/1000);
 }
}
/** A sweatband round the forehead. `knot` repeats the knot and two tails that the model's own headband ends in, a little larger so they cover it. */
export function headbandShape(item:WardrobeItem,knot:boolean):THREE.BufferGeometry[]{
 const ring=(paint:number,height:number,over:number)=>{
  const h=height/2;
  return tube(paint,([[-h,.9],[-h,.975],[-h+3,1],[h-3,1],[h,.975],[h,.9]] as const)
   .map(([dy,k])=>[band.y+dy,(band.rx+over)*k,(band.rz+over)*k,0,band.z] as const),56);
 };
 const parts=[ring(item.dye!,band.height,0),ring(item.trim!,8,1)];
 if(!knot)return parts;
 parts.push(skin(item.dye!,[[-1,.05],[-.8,.6],[-.4,.92],[0,1],[.4,.92],[.8,.6],[1,.05]] as const,16,
  ([u,r],a)=>[-6+20*r*Math.sin(a),912+15*u,-91+12*r*Math.cos(a)]));
 for(const side of [1,-1])parts.push(skin(item.dye!,[[1.05,.1],[1.04,9.5],[.8,11.5],[.4,12.5],[0,10.5]] as const,12,
  ([t,r],a)=>[-6+side*23*t+r*Math.sin(a),911-(side===1?31:48)*t+5*Math.sin(Math.PI*Math.min(1,t)),-89-45*t+Math.min(r,5.2)*Math.cos(a)]));
 return parts;
}

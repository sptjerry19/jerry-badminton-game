import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {flamePrint,headbandShape,pressUnderHeadband,sockShape,wristbandShape} from './AccessoryShapes';
import {gearPaints,repaint,type GearBase} from './GearPaint';
import {wardrobeItem,type Outfit,type WardrobeItem,type WardrobeSlot} from './WardrobeCatalog';

/** The shuttle trail is no part of the body; see `ShuttleTrail`. */
type BodySlot=Exclude<WardrobeSlot,'trail'>;
interface Binding {
 mesh:THREE.Mesh;
 geometry:THREE.BufferGeometry;
 material:THREE.Material;
 headPivot?:THREE.Vector3;
 /** The shirt under this mesh, on which a print is laid. */
 printOn?:THREE.BufferGeometry;
 /** Shapes worn on this mesh and drawn in the same call; `body` is a copy that may be reshaped to fit under them. */
 accessory?:(item:WardrobeItem,body:THREE.BufferGeometry)=>THREE.BufferGeometry[];
 variants:Map<string,{geometry:THREE.BufferGeometry;material:THREE.Material}>;
}
function meshes(node:THREE.Object3D|undefined):THREE.Mesh[]{
 const out:THREE.Mesh[]=[];
 node?.traverse(o=>{if(o instanceof THREE.Mesh&&!Array.isArray(o.material))out.push(o);});
 return out;
}

/**
 * A fitting touches only canonical render meshes. Grip, pivots, racket-face
 * collision anchor, pose, hit radius and contact calculations stay untouched.
 */
export class WardrobeLook{
 private readonly parts:Record<BodySlot,Binding[]>;
 /** Brightness of the vertex-coloured cloth, shared by every accessory. */
 private readonly cloth=new THREE.Color(1,1,1);
 /** Base paints of a character with a kit of his own. */
 private paints:GearBase={};
 constructor(root:THREE.Object3D){
  root.traverse(o=>{if(o.userData.gearPaints)this.paints=o.userData.gearPaints as GearBase;});
  const bind=(mesh:THREE.Mesh,head?:THREE.Vector3):Binding=>({
   mesh,geometry:mesh.geometry,material:mesh.material as THREE.Material,headPivot:head,variants:new Map(),
  });
  root.updateWorldMatrix(true,true);
  const strings=root.getObjectByName('Strings'),frame=root.getObjectByName('RacketFrame');
  const box=strings?new THREE.Box3().setFromObject(strings):new THREE.Box3();
  const center=box.isEmpty()?null:box.getCenter(new THREE.Vector3());
  const jackets=meshes(root).filter(m=>(m.material as THREE.Material).name==='Jacket');
  // Long sleeves and trousers reach over the next joint; they belong to the shirt and the pants, not to the wristband or socks.
  const trousers=meshes(root).filter(m=>/^Trousers/.test(m.name));
  const worn=(name:string,shape:(item:WardrobeItem,side:1|-1)=>THREE.BufferGeometry[])=>([['_L',1],['_R',-1]] as const)
   .flatMap(([suffix,side])=>meshes(root.getObjectByName(name+suffix)).filter(m=>!jackets.includes(m)&&!trousers.includes(m)).map((m):Binding=>({...bind(m),accessory:item=>shape(item,side)})));
  // Plain skin comes first in every head, then face and hair. Kai also has a knotted headband of his own, which a worn one replaces.
  const [head,...details]=meshes(root.getObjectByName('Head')).map(m=>bind(m)),knot=details.some(part=>part.mesh.name==='OwnHeadband');
  const cloths=(name:string)=>meshes(root.getObjectByName(name)).filter(m=>!jackets.includes(m));
  this.parts={
   racket:[...[...meshes(frame),...meshes(strings)].map(m=>bind(m,center?m.worldToLocal(center.clone()):undefined)),
    ...meshes(root.getObjectByName('Handle')).map(m=>bind(m))],
   shoes:[...meshes(root.getObjectByName('Shoe_L')),...meshes(root.getObjectByName('Shoe_R'))].map(m=>bind(m)),
   pants:[...['ShortsHip','Leg_L','Leg_R'].flatMap(name=>meshes(root.getObjectByName(name))),...trousers].map(m=>bind(m)),
   shirt:[...jackets.map(m=>bind(m)),...cloths('Torso').map((m):Binding=>({...bind(m),printOn:jackets.find(j=>j.parent===m.parent)?.geometry})),
    ...[...cloths('Arm_L'),...cloths('Arm_R')].map(m=>bind(m))],
   wristband:worn('Forearm',wristbandShape),socks:worn('Shin',sockShape),
   headband:head?[{...head,accessory:item=>headbandShape(item,knot)},
    ...details.map((part):Binding=>({...part,accessory:(_,body)=>{
     // Kai's fringe hangs over the band on purpose.
     // A hat comes off for it too.
     if(part.mesh.name==='OwnHeadband'||part.mesh.name==='OwnHat')body.setIndex([]);else if(!knot)pressUnderHeadband(body);
     return [];
    }}))]:[],
  };
  const cloth=this.parts.wristband[0]?.material;
  if(cloth instanceof THREE.MeshStandardMaterial)this.cloth.copy(cloth.color);
 }
 /** Verify the actual imported model exposes all supported canonical surfaces. */
 get ready():boolean{return Object.values(this.parts).every(parts=>parts.length>0)&&this.parts.racket.filter(p=>p.headPivot!==undefined).length>1;}

 /** Apply the selected visible style, including unowned items in preview only. */
 apply(outfit:Outfit):void{
  for(const [slot,parts] of Object.entries(this.parts) as [BodySlot,Binding[]][]){
   const item=wardrobeItem(slot,outfit[slot]);
   for(const part of parts){
    const rendered=item?.dye!==undefined||item?.paint||item?.visibleHeadScale!==undefined?this.variant(part,item):part;
    part.mesh.geometry=rendered.geometry;part.mesh.material=rendered.material;
   }
  }
 }

 /** Reset mesh bindings and free only cosmetic copies that this controller owns. */
 dispose():void{
  for(const part of Object.values(this.parts).flat()){
   part.mesh.geometry=part.geometry;part.mesh.material=part.material;
   for(const variant of part.variants.values()){
    if(variant.geometry!==part.geometry)variant.geometry.dispose();
    if(variant.material!==part.material)variant.material.dispose();
   }
   part.variants.clear();
  }
 }

 private variant(part:Binding,item:WardrobeItem){
  const prior=part.variants.get(item.id);if(prior)return prior;
  let {geometry,material}=part;
  if(part.accessory){
   const out=this.dress(part,part.accessory,item);part.variants.set(item.id,out);return out;
  }
  if(item.visibleHeadScale&&part.headPivot){
   const p=part.headPivot,k=item.visibleHeadScale;
   geometry=geometry.clone();geometry.translate(-p.x,-p.y,-p.z).scale(k,k,k).translate(p.x,p.y,p.z);
  }
  if(material.name==='Jacket'){
   if(item.dye!==undefined&&material instanceof THREE.MeshStandardMaterial){
    const own=material.clone();own.color.set(item.dye).multiplyScalar(1.65);material=own;
   }
  }else if(item.paint){
   const prior=geometry;geometry=repaint(prior,item.paint,this.paints);
   if(prior!==part.geometry)prior.dispose();
   if(item.print&&part.printOn){
    const pieces=[geometry,...flamePrint(part.printOn,gearPaints.print)];
    geometry=mergeGeometries(pieces);for(const piece of pieces)piece.dispose();
   }
  }
  const out={geometry,material};part.variants.set(item.id,out);return out;
 }
 /** Join an accessory to the mesh it is worn on, so wearing it adds no draw call. */
 private dress(part:Binding,accessory:NonNullable<Binding['accessory']>,item:WardrobeItem){
  let material=part.material;
  const body=part.geometry.clone(),shapes=accessory(item,body);
  if(!shapes.length)return {geometry:body,material};
  if(!body.getAttribute('color')&&material instanceof THREE.MeshStandardMaterial){
   // One plain colour becomes vertex colours that look the same under the cloth's brightness.
   const {r,g,b}=material.color.clone().multiply(new THREE.Color(1/this.cloth.r,1/this.cloth.g,1/this.cloth.b));
   body.setAttribute('color',new THREE.Float32BufferAttribute(Array.from({length:body.getAttribute('position').count},()=>[r,g,b]).flat(),3));
   const own=material.clone();own.vertexColors=true;own.color.copy(this.cloth);material=own;
  }
  const geometry=mergeGeometries([body,...shapes]);
  for(const piece of [body,...shapes])piece.dispose();
  return {geometry,material};
 }
}

import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {headbandShape,pressUnderHeadband,sockShape,wristbandShape} from './AccessoryShapes';
import {wardrobeItem,type Outfit,type WardrobeItem,type WardrobeSlot} from './WardrobeCatalog';

/** The shuttle trail is no part of the body; see `ShuttleTrail`. */
type BodySlot=Exclude<WardrobeSlot,'trail'>;
interface Binding {
 mesh:THREE.Mesh;
 geometry:THREE.BufferGeometry;
 material:THREE.Material;
 headPivot?:THREE.Vector3;
 blueClothOnly?:boolean;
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
 constructor(root:THREE.Object3D){
  const bind=(mesh:THREE.Mesh,head?:THREE.Vector3,blueClothOnly=false):Binding=>({
   mesh,geometry:mesh.geometry,material:mesh.material as THREE.Material,headPivot:head,blueClothOnly,variants:new Map(),
  });
  root.updateWorldMatrix(true,true);
  const strings=root.getObjectByName('Strings'),frame=root.getObjectByName('RacketFrame');
  const box=strings?new THREE.Box3().setFromObject(strings):new THREE.Box3();
  const center=box.isEmpty()?null:box.getCenter(new THREE.Vector3());
  const worn=(name:string,shape:(item:WardrobeItem,side:1|-1)=>THREE.BufferGeometry[])=>([['_L',1],['_R',-1]] as const)
   .flatMap(([suffix,side])=>meshes(root.getObjectByName(name+suffix)).map((m):Binding=>({...bind(m),accessory:item=>shape(item,side)})));
  // Kai's head is one vertex-coloured mesh with a knotted headband of its own; the other three have plain skin first, then hair and clips.
  const [head,...details]=meshes(root.getObjectByName('Head')).map(m=>bind(m)),knot=Boolean(head?.geometry.getAttribute('color'));
  this.parts={
   racket:[...meshes(frame),...meshes(strings)].map(m=>bind(m,center?m.worldToLocal(center.clone()):undefined)),
   shoes:[...meshes(root.getObjectByName('Shoe_L')),...meshes(root.getObjectByName('Shoe_R'))].map(m=>bind(m)),
   pants:[...meshes(root.getObjectByName('ShortsHip')).map(m=>bind(m)),
    // Canonical Leg_L/R batch the blue shorts/stripe and warm bare thigh together.
    ...[...meshes(root.getObjectByName('Leg_L')),...meshes(root.getObjectByName('Leg_R'))].map(m=>bind(m,undefined,true))],
   shirt:meshes(root).filter(m=>!Array.isArray(m.material)&&m.material.name==='Jacket').map(m=>bind(m)),
   wristband:worn('Forearm',wristbandShape),socks:worn('Shin',sockShape),
   headband:head?[{...head,accessory:item=>headbandShape(item,knot)},
    ...details.map((part):Binding=>({...part,accessory:(_,body)=>{pressUnderHeadband(body);return [];}}))]:[],
  };
  const cloth=this.parts.wristband[0]?.material;
  if(cloth instanceof THREE.MeshStandardMaterial)this.cloth.copy(cloth.color);
 }
 /** Verify the actual imported model exposes all supported canonical surfaces. */
 get ready():boolean{return Object.values(this.parts).every(parts=>parts.length>0)&&this.parts.racket.every(p=>p.headPivot!==undefined);}

 /** Apply the selected visible style, including unowned items in preview only. */
 apply(outfit:Outfit):void{
  for(const [slot,parts] of Object.entries(this.parts) as [BodySlot,Binding[]][]){
   const item=wardrobeItem(slot,outfit[slot]);
   for(const part of parts){
    const rendered=item?.dye!==undefined||item?.visibleHeadScale!==undefined?this.variant(part,item):part;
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
  if(item.dye!==undefined){
   const dye=new THREE.Color(item.dye);
   if(material.name==='Jacket'&&material instanceof THREE.MeshStandardMaterial){
    material=material.clone();(material as THREE.MeshStandardMaterial).color.copy(dye).multiplyScalar(1.65);
   }else{
    const color=geometry.getAttribute('color');
    if(color){
     if(geometry===part.geometry)geometry=geometry.clone();
     const stride=color.itemSize,values=new Float32Array(color.count*stride);
     for(let i=0;i<color.count;i++){
      const r=color.getX(i),g=color.getY(i),b=color.getZ(i),index=i*stride;
      if(stride===4)values[index+3]=color.getW(i);
      if(part.blueClothOnly&&!(b>r&&b>g)){values[index]=r;values[index+1]=g;values[index+2]=b;continue;}
      const luminance=.2126*r+.7152*g+.0722*b;
      const shade=.38+.62*Math.sqrt(Math.max(0,Math.min(1,luminance)));
      values[index]=dye.r*shade;values[index+1]=dye.g*shade;values[index+2]=dye.b*shade;
     }
     geometry.setAttribute('color',new THREE.BufferAttribute(values,stride));
    }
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

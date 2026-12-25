import * as THREE from 'three';
import {ATHLETE_RIG_DEF} from '../player/ChibiRig';
import {clothingSlots,wardrobeItem,wardrobeSlots,type Outfit,type WardrobeItem,type WardrobeSlot} from './WardrobeCatalog';

type Cloth=(r:number,g:number,b:number)=>boolean;
const blue:Cloth=(r,g,b)=>b>r&&b>g;
/** Everything but skin, which has much more red than blue. */
const notSkin:Cloth=(r,_g,b)=>b>r*.6;
const dark:Cloth=(r,g,b)=>notSkin(r,g,b)&&r+g+b<1;
/** Around every head of the roster, in its pivot, above the eyes. Shared by all figures and never freed. */
const headband=new THREE.CylinderGeometry(1,1,1,28,1,true).scale(.0838,.026,.0957).translate(0,.918-ATHLETE_RIG_DEF.joints.head.at[1],-.006);

interface Binding {
 mesh:THREE.Mesh;
 geometry:THREE.BufferGeometry;
 material:THREE.Material;
 headPivot?:THREE.Vector3;
 /** Which vertices are dyed, by their colour. */
 cloth?:Cloth;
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
 private readonly parts:Partial<Record<WardrobeSlot,Binding[]>>;
 private readonly head:THREE.Object3D|undefined;
 private band?:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
 constructor(root:THREE.Object3D){
  const bind=(mesh:THREE.Mesh,head?:THREE.Vector3,cloth?:Cloth):Binding=>({
   mesh,geometry:mesh.geometry,material:mesh.material as THREE.Material,headPivot:head,cloth,variants:new Map(),
  });
  root.updateWorldMatrix(true,true);
  const strings=root.getObjectByName('Strings'),frame=root.getObjectByName('RacketFrame');
  const box=strings?new THREE.Box3().setFromObject(strings):new THREE.Box3();
  const center=box.isEmpty()?null:box.getCenter(new THREE.Vector3());
  this.parts={
   racket:[...meshes(frame),...meshes(strings)].map(m=>bind(m,center?m.worldToLocal(center.clone()):undefined)),
   shoes:[...meshes(root.getObjectByName('Shoe_L')),...meshes(root.getObjectByName('Shoe_R'))].map(m=>bind(m)),
   pants:[...meshes(root.getObjectByName('ShortsHip')).map(m=>bind(m)),
    // Canonical Leg_L/R batch the blue shorts/stripe and warm bare thigh together.
    ...[...meshes(root.getObjectByName('Leg_L')),...meshes(root.getObjectByName('Leg_R'))].map(m=>bind(m,undefined,blue))],
   shirt:meshes(root).filter(m=>!Array.isArray(m.material)&&m.material.name==='Jacket').map(m=>bind(m)),
   // The models have socks and a wristband on each arm. Dyeing them costs no draw call and cannot clip.
   socks:[...meshes(root.getObjectByName('Shin_L')),...meshes(root.getObjectByName('Shin_R'))].map(m=>bind(m,undefined,notSkin)),
   // The wrist with the racket hangs under the forearm of the playing hand.
   wristband:meshes(root.getObjectByName('pivot_wrist')?.parent?.children.find(c=>c.name.startsWith('Forearm'))).map(m=>bind(m,undefined,dark)),
  };
  this.head=root.getObjectByName('pivot_head');
 }
 /** Verify the actual imported model exposes all supported canonical surfaces. */
 get ready():boolean{return clothingSlots.every(slot=>this.parts[slot]!.length>0)&&this.parts.racket!.every(p=>p.headPivot!==undefined);}

 /** Apply the selected visible style, including unowned items in preview only. */
 apply(outfit:Outfit):void{
  for(const slot of wardrobeSlots){
   const item=wardrobeItem(slot,outfit[slot]);
   for(const part of this.parts[slot]??[]){
    const rendered=item?.dye!==undefined||item?.visibleHeadScale!==undefined?this.variant(part,item):part;
    part.mesh.geometry=rendered.geometry;part.mesh.material=rendered.material;
   }
  }
  this.wearBand(wardrobeItem('headband',outfit.headband)?.dye);
 }
 /** One draw call more while it is worn. */
 private wearBand(dye?:number):void{
  if(dye===undefined||!this.head){this.band?.removeFromParent();return;}
  if(!this.band){this.band=new THREE.Mesh(headband,new THREE.MeshStandardMaterial({roughness:.8}));this.band.name='Headband';}
  this.band.material.color.set(dye).multiplyScalar(1.65);this.head.add(this.band);
 }

 /** Reset mesh bindings and free only cosmetic copies that this controller owns. */
 dispose():void{
  this.band?.removeFromParent();this.band?.material.dispose();this.band=undefined;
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
      if(part.cloth&&!part.cloth(r,g,b)){values[index]=r;values[index+1]=g;values[index+2]=b;continue;}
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
}

import * as THREE from 'three';
import {wardrobeItem,wardrobeSlots,type Outfit,type WardrobeItem,type WardrobeSlot} from './WardrobeCatalog';

interface Binding {
 mesh:THREE.Mesh;
 geometry:THREE.BufferGeometry;
 material:THREE.Material;
 headPivot?:THREE.Vector3;
 blueClothOnly?:boolean;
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
 private readonly parts:Record<WardrobeSlot,Binding[]>;
 constructor(root:THREE.Object3D){
  const bind=(mesh:THREE.Mesh,head?:THREE.Vector3,blueClothOnly=false):Binding=>({
   mesh,geometry:mesh.geometry,material:mesh.material as THREE.Material,headPivot:head,blueClothOnly,variants:new Map(),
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
    ...[...meshes(root.getObjectByName('Leg_L')),...meshes(root.getObjectByName('Leg_R'))].map(m=>bind(m,undefined,true))],
   shirt:meshes(root).filter(m=>!Array.isArray(m.material)&&m.material.name==='Jacket').map(m=>bind(m)),
  };
 }
 /** Verify the actual imported model exposes all supported canonical surfaces. */
 get ready():boolean{return wardrobeSlots.every(slot=>this.parts[slot].length>0)&&this.parts.racket.every(p=>p.headPivot!==undefined);}

 /** Apply the selected visible style, including unowned items in preview only. */
 apply(outfit:Outfit):void{
  for(const slot of wardrobeSlots){
   const item=wardrobeItem(slot,outfit[slot]);
   for(const part of this.parts[slot]){
    const rendered=item?.dye!==undefined||item?.visibleHeadScale!==undefined?this.variant(part,item):part;
    part.mesh.geometry=rendered.geometry;part.mesh.material=rendered.material;
   }
  }
 }

 /** Reset mesh bindings and free only cosmetic copies that this controller owns. */
 dispose():void{
  for(const slot of wardrobeSlots)for(const part of this.parts[slot]){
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
}

import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Human} from '../player/HumanBody';
import {flamePrint,followSkin,headbandShape,pressUnderHeadband,sockShape,wristbandShape,type HeadBand} from './AccessoryShapes';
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

/** Heights between which a fading shirt changes colour, in model metres. */
const FADE={from:.555,to:.735};
/** The same cloth with its colour running up from `low` to `high`. */
function faded(cloth:THREE.BufferGeometry,low:number,high:number):THREE.BufferGeometry{
 const out=cloth.clone(),at=out.getAttribute('position'),a=new THREE.Color(low),b=new THREE.Color(high),rgb=new Float32Array(at.count*3);
 for(let i=0;i<at.count;i++)a.clone().lerp(b,THREE.MathUtils.smoothstep(at.getY(i),FADE.from,FADE.to)).toArray(rgb,i*3);
 out.setAttribute('color',new THREE.BufferAttribute(rgb,3));return out;
}

/**
 * A fitting touches only canonical render meshes. Grip, pivots, racket-face
 * collision anchor, pose, hit radius and contact calculations stay untouched.
 */
export class WardrobeLook{
 private readonly parts:Record<BodySlot,Binding[]>;
 /** Base paints of a character with a kit of his own. */
 private paints:GearBase={};
 constructor(root:THREE.Object3D){
  let human:Human&{readonly band:HeadBand}|undefined;
  root.traverse(o=>{if(o.userData.gearPaints)this.paints=o.userData.gearPaints as GearBase;if(o.userData.human)human=o.userData.human as typeof human;});
  if(!human)throw new Error('This model has no modelled body to dress');
  const {rest,band}=human;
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
  const worn=(name:string,shape:typeof wristbandShape)=>([['_L',1],['_R',-1]] as const).flatMap(([suffix,side]):Binding[]=>{
   const under=meshes(root.getObjectByName(name+suffix)),on=under.map(m=>m.geometry);
   return under.filter(m=>!jackets.includes(m)&&!trousers.includes(m)).slice(0,1).map(m=>({...bind(m),accessory:item=>shape(item,side,on,rest)}));
  });
  // Plain skin comes first in every head. Kai has a headband of his own and Xemesis a helmet; a worn band replaces them.
  const [head,...details]=meshes(root.getObjectByName('Head')).map(m=>bind(m));
  const cloths=(name:string)=>meshes(root.getObjectByName(name)).filter(m=>!jackets.includes(m)&&!m.name.startsWith('Skin'));
  const chest=cloths('Torso'),shown=chest[0];
  this.parts={
   racket:[...[...meshes(frame),...meshes(strings)].map(m=>bind(m,center?m.worldToLocal(center.clone()):undefined)),
    ...meshes(root.getObjectByName('Handle')).map(m=>bind(m))],
   shoes:[...meshes(root.getObjectByName('Shoe_L')),...meshes(root.getObjectByName('Shoe_R'))].map(m=>bind(m)),
   pants:[...['ShortsHip','Leg_L','Leg_R'].flatMap(cloths),...trousers].map(m=>bind(m)),
   shirt:[...jackets.map(m=>bind(m)),...chest.map((m):Binding=>({...bind(m),printOn:m===shown?jackets.find(j=>j.parent===m.parent)?.geometry:undefined})),
    ...[...cloths('Arm_L'),...cloths('Arm_R')].map(m=>bind(m))],
   wristband:worn('Forearm',wristbandShape),socks:worn('Shin',sockShape),
   headband:head?[{...head,accessory:item=>headbandShape(item,band)},
    ...details.map((part):Binding=>({...part,accessory:(_,body)=>{
     if(part.mesh.name==='OwnHeadband'||part.mesh.name==='OwnHat')body.setIndex([]);
     else if(part.mesh.name==='RosterHair')pressUnderHeadband(body,band);
     return [];
    }}))]:[],
  };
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
    const own=material.clone();own.color.set(item.dye);material=own;
    if(item.fade!==undefined){own.color.set(0xffffff);own.aoMapIntensity=.45;geometry=faded(geometry,item.fade,item.dye);}
   }
  }else if(item.paint){
   const prior=geometry;geometry=repaint(prior,item.paint,this.paints);
   if(prior!==part.geometry)prior.dispose();
   if(item.print&&part.printOn){
    const pieces=[geometry,...flamePrint(part.printOn,gearPaints.print).map(shape=>followSkin(shape,part.printOn!))];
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
   // One plain colour becomes vertex colours, so that it does not tint what is worn on it.
   const {r,g,b}=material.color;
   body.setAttribute('color',new THREE.Float32BufferAttribute(Array.from({length:body.getAttribute('position').count},()=>[r,g,b]).flat(),3));
   const own=material.clone();own.vertexColors=true;own.color.set(0xffffff);material=own;
  }
  for(const shape of shapes)followSkin(shape,body);
  const geometry=mergeGeometries([body,...shapes]);
  for(const piece of [body,...shapes])piece.dispose();
  return {geometry,material};
 }
}

import * as THREE from 'three';
import { config } from '../game/GameConfig';
import type { SeatId, Side } from '../game/types';

interface MarkedSeat { readonly id:SeatId; readonly side:Side; readonly figure:{readonly root:THREE.Object3D}; }
const SELF=0xffffff,PARTNER=0x3ddc84,RIVAL=0xff6824,SERVER=0xffe059;
const BODY_HEIGHT=1.7,PIN_HEIGHT=2.05,PIN_FULL_SIZE_AT=9;

/** True when a player standing at `feet` covers any of the targets as seen from the camera. */
export function blocksView(camera:THREE.Vector3,targets:readonly THREE.Vector3[],feet:THREE.Vector3):boolean{
 const r=config.camera.fadeRadius;
 return targets.some(target=>{
  // Where the line of sight passes this player, seen from above.
  const dx=target.x-camera.x,dz=target.z-camera.z,length=Math.hypot(dx,dz)||1;
  const along=((feet.x-camera.x)*dx+(feet.z-camera.z)*dz)/length;
  // A player beside or behind the target covers nothing.
  if(along<0||along>length-r)return false;
  const t=along/length;
  return Math.hypot(camera.x+dx*t-feet.x,camera.z+dz*t-feet.z)<r&&camera.y+(target.y-camera.y)*t<feet.y+BODY_HEIGHT;
 });
}

/** Doubles floor rings (own seat, partner, rivals, server), an arrow over a server other than the viewer, and fading of whoever stands in the camera's way. */
export class SeatMarkers{
 private readonly rings=new Map<SeatId,THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>>();
 private readonly faded=new Set<THREE.Object3D>();
 private pin?:THREE.Mesh;
 /** Compiled in the background; the first use of each still takes a moment, so they get one picture each. */
 private shaders:{isReady?():boolean;getUniforms():unknown}[]=[];
 constructor(private readonly scene:THREE.Scene){}

 /** Make the shaders of see-through figures beforehand. Left to the first fade, they stop the game for about a second. */
 prepare(renderer:Pick<THREE.WebGLRenderer,'compile'|'info'>,camera:THREE.Camera,figures:readonly THREE.Object3D[]):void{
  for(const root of figures)this.fade(root,true);
  const had=new Set(renderer.info.programs);renderer.compile(this.scene,camera);
  this.shaders=(renderer.info.programs??[]).filter(p=>!had.has(p));
  for(const root of figures)this.fade(root,false);
 }
 /** Call once per frame after the camera moved. */
 update(seats:readonly MarkedSeat[],viewer:SeatId,server:SeatId|null,camera:THREE.Vector3,targets:readonly THREE.Vector3[]):void{
  if(this.shaders[0]&&(this.shaders[0].isReady?.()??true))this.shaders.shift()!.getUniforms();
  const side=seats.find(s=>s.id===viewer)?.side;
  for(const {id,side:own,figure:{root}} of seats){
   const ring=this.ring(id);
   ring.visible=true;ring.position.set(root.position.x,.025,root.position.z);
   ring.material.color.setHex(id===server?SERVER:id===viewer?SELF:own===side?PARTNER:RIVAL);
   this.fade(root,id!==viewer&&blocksView(camera,targets,root.position));
  }
  this.point(server===viewer?undefined:seats.find(s=>s.id===server)?.figure.root.position,camera);
 }
 /** Hide the rings and restore every figure. */
 clear():void{
  for(const ring of this.rings.values())ring.visible=false;
  this.point(undefined);
  for(const root of [...this.faded])this.fade(root,false);
 }
 /** The viewer's own body can hide the ring of a server straight across the net; the arrow stays above it. */
 private point(at:THREE.Vector3|undefined,camera?:THREE.Vector3):void{
  if(!at){if(this.pin)this.pin.visible=false;return;}
  if(!this.pin){
   this.pin=new THREE.Mesh(new THREE.ConeGeometry(.17,.32,4),new THREE.MeshBasicMaterial({color:SERVER,transparent:true,depthTest:false}));
   this.pin.name='ServerPin';this.pin.rotation.x=Math.PI;this.pin.renderOrder=20;this.scene.add(this.pin);
  }
  this.pin.visible=true;this.pin.position.set(at.x,PIN_HEIGHT,at.z);
  // About the same size on screen for a partner nearby and for a rival across the net.
  if(camera)this.pin.scale.setScalar(this.pin.position.distanceTo(camera)/PIN_FULL_SIZE_AT);
 }
 private ring(id:SeatId){
  let ring=this.rings.get(id);
  if(!ring){
   ring=new THREE.Mesh(new THREE.RingGeometry(.36,.43,32),new THREE.MeshBasicMaterial({transparent:true,opacity:.85,depthWrite:false}));
   ring.rotation.x=-Math.PI/2;this.scene.add(ring);this.rings.set(id,ring);
  }
  return ring;
 }
 private fade(root:THREE.Object3D,on:boolean):void{
  if(this.faded.has(root)===on)return;
  if(on)this.faded.add(root);else this.faded.delete(root);
  root.traverse(node=>{
   if(!(node instanceof THREE.Mesh))return;
   for(const m of [node.material].flat() as THREE.Material[]){
    m.transparent=on;m.opacity=on?config.camera.fadeOpacity:1;m.needsUpdate=true;
   }
  });
 }
}

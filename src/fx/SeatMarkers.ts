import * as THREE from 'three';
import { config } from '../game/GameConfig';
import type { SeatId, Side } from '../game/types';

interface MarkedSeat { readonly id:SeatId; readonly side:Side; readonly figure:{readonly root:THREE.Object3D}; }
const SELF=0xffffff,PARTNER=0x3ddc84,RIVAL=0xff6824,SERVER=0xffe059;
const BODY_HEIGHT=1.7;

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

/** Doubles floor rings (own seat, partner, rivals, server) and fading of whoever stands in the camera's way. */
export class SeatMarkers{
 private readonly rings=new Map<SeatId,THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>>();
 private readonly faded=new Set<THREE.Object3D>();
 constructor(private readonly scene:THREE.Scene){}

 /** Call once per frame after the camera moved. */
 update(seats:readonly MarkedSeat[],viewer:SeatId,server:SeatId|null,camera:THREE.Vector3,targets:readonly THREE.Vector3[]):void{
  const side=seats.find(s=>s.id===viewer)?.side;
  for(const {id,side:own,figure:{root}} of seats){
   const ring=this.ring(id);
   ring.visible=true;ring.position.set(root.position.x,.025,root.position.z);
   ring.material.color.setHex(id===server?SERVER:id===viewer?SELF:own===side?PARTNER:RIVAL);
   this.fade(root,id!==viewer&&blocksView(camera,targets,root.position));
  }
 }
 /** Hide the rings and restore every figure. */
 clear():void{
  for(const ring of this.rings.values())ring.visible=false;
  for(const root of [...this.faded])this.fade(root,false);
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

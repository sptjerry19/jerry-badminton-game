import {CircleGeometry,Mesh,MeshBasicMaterial,Vector3,type Camera,type Scene} from 'three';
import {ImpactMarker} from './ImpactMarker';
interface Arrow{visible:boolean;x:number;y:number;angle:number;}
/** Project an off-screen shuttle onto the safe rectangular border. */
export function offscreenArrow(ndc:Vector3,behind:boolean):Arrow{
 if(!behind&&Math.abs(ndc.x)<=1&&Math.abs(ndc.y)<=1)return {visible:false,x:ndc.x,y:ndc.y,angle:0};
 let x=ndc.x*(behind?-1:1),y=ndc.y*(behind?-1:1);
 if(!Number.isFinite(x)||!Number.isFinite(y)||Math.max(Math.abs(x),Math.abs(y))<1e-7){x=0;y=1;}
 const max=Math.max(Math.abs(x),Math.abs(y));
 return {visible:true,x:x/max*.92,y:y/max*.92,angle:Math.atan2(y,x)};
}
/** Draws a court shadow and screen-space aids for tracking the shuttle. */
export class ShuttleIndicator{
 private readonly shadow=new Mesh(new CircleGeometry(.12,24),new MeshBasicMaterial({color:0x142329,opacity:.32,transparent:true,depthWrite:false}));
 private readonly halo=document.createElement('div');
 private readonly arrow=document.createElement('div');
 private readonly marker:ImpactMarker;
 private readonly projected=new Vector3();
 private readonly cameraPoint=new Vector3();
 constructor(scene:Scene,parent:HTMLElement){
  this.shadow.rotation.x=-Math.PI/2; scene.add(this.shadow);
  this.arrow.textContent='➤';this.arrow.className='jb-shuttle-arrow';this.halo.className='jb-shuttle-halo';
  parent.append(this.arrow,this.halo);this.marker=new ImpactMarker(scene,0xffe26d,true);this.hide();
 }
 /** Update all indicators from the current world-space shuttle and optional predicted landing with its outer radius in meters. */
 update(pos:Vector3,camera:Camera,predicted:Vector3|null=null,predictedRadius?:number):void{
  this.shadow.visible=true;this.shadow.position.set(pos.x,.015,pos.z);this.shadow.scale.setScalar(Math.max(.55,1-pos.y*.045));
  this.marker.update(predicted,predictedRadius);
  this.projected.copy(pos).project(camera);
  this.cameraPoint.copy(pos).applyMatrix4(camera.matrixWorldInverse);
  const a=offscreenArrow(this.projected,this.cameraPoint.z>0);
  this.arrow.hidden=!a.visible;
  if(a.visible){
   this.arrow.style.left=`${50+50*a.x}%`;this.arrow.style.top=`${50-50*a.y}%`;this.arrow.style.transform=`translate(-50%,-50%) rotate(${-a.angle}rad)`;
  }
  this.halo.hidden=a.visible||this.cameraPoint.lengthSq()<=64;
  if(!this.halo.hidden){this.halo.style.left=`${50+50*this.projected.x}%`;this.halo.style.top=`${50-50*this.projected.y}%`;}
 }
 /** Hide all indicators when the shuttle is not visible. */
 hide():void{this.shadow.visible=false; this.halo.hidden=true;this.arrow.hidden=true;this.marker.update(null);}
}

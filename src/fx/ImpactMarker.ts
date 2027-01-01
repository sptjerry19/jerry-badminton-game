import {Mesh,MeshBasicMaterial,RingGeometry,DoubleSide,Group,type Scene,type Vector3} from 'three';
const DEFAULT_OUTER_RADIUS=.32;
/** Ground-space indicator for actual and predicted landings. */
export class ImpactMarker {
 readonly group=new Group();
 constructor(scene:Scene,color=0xffd23f,dashed=false){
  const segments=dashed?12:1;const material=new MeshBasicMaterial({color,side:DoubleSide,forceSinglePass:true,transparent:true,opacity:.82,depthWrite:false});
  for(let i=0;i<segments;i++){
   const ring=new Mesh(new RingGeometry(.28,DEFAULT_OUTER_RADIUS,dashed?6:56,1,i*2*Math.PI/segments,2*Math.PI/segments*(dashed?.62:1)),material);
   ring.rotation.x=-Math.PI/2;this.group.add(ring);
  }
  this.group.visible=false;scene.add(this.group);
 }
 /** Set ground position and optional outer radius in meters, or hide. */
 update(pos:Vector3|null,outerRadius=DEFAULT_OUTER_RADIUS):void{
  this.group.visible=pos!==null;
  const scale=outerRadius/DEFAULT_OUTER_RADIUS;
  this.group.scale.set(scale,1,scale);
  if(pos)this.group.position.set(pos.x,.022,pos.z);
 }
}

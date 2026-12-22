import {Vector3,Group,Mesh,MeshBasicMaterial,RingGeometry,DoubleSide} from 'three';
/** Far-court target centers, in world coordinates. */
export class TargetZones {
 readonly radius=.7;
 readonly centers=[[-1.8,-5.85],[1.8,-5.85],[-1.8,-1.05],[1.8,-1.05],[-1.8,-3.5],[1.8,-3.5]].map(([x,z])=>new Vector3(x,0,z));
 /** Finds the first target that includes the landing point. */
 hitTest(p:Vector3):number|null{
  const i=this.centers.findIndex(c=>Math.hypot(c.x-p.x,c.z-p.z)<=this.radius);
  return i<0?null:i;
 }
}

/** Build visible training zones; visibility is managed by the game. */
export function createTargetMarkers(zones:TargetZones):Group{
 const group=new Group();
 const geometry=new RingGeometry(zones.radius-.045,zones.radius,32);
 const material=new MeshBasicMaterial({color:0xfdd263,side:DoubleSide,transparent:true,opacity:.8});
 for(const p of zones.centers){
  const ring=new Mesh(geometry,material);ring.rotation.x=-Math.PI/2;ring.position.set(p.x,.017,p.z);group.add(ring);
 }
 return group;
}
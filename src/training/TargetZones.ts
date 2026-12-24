import {Vector3,Group,Mesh,MeshBasicMaterial,BoxGeometry,CircleGeometry,PlaneGeometry,RingGeometry,DoubleSide,type Scene} from 'three';
import type {Box} from '../court/CourtGeometry';
import {config} from '../game/GameConfig';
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

type Circle={readonly x:number;readonly z:number;readonly radius:number};
/** Lit target of a lesson: floor, border and four posts, so its extent also reads from the far end of the court. */
export class ZoneMarker {
 private readonly root=new Group();
 private readonly box=new Group();
 private readonly round=new Group();
 private readonly floor:Mesh;
 private readonly sides:readonly Mesh[];
 private readonly posts:readonly Mesh[];
 constructor(scene:Scene){
  const look=config.academy.zone,cube=new BoxGeometry(1,1,1);
  const paint=(opacity:number)=>new MeshBasicMaterial({color:look.color,transparent:true,opacity,side:DoubleSide,depthWrite:false});
  const fill=paint(look.floorOpacity),edge=paint(look.edgeOpacity);
  this.floor=new Mesh(new PlaneGeometry(1,1),fill);
  this.sides=[0,1,2,3].map(()=>new Mesh(cube,edge));this.posts=[0,1,2,3].map(()=>new Mesh(cube,edge));
  this.box.add(this.floor,...this.sides);
  const disc=new Mesh(new CircleGeometry(1,48),fill),rim=new Mesh(new RingGeometry(1-look.rimShare,1,48),edge);
  this.round.add(disc,rim);
  for(const flat of [this.floor,disc,rim])flat.rotation.x=-Math.PI/2;
  this.floor.position.y=.02;disc.position.y=.02;rim.position.y=.021;
  this.root.name='LessonZone';this.root.visible=false;this.root.add(this.box,this.round,...this.posts);scene.add(this.root);
 }
 /** Light a target box or circle on the floor, or hide the marker. */
 show(zone:Box|Circle|null):void{
  this.root.visible=zone!==null;if(!zone)return;
  const circle='radius' in zone;
  this.box.visible=!circle;this.round.visible=circle;
  if(circle){
   const {x,z,radius}=zone;
   this.round.position.set(x,0,z);this.round.scale.set(radius,1,radius);
   this.stake([[x-radius,z],[x+radius,z],[x,z-radius],[x,z+radius]]);return;
  }
  const {minX,maxX,minZ,maxZ}=zone,{edgeWidth}=config.academy.zone;
  const x=(minX+maxX)/2,z=(minZ+maxZ)/2,width=maxX-minX,depth=maxZ-minZ,lift=.021;
  this.floor.position.set(x,.02,z);this.floor.scale.set(width,depth,1);
  [minZ+edgeWidth/2,maxZ-edgeWidth/2].forEach((at,i)=>{this.sides[i].position.set(x,lift,at);this.sides[i].scale.set(width,.002,edgeWidth);});
  [minX+edgeWidth/2,maxX-edgeWidth/2].forEach((at,i)=>{this.sides[i+2].position.set(at,lift,z);this.sides[i+2].scale.set(edgeWidth,.002,depth);});
  this.stake([[minX,minZ],[maxX,minZ],[minX,maxZ],[maxX,maxZ]]);
 }
 private stake(at:readonly (readonly [number,number])[]):void{
  const {postWidth,postHeight}=config.academy.zone;
  this.posts.forEach((post,i)=>{post.position.set(at[i][0],postHeight/2,at[i][1]);post.scale.set(postWidth,postHeight,postWidth);});
 }
}

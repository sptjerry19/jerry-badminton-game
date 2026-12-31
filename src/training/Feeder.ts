import {BoxGeometry,CylinderGeometry,DoubleSide,Group,Mesh,MeshStandardMaterial,SphereGeometry,TorusGeometry,Vector3,type BufferGeometry} from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {config} from '../game/GameConfig';
import {netTopY} from '../court/CourtGeometry';
import type {ShuttleController} from '../shuttle/ShuttleController';
import {simulateUntil} from '../shuttle/ShuttlePhysics';
import {solveByApex,solveBySpeed} from '../shots/ShotSolver';
export const FEEDER_POS=new Vector3(0,1.2,-5.5);
export type FeedKind='lift'|'smash'|'drive'|'short';
/** Solves feed trajectories using the same physics as player shots. */
export class Feeder {
 constructor(private readonly shuttle:Pick<ShuttleController,'launch'>,private readonly rng:()=>number=Math.random){}
 /** Launch from the far court toward an unmodified input target, optionally from another launch point. */
 feed(kind:FeedKind,target:Vector3,origin?:{readonly x:number;readonly y:number;readonly z:number}):void {
  const from=kind==='smash'?new Vector3(0,2.6,-3):FEEDER_POS.clone();
  if(origin)from.copy(origin);
  const to=target.clone();
  if(kind==='short')to.z=Math.max(.15,Math.min(1.16,to.z));
  const vel=new Vector3();
  if(kind==='smash'||kind==='drive')solveBySpeed(from,to,kind==='smash'?config.shots.halfSmashSpeed:20,-30,30,config.shuttle,vel);
  else {
   const net=netTopY(from.x+(to.x-from.x)*(-from.z/(to.z-from.z))),p=config.shuttle;
   // Drag makes a flat short feed fall into the net, so raise the arc until it passes over the tape.
   for(let apex=kind==='lift'?config.shots.liftApex:net+.25;apex<=config.shots.liftApex;apex+=.15){
    solveByApex(from,to,apex,p,vel);
    const over=simulateUntil({pos:from,vel},p,q=>q.z>=0||q.y<=p.corkRadius,3,config.physics.fixedDt)?.pos;
    if(over&&over.z>=0&&over.y>=net+.12)break;
   }
  }
  this.shuttle.launch(from,vel,'far');
 }
 /** Provide the configured random sample to a training mode. */
 random():number{return this.rng();}
}

/** The visible launcher, independent of trajectory calculations: a motor box on a tripod, a barrel and a tube of waiting shuttles. */
export function createFeederModel():Group{
 const root=new Group();
 const black=new MeshStandardMaterial({color:0x1d2126,roughness:.55}),blue=new MeshStandardMaterial({color:0x1f4a94,roughness:.4}),steel=new MeshStandardMaterial({color:0xb9bec4,roughness:.32,metalness:.9}),feather=new MeshStandardMaterial({color:0xf1ede2,roughness:.85});
 const add=(geometry:BufferGeometry,material:MeshStandardMaterial,x:number,y:number,z:number,tilt=0)=>{const m=new Mesh(geometry,material);m.position.set(x,y,z);m.rotation.x=tilt;m.castShadow=m.receiveShadow=true;root.add(m);return m;};
 add(new CylinderGeometry(.019,.019,.46,16),steel,0,.76,0);add(new CylinderGeometry(.03,.03,.1,16),black,0,.56,0);
 for(let i=0;i<3;i++){
  const a=i*Math.PI*2/3,leg=add(new CylinderGeometry(.013,.013,.66,12),steel,.17*Math.sin(a),.29,.17*Math.cos(a));
  leg.quaternion.setFromUnitVectors(new Vector3(0,1,0),new Vector3(-.34*Math.sin(a),.54,-.34*Math.cos(a)).normalize());
  add(new SphereGeometry(.021,12,8),black,.335*Math.sin(a),.02,.335*Math.cos(a));
 }
 add(new RoundedBoxGeometry(.25,.2,.32,3,.028),blue,0,1.06,-.02);add(new RoundedBoxGeometry(.256,.03,.326,2,.012),black,0,1.0,-.02);
 add(new BoxGeometry(.12,.07,.004),black,0,1.08,-.183);
 const tilt=Math.PI*.39;
 add(new CylinderGeometry(.052,.052,.24,28,1,true),steel,0,1.17,.17,tilt).material.side=DoubleSide;add(new TorusGeometry(.053,.006,8,28),black,0,1.21,.28,tilt+Math.PI/2);
 add(new CylinderGeometry(.039,.039,.4,24,1,true),new MeshStandardMaterial({color:0xdfe9ee,roughness:.12,transparent:true,opacity:.32}),0,1.36,-.06);
 for(let i=0;i<7;i++)add(new CylinderGeometry(.033,.013,.05,16,1,true),feather,0,1.2+i*.052,-.06).material.side=DoubleSide;
 root.position.set(FEEDER_POS.x,0,FEEDER_POS.z);
 return root;
}

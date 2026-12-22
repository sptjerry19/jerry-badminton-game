import {Vector3,Group,Mesh,MeshToonMaterial,CylinderGeometry,BoxGeometry} from 'three';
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

/** Create the visible launcher, independent of trajectory calculations. */
export function createFeederModel():Group{
 const root=new Group();
 const body=new MeshToonMaterial({color:0x2654aa}), trim=new MeshToonMaterial({color:0xffd769});
 const foot=new Mesh(new BoxGeometry(.48,.12,.56),body);foot.position.y=.06;
 const stand=new Mesh(new CylinderGeometry(.07,.12,.94,12),body);stand.position.y=.54;
 const barrel=new Mesh(new CylinderGeometry(.18,.19,.42,12),trim);barrel.rotation.x=Math.PI*.39;barrel.position.y=1.12;
 const rim=new Mesh(new CylinderGeometry(.19,.19,.065,12),body);rim.rotation.copy(barrel.rotation);rim.position.set(0,1.19,.22);
 root.position.set(FEEDER_POS.x,0,FEEDER_POS.z);root.add(foot,stand,barrel,rim);
 return root;
}
import { Vector3 } from 'three';
import { config } from '../game/GameConfig';
import { COURT } from '../court/CourtGeometry';
import { createPose, type Pose } from '../player/Pose';
import { prepareServe } from '../player/poses/Swings';
import type { GameEvents } from '../game/GameEvents';
import type { PlayerIntent } from '../game/types';
import type { PlayerController } from '../player/PlayerController';
import type { ShuttleController } from '../shuttle/ShuttleController';
import { integrateShuttle } from '../shuttle/ShuttlePhysics';
export type ServeKind = 'long'|'short';
/** Front metre of the legal service box, measured from its short line. */
export function serveKindForAim(z:number):ServeKind {
 const depth=Math.abs(z)-COURT.shortService;
 return depth>=0 && depth<=1?'short':'long';
}
export type ServeResult = 'none'|'served'|'miss'|'reserve';
export interface ServeSwing {
 startServe(kind: 'serveLong'|'serveShort', intent: PlayerIntent, shuttle: ShuttleController, idealDelay: number): void;
}
function tossSpeed(): number {
 const {tossHandY,tossApexY}=config.serve;
 const rise=tossApexY-tossHandY, g=config.shuttle.gravity, k=g/config.shuttle.terminalVelocity**2;
 return Math.sqrt(g*Math.expm1(2*k*rise)/k);
}
function crossing(shuttle: ShuttleController): number {
 const s={pos:shuttle.state.pos.clone(),vel:shuttle.state.vel.clone()}, dt=config.physics.fixedDt, y=config.serve.idealContactY;
 for(let t=0;t<2;t+=dt) {
  const before=s.pos.y; integrateShuttle(s,config.shuttle,dt);
  if(s.vel.y<0 && before>=y && s.pos.y<y) return t+dt*(before-y)/(before-s.pos.y);
 }
 return config.swing.powerDuration*config.swing.idealPhase;
}
/** Coordinates player and bot tosses with the existing racket contact pipeline. */
export class ServeSystem {
 state:'holding'|'tossed'|'swinging'|'done'='holding';
 kind:ServeKind|null=null;
 private result:ServeResult='none';
 private canceled=false;
 private hand=new Vector3();
 private automaticAim:Vector3|null=null;
 private tossElapsed=0;
 private readonly loaded=createPose();
 private readonly listening:(()=>void)[];
 constructor(private server:PlayerController, private swing:ServeSwing, private shuttle:ShuttleController, events:GameEvents) {
  this.listening=[
   events.on('shuttleHit',({owner})=>{if(this.state==='swinging' && owner===server.side)this.result='served';}),
   events.on('swingMissed',({owner})=>{if(this.state==='swinging' && owner===server.side)this.result='miss';}),
  ];
 }
 /** Stop listening, so a replaced figure can be freed while the match events live on. */
 dispose():void {for(const off of this.listening)off();}
 /** Reuse the same registered listeners for the next serve. */
 reset():void {this.state='holding';this.kind=null;this.result='none';this.canceled=false;this.automaticAim=null;this.tossElapsed=0;}
 preparation(out:Pose):Pose {
  return prepareServe(this.kind==='short',this.tossElapsed/.32,out,this.loaded);
 }
 /** Copy the locked one-click target while the serve is in progress. */
 copyLockedAim(out:Vector3):boolean {
  if(!this.automaticAim||(this.state!=='tossed'&&this.state!=='swinging'))return false;
  out.copy(this.automaticAim);return true;
 }
 /** Advance serve input before the swing/contact and shuttle steps. */
 update(dt:number,intent:PlayerIntent,oneClick=false):ServeResult {
  if(this.state==='done') return 'none';
  if(this.state==='holding') {
   const yaw=this.server.facingYaw;
   this.hand.copy(this.server.pos);
   const offset=.16*this.server.motion.hand;
   this.hand.x-=offset*Math.cos(yaw)+.34*Math.sin(yaw);
   this.hand.z+=offset*Math.sin(yaw)-.34*Math.cos(yaw);
   this.hand.y+=config.serve.tossHandY;
   this.shuttle.hold(this.hand);
   if(!intent.cancel && (intent.powerPressed||!oneClick&&intent.softPressed)) {
    this.kind=oneClick?serveKindForAim(intent.aim.z):intent.powerPressed?'long':'short';
    if(oneClick)this.automaticAim=intent.aim.clone();
    this.shuttle.release(new Vector3(0,tossSpeed(),0));
    this.state='tossed';
   } else return 'none';
  }
  if(this.state==='tossed') {
   this.tossElapsed+=dt;
   if(intent.cancel)this.canceled=true;
   if(!this.shuttle.inPlay)this.result='reserve';
   else if(!this.canceled && this.kind) {
    const auto=this.automaticAim;
    const released=this.kind==='long'?intent.powerReleased:intent.softReleased;
    if(auto||released){
     const delay=crossing(this.shuttle);
     // The full toss is longer than the swing. Wait for the intended contact phase.
     const duration=this.kind==='short'?config.swing.softDuration:config.swing.powerDuration;
     if(!auto||delay<=duration*config.swing.idealPhase){
      this.state='swinging';
      this.swing.startServe(this.kind==='long'?'serveLong':'serveShort',auto?{...intent,aim:auto}:intent,this.shuttle,delay);
     }
    }
   }
  }
  if(this.state==='swinging' && this.result==='none' && !this.shuttle.inPlay) this.result='miss';
  if(this.result==='none')return 'none';
  this.state='done';return this.result;
 }
}

import * as THREE from 'three';
import type { GameEvents } from './GameEvents';
import type { ShuttleController } from '../shuttle/ShuttleController';
import type { PlayerController } from '../player/PlayerController';
import type { CameraController } from '../camera/CameraController';
import type { FlowState } from '../match/MatchFlow';
import type { SeatId, Side } from './types';
import type { MatchRosterConfig } from './MatchRoster';

type DebugState={flow:FlowState;score:Record<Side,number>;server:Side;ready:boolean;view:string;debug?:unknown};
const v=(n:THREE.Vector3)=>[n.x,n.y,n.z];
const player=(p:PlayerController)=>({pos:v(p.pos),vel:v(p.vel),yaw:p.facingYaw,grounded:p.grounded,
 stamina:p.stamina.value,lungeDive:p.lungeDive.state,sprinting:p.sprinting});
/** Debug callbacks are injected; the production build never exposes a debug object. */
export interface DevRuntime {forceRun:boolean;freeCam:boolean;}
export interface DevContext {
 shuttle:ShuttleController;events:GameEvents;runtime:DevRuntime;camera:THREE.Camera;
 kai:PlayerController;mai:PlayerController;cam:CameraController;renderer:THREE.WebGLRenderer;
 teleportKai(x:number,z:number):void;
 aim():{point:THREE.Vector3;valid:boolean};
 setRoster(data:MatchRosterConfig):unknown;setViewer(id:SeatId):void;startRoster():void;rosterState():unknown; setScore(n:number,f:number):void;autoplayer(on:boolean):void;forceRun(on:boolean):void;
 press(kind:'power'|'soft',seconds:number):void;aimAt(x:number,z:number):void;
 matchState():DebugState;drop():void;runSimulation(seconds:number):void;
}
/** Publish deterministic in-browser test controls in Vite development only. */
export function installDevHooks(ctx:DevContext):void{
 if(!import.meta.env.DEV)return;
 const vec=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
 const hooks={
  forceRun:(on:boolean)=>{ctx.runtime.forceRun=on;ctx.forceRun(on);},
  dropShuttle:(x:number,y:number,z:number,vx:number,vy:number,vz:number)=>{
   ctx.drop();ctx.shuttle.launch(vec(x,y,z),vec(vx,vy,vz),z>=0?'far':'near');
  },
  state:()=>({...ctx.matchState(),forceRun:ctx.runtime.forceRun,
   shuttle:{pos:v(ctx.shuttle.state.pos),vel:v(ctx.shuttle.state.vel),inPlay:ctx.shuttle.inPlay,held:ctx.shuttle.held,lastHitter:ctx.shuttle.lastHitter},
   kai:player(ctx.kai),mai:player(ctx.mai),camera:{yaw:ctx.cam.yaw,pitch:ctx.cam.pitch,pos:v(ctx.cam.position)},
   aim:{point:v(ctx.aim().point),valid:ctx.aim().valid}}),
  look:(yaw:number,pitch:number)=>{ctx.cam.yaw=yaw;ctx.cam.pitch=pitch;},
  teleportKai:(x:number,z:number)=>ctx.teleportKai(x,z),
  renderInfo:()=>({calls:ctx.renderer.info.render.calls,triangles:ctx.renderer.info.render.triangles}),
  holdShuttle:(x:number,y:number,z:number)=>ctx.shuttle.hold(vec(x,y,z)),
  lookFrom:(px:number,py:number,pz:number,tx:number,ty:number,tz:number)=>{
   ctx.runtime.freeCam=true;ctx.camera.position.set(px,py,pz);ctx.camera.lookAt(tx,ty,tz);
  },
  press:(button:'power'|'soft',holdS:number)=>ctx.press(button,holdS),
  aimAt:(x:number,z:number)=>ctx.aimAt(x,z),
  autoplayer:(on:boolean)=>ctx.autoplayer(on),
  setRoster:(data:MatchRosterConfig)=>ctx.setRoster(data),
  setViewer:(id:SeatId)=>ctx.setViewer(id),
  startRoster:()=>ctx.startRoster(),
  roster:()=>ctx.rosterState(),
  setScore:(near:number,far:number)=>ctx.setScore(near,far),
  events:(since=0)=>ctx.events.recent.filter(e=>e.seq>since),
  runSimulation:(seconds:number)=>{if(ctx.runtime.forceRun&&Number.isFinite(seconds))ctx.runSimulation(Math.max(0,Math.min(10,seconds)));},
 };
 (window as unknown as {__dev:typeof hooks}).__dev=hooks;
}

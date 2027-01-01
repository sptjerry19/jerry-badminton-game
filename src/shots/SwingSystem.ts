import { Euler, Quaternion, Vector3 } from 'three';
import { config } from '../game/GameConfig';
import type { GameEvents } from '../game/GameEvents';
import type { PlayerIntent, ShotType } from '../game/types';
import type { PlayerController } from '../player/PlayerController';
import { createPose, type Pose } from '../player/Pose';
import type { ChibiRig } from '../player/ChibiRig';
import { rallyPose, swingPose, type Hand, type SwingFamily } from '../player/poses/Swings';
import type { ShuttleController } from '../shuttle/ShuttleController';
import { integrateShuttle, predictLanding, simulateUntil } from '../shuttle/ShuttlePhysics';
import { sweptShuttleNet, type SweepHit } from '../shuttle/ShuttleCollision';
import { keyboardSmashContact, predictTimingCue, smashShoulderY } from '../ui/TimingCue';
import { computeOutcome } from './ShotOutcome';
import { heightZone, selectBotShot, selectShot, type Button } from './ShotTable';
import { RacketHitbox, type FaceRig } from './RacketHitbox';

export type SwingState='ready'|'charging'|'swinging'|'follow';
/** A racket contact found in this tick but not yet played; `t` is the fraction of the tick. */
export type RacketContact=Pick<SweepHit,'t'|'point'>&{centering:number};
interface SwingOptions {
 allowedShots?:readonly ShotType[]; scatterMul?:number; assist?:boolean; bot?:boolean;
 inputBuffer?:boolean; receiveAssist?:boolean; aimHeight?:-1|0|1; airSmash?:boolean; keyboardSmash?:'ground'|'air';
}
/** What a stroke looks like, enough to pose it on another screen. It holds no aim. */
export interface StrokeView {
 state:'charging'|'swinging';
 /** Seconds since the charge or the swing began. */
 elapsed:number;charge:number;button:Button;
 family:SwingFamily;hand:Hand;shot:ShotType|null;duration:number;
 /** Predicted cork in the player's frame. */
 contact:readonly [number,number,number];
 human:boolean;
 /** Phase of the contact, 1 while there was none. */
 finish:number;
}
const UP=new Vector3(0,1,0);
/** Charge and swing state; contact is evaluated after the animation has applied. */
export class SwingSystem {
 state:SwingState='ready';
 charge=0;
 family:SwingFamily='side';
 hand:Hand='fore';
 shot:ShotType|null=null;
 readonly hitbox=new RacketHitbox();
 private reach=new Vector3();
 private aim=new Vector3();
 private elapsed=0; private prior=0; private dt=0;
 private finishStart=1;
 private duration=0.24; private contactIdeal=0.12;
 private dive=false; private humanStroke=false;
 private localContact=new Vector3();
 private resolved=false; private serve=false; private scatterMul?:number; private easyAssist=false;
 private reachBonus=0;
 private receiveAssist=false;
 private airSmash=false;
 private keyboardSmash:'ground'|'air'|null=null;
 /** A bot's smash: the same stroke as E, but the strings must reach the cork without the arcade guidance. */
 private unguided=false;
 private sampledOwnerY:number|null=null;
 private chargingButton:Button|null=null;
 private buffered:{button:Button;intent:PlayerIntent;charge:number;remaining:number;aimHeight?:-1|0|1;airSmash:boolean;keyboardSmash?:'ground'|'air';startJump?:boolean;settle?:number}|null=null;
 /** Input currently building power, if any. */
 get chargeButton():Button|null{return this.chargingButton;}
 /** Unwarped stroke phase for the airborne leg switch. */
 get overheadPhase():number|undefined{
  if(this.family!=='overhead'||(this.state!=='swinging'&&this.state!=='follow'))return;
  return Math.min(1,this.elapsed/this.duration);
 }
 /** Stroke awaiting the cork in the current incoming flight. */
 get bufferedButton():Button|null{return this.buffered?.button??null;}
 /** True while a left release during the jump is pending. */
 get bufferedAirSmash():boolean{return this.buffered?.airSmash??false;}
 /** Nothing in progress and no stroke waiting. */
 get idle():boolean{return this.state==='ready'&&!this.buffered;}
 get bufferedKeyboardSmash():'ground'|'air'|null{return this.buffered?.keyboardSmash??null;}
 /** Drop a queued stroke when a flight or phase is replaced. */
 clearBufferedStroke():void{if(this.buffered){this.buffered=null;this.charge=0;}}
 private guidePoint:Vector3|null=null;
 private predicted=new Vector3(); private assist:Quaternion|null=null; private fitPending=false;
 /** The stroke in progress; null when ready or while a dive owns the arms. */
 get view():StrokeView|null{
  if(this.dive||this.state==='ready')return null;
  const charging=this.state==='charging';
  return {state:charging?'charging':'swinging',elapsed:charging?this.charge*config.swing.chargeTime:this.elapsed,charge:this.charge,
   button:this.chargingButton??(this.duration===config.swing.softDuration?'soft':'power'),family:this.family,hand:this.hand,shot:this.shot,
   duration:this.duration,contact:this.localContact.toArray(),human:this.humanStroke,finish:this.finishStart};
 }
 /** Take over a stroke decided elsewhere, at its present moment. Call after placing the player; null drops the stroke. */
 showStroke(v:StrokeView|null,dt:number):void{
  if(!v){if(this.state!=='ready'||this.dive)this.reset();return;}
  const swinging=v.state==='swinging',fresh=swinging&&(this.state==='ready'||this.state==='charging'||v.elapsed<this.elapsed);
  if(this.dive||fresh)this.reset();
  this.dt=dt;this.charge=v.charge;this.family=v.family;this.hand=v.hand;this.shot=v.shot;this.humanStroke=v.human;
  if(!swinging){this.state='charging';this.chargingButton=v.button;return;}
  this.state=v.elapsed>v.duration*config.swing.activeEnd?'follow':'swinging';
  this.prior=this.elapsed;this.elapsed=v.elapsed;this.duration=v.duration;this.contactIdeal=v.duration*config.swing.idealPhase;
  this.serve=v.family==='serve';this.receiveAssist=v.human;
  this.finishStart=v.finish;this.resolved=v.finish<1;
  if(!fresh)return;
  this.fitPending=true;this.localContact.fromArray(v.contact);
  this.predicted.copy(this.localContact);this.predicted.x*=this.owner.motion.hand;
  this.predicted.applyAxisAngle(UP,this.owner.facingYaw).add(this.owner.pos);
 }
 /** Where a stroke taken over with `showStroke` is meant to go, for predicting its contact. */
 aimAt(point:Vector3):void{this.aim.copy(point);}
 /** Inject the racket geometry and RNG for deterministic tests. */
 constructor(private owner:PlayerController, private rig:FaceRig & Partial<Pick<ChibiRig,'apply'|'racketArm'|'racketFaceLocal'>>, private events:GameEvents, private rng:()=>number){}
 /** Clear an unfinished action without emitting a miss at reset or focus loss. */
 reset():void {
  this.state='ready';this.charge=0;this.shot=null;this.serve=false;
  this.elapsed=0;this.prior=0;this.resolved=false;this.owner.swingSpeedMul=1;
  this.chargingButton=null;this.buffered=null;this.receiveAssist=false;this.airSmash=false;this.keyboardSmash=null;this.unguided=false;
  this.dive=false;this.humanStroke=false;this.assist=null;this.fitPending=false;this.guidePoint=null;
 }
 /** The dive animation supplies the racket path. Only physical contact returns the shuttle. */
 startDive(intent:PlayerIntent):void {
  this.reset();
  this.dive=true;this.state='swinging';this.shot='lift';this.hand='fore';this.family='under';
  this.charge=1;this.aim.copy(intent.aim);this.scatterMul=1;this.easyAssist=false;
  this.contactIdeal=this.owner.lungeDive.duration;
  this.duration=this.contactIdeal+Math.min(.2,config.dive.getUpTime*config.dive.downShare);
  this.elapsed=this.dt;
 }
 /** Update input and timing; the actual racket probe runs in resolveContact. */
 update(dt:number,intent:PlayerIntent,shuttle:ShuttleController,opts:SwingOptions={}):void {
  this.dt=dt; this.prior=this.elapsed;
  const cfg=config.swing;
  const action=this.owner.lungeDive.state;
  if(this.dive){
   if(action!=='dive'&&action!=='down')this.reset();
   else{
    this.elapsed+=dt;
    // The body is committed, the racket is not: a person may still choose where the save goes.
    if(!opts.bot)this.aim.copy(intent.aim);
   }
   return;
  }
  if(intent.cancel||!opts.inputBuffer||action!=='none')this.clearBufferedStroke();
  if(action==='dive'||action==='down'||action==='getUp')return;
  if(intent.cancel&&this.state==='charging'){this.reset();return;}
  let justQueued=false;
  if(intent.smashPressed&&!intent.cancel&&opts.inputBuffer&&(opts.bot||opts.receiveAssist)&&action==='none'
   &&(this.state==='ready'||this.state==='charging')&&this.canKeyboardSmash(shuttle)){
   const startJump=intent.jumpPressed&&this.owner.grounded&&this.owner.jump.phase==='grounded';
   const airSmash=startJump||this.owner.airborne||this.owner.jump.phase==='startup';
   this.reset();
   this.buffered={button:'power',intent:{...intent,aim:intent.aim.clone()},charge:1,remaining:cfg.inputBufferSeconds,
    airSmash,keyboardSmash:airSmash?'air':'ground',startJump};
   // Space + E requests one timed jump; standalone Space is unchanged.
   if(startJump)intent.jumpPressed=false;
   justQueued=true;
  }
  if(this.state==='ready'&&!intent.cancel&&!justQueued){
   const b:Button|null=intent.powerPressed?'power':intent.softPressed?'soft':null;
   if(b){
    this.clearBufferedStroke();
    if(opts.bot&&b==='soft'){this.charge=1;this.begin(b,intent,shuttle,opts);}
    else{
     this.chargingButton=b;this.charge=0;this.state='charging';this.humanStroke=!opts.bot;
     this.family=b==='power'?'overhead':'under';this.hand='fore';
    }
   }
  }
  if(this.state==='charging'&&this.chargingButton){
   const b=this.chargingButton;
   if(b==='power'?intent.powerReleased:intent.softReleased){
    this.chargingButton=null;
    const airSmash=!opts.bot&&!intent.autoStroke&&b==='power'&&(this.owner.jump.jumped||this.owner.jump.phase==='startup'||intent.jumpPressed);
    if(!opts.inputBuffer||opts.bot)this.begin(b,intent,shuttle,{...opts,airSmash});
    else if(this.canBuffer(shuttle)){
     this.state='ready';justQueued=true;
     this.buffered={button:b,intent:{...intent,aim:intent.aim.clone()},charge:this.charge,
      remaining:cfg.inputBufferSeconds,aimHeight:opts.aimHeight,airSmash};
    }else this.reset();
   }else this.charge=Math.min(1,this.charge+dt/cfg.chargeTime);
  }
  this.advanceBufferedStroke(dt,shuttle,opts,justQueued,intent);
  if(this.state==='swinging'||this.state==='follow'){
   this.elapsed+=dt;
   if(this.state==='follow'&&this.elapsed>=this.duration){this.reset();return;}
  }
  this.owner.swingSpeedMul=(this.state==='charging'||this.state==='swinging')?config.movement.swingSpeedMul:1;
 }
 private canBuffer(shuttle:ShuttleController):boolean{
  return shuttle.inPlay&&!shuttle.held&&shuttle.state.pos.y>config.shuttle.corkRadius
   &&shuttle.lastHitter!==null&&shuttle.lastHitter!==this.owner.side;
 }
 /** Whether the player is in the assisted landing footprint of this live incoming flight. */
 canAssistReceive(shuttle:ShuttleController):boolean{
  return this.canBuffer(shuttle)&&this.onOwnSide(shuttle.state.pos)&&shuttle.state.vel.y<=0&&this.landsInCircle(shuttle);
 }
 /** The visible receive circle also authorizes early E while the cork is still across the net. */
 canKeyboardSmash(shuttle:ShuttleController):boolean{
  return this.canBuffer(shuttle)&&shuttle.state.pos.y>smashShoulderY&&this.landsInCircle(shuttle);
 }
 private onOwnSide(p:Vector3):boolean{return this.owner.side==='near'?p.z>0:p.z<0;}
 private landsInCircle(shuttle:ShuttleController):boolean{
  const p=predictLanding(shuttle.state,config.shuttle)?.pos;
  return Boolean(p&&this.onOwnSide(p)&&Math.hypot(p.x-this.owner.pos.x,p.z-this.owner.pos.z)<=config.swing.receiveLandingRadius);
 }
 private advanceKeyboardStroke(shuttle:ShuttleController,opts:SwingOptions,frame:PlayerIntent):void{
  const pending=this.buffered,mode=pending?.keyboardSmash;
  if(!pending||!mode)return;
  if(!this.canKeyboardSmash(shuttle)){this.clearBufferedStroke();return;}
  const params={shuttle:shuttle.state,playerPos:this.owner.pos,playerYaw:frame.facingYaw,
   side:this.owner.side,keyboardSmash:mode,playerVy:this.owner.airborne?this.owner.vel.y:undefined};
  if(mode==='air'&&this.owner.grounded){
   if(pending.startJump&&this.owner.jump.phase==='grounded'){
    // Time the combo for the top of the jump, not a marginal contact just
    // before landing. A very early press therefore waits on the ground.
    const flightTime=config.jump.startup+Math.sqrt(2*config.jump.height/config.jump.gravity)+.045;
    if(predictTimingCue({...params,horizonSeconds:flightTime,jumpStartsAfter:config.jump.startup})){
     frame.jumpPressed=true;pending.startJump=false;
    }
   }
   return;
  }
  if(mode==='ground'&&this.owner.airborne){this.clearBufferedStroke();return;}
  const windup=config.swing.powerDuration*config.swing.idealPhase;
  const cue=predictTimingCue({...params,horizonSeconds:windup+this.dt});
  if(!cue)return;
  const bot=opts.bot===true;
  // The cue opens at the very top of the smash window. Without the arcade guidance a contact there
  // is lost by a centimetre, so a bot lets the cork drop into the window first.
  if(bot&&(pending.settle??=config.bot.attack.contactDelay)>1e-9){pending.settle-=this.dt;return;}
  // Keep aiming through the hold; an early E should not freeze the target.
  const current={...pending.intent,facingYaw:frame.facingYaw,aim:frame.aim};
  this.clearBufferedStroke();this.charge=pending.charge;
  this.begin('power',current,shuttle,{...opts,bot:false,receiveAssist:!bot&&opts.receiveAssist,airSmash:mode==='air',keyboardSmash:mode,assist:true},undefined,cue.contactSeconds);
  this.unguided=bot;
 }
 private advanceBufferedStroke(dt:number,shuttle:ShuttleController,opts:SwingOptions,justQueued:boolean,frame:PlayerIntent):void{
  const pending=this.buffered;
  if(!pending||this.state!=='ready')return;
  if(pending.keyboardSmash){
   if(!justQueued)pending.remaining-=dt;
   if(pending.remaining< -1e-9){this.clearBufferedStroke();return;}
   this.advanceKeyboardStroke(shuttle,opts,frame);return;
  }
  if(!this.canBuffer(shuttle)||pending.airSmash&&!justQueued&&!this.owner.airborne&&this.owner.jump.phase==='grounded'){
   this.clearBufferedStroke();return;
  }
  if(!justQueued)pending.remaining-=dt;
  if(pending.remaining< -1e-9){
   this.clearBufferedStroke();this.emitMiss();return;
  }
  const cfg=config.swing;
  const windup=(pending.button==='power'?cfg.powerDuration:cfg.softDuration)*cfg.idealPhase;
  const guided=Boolean(opts.receiveAssist&&this.canAssistReceive(shuttle));
  const horizontalScale=guided?cfg.receiveHorizontalScale:1;
  const cue=predictTimingCue({shuttle:shuttle.state,playerPos:this.owner.pos,playerYaw:this.owner.facingYaw,
   side:this.owner.side,button:pending.button,horizonSeconds:windup+dt,horizontalScale,useForwardContact:true,
   receiveFootZone:guided,playerVy:this.owner.airborne?this.owner.vel.y:undefined,airSmash:pending.airSmash});
  if(cue&&cue.countdownSeconds<=dt+1e-9){
   this.clearBufferedStroke();this.charge=pending.charge;
   this.begin(pending.button,pending.intent,shuttle,{...opts,aimHeight:pending.aimHeight,airSmash:pending.airSmash});
  }
 }
 /** Start a forced low-hand service swing following a toss. */
 startServe(shot:'serveLong'|'serveShort',intent:PlayerIntent,shuttle:ShuttleController,idealDelay:number):void {
  this.charge=shot==='serveLong'?Math.max(this.charge,0.65):1;
  this.begin(shot==='serveLong'?'power':'soft',intent,shuttle,{},shot,idealDelay);
 }
 private begin(button:Button,intent:PlayerIntent,shuttle:ShuttleController,opts:SwingOptions,forced?:ShotType,delay?:number):void {
  const cfg=config.swing;
  this.duration=button==='power'?cfg.powerDuration:cfg.softDuration;
  this.contactIdeal=this.duration*cfg.idealPhase;
  const predictAt=delay!==undefined&&delay>=0?Math.min(delay,this.duration*cfg.activeEnd):this.contactIdeal;
  const future=simulateUntil(shuttle.state,config.shuttle,(_p,_v,t)=>t>=predictAt-1e-8,
    predictAt,config.physics.fixedDt)?.pos??shuttle.state.pos;
  this.humanStroke=!opts.bot&&!forced;this.unguided=false;
  this.airSmash=Boolean(this.humanStroke&&opts.airSmash);
  this.keyboardSmash=this.humanStroke?(opts.keyboardSmash??null):null;
  if(this.keyboardSmash)this.contactIdeal=predictAt;
  const zone=heightZone(future.y);
  this.predicted.copy(future);
  if(this.humanStroke){
   // Align the contact relative to the moving shoulder, including a jump's
   // rise and fall. The swept face still has to physically reach the cork.
   const v=this.owner.vel,dt=predictAt;
   this.predicted.x-=v.x*dt*(this.owner.airborne?1:config.movement.swingSpeedMul);
   this.predicted.z-=v.z*dt*(this.owner.airborne?1:config.movement.swingSpeedMul);
   if(this.owner.airborne)this.predicted.y-=Math.max(-this.owner.pos.y,v.y*dt-.5*config.jump.gravity*dt*dt);
  }
  const local=this.localContact.copy(this.predicted).sub(this.owner.pos).applyAxisAngle(UP,-this.owner.facingYaw);
  local.x*=this.owner.motion.hand;
  const auto=this.humanStroke&&intent.autoStroke&&!this.keyboardSmash;
  this.family=forced?'serve':auto?(zone==='high'?'overhead':'under'):this.humanStroke?(button==='power'?'overhead':'under'):
    zone==='high'?'overhead':zone==='low'?'under':'side';
  this.hand=forced ? (forced==='serveShort'?'back':'fore')
   :this.humanStroke&&!auto&&button==='power'?'fore':local.x<-.12?'back':'fore';
  const dist=Math.abs(this.owner.pos.z);
  let shot=forced??(opts.bot
   ?(intent.preferredShot??selectBotShot(button,zone,this.owner.airborne,intent.backHeld,dist))
   :selectShot(button,zone,this.owner.airborne,intent.backHeld,dist,Math.abs(intent.aim.z),
     Math.abs(intent.aim.x-this.owner.pos.x),this.hand==='back'));
  if(this.airSmash)shot='jumpSmash';
  else if(this.keyboardSmash==='ground')shot='halfSmash';
  else if(auto){
   const shallow=Math.abs(intent.aim.z)<=cfg.netShotMaxDist;
   // The lower button with the combined release is move assist: a deep ball is never a flat drive.
   shot=shallow?'drop':zone==='high'?'clear':zone==='low'||button==='soft'?'lift':'drive';
  }
  else if(this.humanStroke&&opts.aimHeight){
   const shallow=Math.abs(intent.aim.z)<=cfg.netShotMaxDist;
   if(opts.aimHeight>0)shot=button==='power'&&zone==='high'?(this.owner.airborne?'attackClear':'clear'):'lift';
   else if(shot==='lift'||shot==='clear'||shot==='attackClear'){
    // Preserve a lifting option from below net level when driving deep is infeasible.
    if(zone==='high')shot=shallow?'drop':button==='power'?'halfSmash':'drive';
    else if(shallow&&dist<=cfg.netShotMaxDist)shot='netShot';
    else if(zone==='mid')shot='drive';
   }
  }
  this.receiveAssist=Boolean(opts.receiveAssist&&this.humanStroke);
  const valid=opts.allowedShots;
  if(valid?.length&&!valid.includes(shot)) {this.reset();return;}
  this.shot=shot;
  if(shot==='jumpSmash'&&!this.owner.stamina.spend(config.stamina.jumpSmash)){
   if(this.airSmash)this.charge=Math.min(this.charge,cfg.airSmashTiredCharge);
   else this.shot='halfSmash';
  }
  // A standing smash also costs stamina; a tired player still hits it, only softer.
  if(this.shot==='halfSmash'&&!this.owner.stamina.spend(config.stamina.smash))this.charge=Math.min(this.charge,cfg.airSmashTiredCharge);
  this.reachBonus=this.owner.lungeDive.reachBonus();
  this.assist=null;this.fitPending=true;
  const right=this.hand==='fore'?1:-1;
  const estimatedY=forced?0.9:zone==='high'?1.56:zone==='mid'?1.02:0.48;
  this.reach.set(local.x-right*0.47,local.y-estimatedY,local.z+0.5);
  this.aim.copy(intent.aim);this.scatterMul=opts.scatterMul;this.easyAssist=Boolean(opts.assist&&!forced);
  this.prior=0;this.elapsed=0;this.state='swinging';this.resolved=false;this.finishStart=1;this.serve=Boolean(forced);
 }
 private strokePose(phase:number,out:Pose):Pose{
  return this.humanStroke
   ?rallyPose(this.family==='overhead',this.hand,this.shot,phase,this.charge,this.localContact,out,this.assist,this.owner.motion)
   :swingPose(this.family,this.hand,phase,this.charge,this.reach,out,this.reachBonus,this.shot,this.owner.motion);
 }
 /** Return the layered charge/swing pose; ready has no upper override. */
 upperPose(out:Pose):Pose|null{
  if(this.state==='ready'||this.dive) return null;
  let ph=this.state==='charging'?-this.charge-0.0001:this.elapsed/this.duration;
  // Ease into the finish, then let the animation mixer recover from there.
  // Keep the full sweep available until a contact is actually resolved.
  if(this.resolved&&this.finishStart<1&&ph>this.finishStart){
   const remaining=1-this.finishStart;
   const u=Math.min(1,(ph-this.finishStart)/remaining);
   ph=this.finishStart+remaining*u*(1-.5*u);
  }
  if(this.fitPending&&this.state==='swinging'){this.fitPending=false;this.fitReach();}
  this.strokePose(ph,out);
  if(!this.humanStroke&&this.assist&&ph>=0&&ph<=1){
   const weight=Math.sin(Math.PI*ph);
   const q=new Quaternion().slerp(this.assist,weight).multiply(new Quaternion().setFromEuler(out.rot.armR));
   out.rot.armR.setFromQuaternion(q,'XYZ');
  }
  if(this.guidePoint)this.refine(out,this.guidePoint);
  return out;
 }
 /** Compute one bounded alignment at the intended phase, on the actual rigid arm. */
 private fitReach():void{
  const r=this.rig,arm=r.racketArm,parent=arm?.parent;
  if(!arm||!parent||!r.apply||!r.racketFaceLocal)return;
  const pose=this.strokePose(config.swing.idealPhase,createPose());
  r.apply(pose);parent.updateWorldMatrix(true,true);
  const face=r.racketFaceWorld(new Vector3());
  const delta=this.predicted.clone().sub(face).applyAxisAngle(UP,-this.owner.facingYaw);
  const s=config.swing,b=this.reachBonus;
  const limit=(x:number,n:number)=>Math.max(-n,Math.min(n,x));
  if(!this.humanStroke||this.unguided)delta.set(limit(delta.x,s.reachX+b),limit(delta.y,s.reachY+b),limit(delta.z,s.reachZ+b));
  const desired=parent.worldToLocal(face.add(delta.applyAxisAngle(UP,this.owner.facingYaw))).sub(arm.position);
  const current=r.racketFaceLocal.clone().applyQuaternion(arm.quaternion);
  if(desired.lengthSq()<1e-8||current.lengthSq()<1e-8)return;
  const q=new Quaternion().setFromUnitVectors(current.normalize(),desired.normalize()).multiply(arm.quaternion);
  const adjusted=new Euler().setFromQuaternion(q,'XYZ');
  const h=this.owner.motion.hand;
  const corrected=new Quaternion().setFromEuler(new Euler(-adjusted.x,h*adjusted.y,-h*adjusted.z,'XYZ'));
  this.assist=corrected.multiply(new Quaternion().setFromEuler(pose.rot.armR).invert());
 }

 /** During a return, use the closer of the authored and assisted physical poses. */
 guide(shuttle:ShuttleController):void{
  this.guidePoint=null;
  if(this.dive||this.serve||this.state!=='swinging'||!shuttle.inPlay||shuttle.lastHitter===this.owner.side)return;
  if(this.humanStroke&&!this.unguided&&(!this.receiveAssist||!this.canAssistReceive(shuttle)))return;
  const phase=this.elapsed/this.duration;
  if(phase<config.swing.activeStart||phase>config.swing.activeEnd)return;
  // Don't steer the longer arm into a chest-height cork during the take-back.
  const compact=this.humanStroke&&(this.shot==='drive'||this.shot==='netShot');
  if(compact&&phase<.33)return;
  const next={pos:shuttle.state.pos.clone(),vel:shuttle.state.vel.clone()};
  integrateShuttle(next,config.shuttle,this.dt*0.5);this.guidePoint=next.pos;
  if(compact&&phase<.45)this.guidePoint.lerp(this.hitbox.curr,(.45-phase)/.12);
 }
 private refine(pose:Pose,target:Vector3):void{
  const rig=this.rig,arm=rig.racketArm,parent=arm?.parent;
  if(!arm||!parent||!rig.apply||!rig.racketFaceLocal)return;
  rig.apply(pose);parent.updateWorldMatrix(true,true);
  const base=rig.racketFaceWorld(new Vector3()),old=pose.rot.armR.clone(),distance=base.distanceToSquared(target);
  if(distance<=0.003)return;
  const requested=target.clone().sub(base).applyAxisAngle(UP,-this.owner.facingYaw),s=config.swing,b=this.reachBonus;
  const cap=(n:number,lim:number)=>Math.max(-lim,Math.min(lim,n));
  requested.set(cap(requested.x,s.reachX+b),cap(requested.y,s.reachY+b),cap(requested.z,s.reachZ+b));
  const desired=parent.worldToLocal(base.clone().add(requested.applyAxisAngle(UP,this.owner.facingYaw))).sub(arm.position);
  if(desired.lengthSq()<1e-9)return;
  const initial=arm.quaternion.clone(), from=rig.racketFaceLocal.clone().applyQuaternion(initial);
  if(from.lengthSq()<1e-9)return;
  const fit=new Quaternion().setFromUnitVectors(from.normalize(),desired.normalize()).multiply(initial);
  for(const part of [1,0.65,0.35]){
   const e=new Euler().setFromQuaternion(new Quaternion().slerpQuaternions(initial,fit,part));
   const h=this.owner.motion.hand;
   pose.rot.armR.set(-e.x,h*e.y,-h*e.z,'XYZ');rig.apply(pose);
   const result=rig.racketFaceWorld(new Vector3());
   const moved=result.clone().sub(base).applyAxisAngle(UP,-this.owner.facingYaw);
   if(result.distanceToSquared(target)<distance&&Math.abs(moved.x)<=s.reachX+b&&Math.abs(moved.y)<=s.reachY+b&&Math.abs(moved.z)<=s.reachZ+b)return;
  }
  pose.rot.armR.copy(old);
 }
 private emitMiss():void{
  const {side,seatId}=this.owner;
  this.events.emit('swingMissed',{owner:side,...(seatId&&{seatId})});
 }
 /** Find and play this tick's contact. Singles only: doubles must compare every racket first. */
 resolveContact(shuttle:ShuttleController):void{this.commitContact(shuttle,this.probeContact(shuttle));}
 /** End this swing's claim on the shuttle without a hit or a miss: a teammate got there first. */
 forfeit():void{this.resolved=true;}
 /** Sweep the face and shuttle through this fixed tick, clipping to the active window. */
 probeContact(shuttle:ShuttleController):RacketContact|null{
  this.hitbox.sample(this.rig);
  const rootDy=this.sampledOwnerY===null?0:this.owner.pos.y-this.sampledOwnerY;
  this.sampledOwnerY=this.owner.pos.y;
  if(this.state!=='swinging')return null;
  const cfg=config.swing;
  const normalStart=this.dive?this.contactIdeal*.25:this.duration*cfg.activeStart;
  const start=this.keyboardSmash?Math.min(normalStart,this.contactIdeal):normalStart;
  const end=this.swingEnd;
  // A wind-up can pass through the cork on the way back. Only score the
  // requested stroke direction when the actual strings move through it.
  const dy=this.hitbox.curr.y-this.hitbox.prev.y-(this.airSmash?rootDy:0);
  const forwardStroke=!this.humanStroke||(this.family==='under'?dy>=0:dy<=0);
  const valid=(forwardStroke||this.keyboardSmash!==null)&&shuttle.inPlay&&!shuttle.held&&(this.serve||shuttle.lastHitter!==this.owner.side||shuttle.lastHitterSeat!==this.owner.seatId);
  if(!this.resolved&&valid&&this.elapsed>=start&&this.prior<=end&&this.dt>0&&this.shot){
   const before=shuttle.state.pos;
   const after={pos:before.clone(),vel:shuttle.state.vel.clone()};
   integrateShuttle(after,config.shuttle,this.dt);
   const lo=Math.max(0,(start-this.prior)/this.dt),hi=Math.min(1,(end-this.prior)/this.dt);
   let hit=this.hitbox.sweep(before,after.pos,lo,hi);
   if(!hit&&this.receiveAssist&&this.canAssistReceive(shuttle)){
    const assisted=this.hitbox.sweep(before,after.pos,lo,hi,cfg.receiveHorizontalScale);
    if(assisted&&this.onOwnSide(assisted.point)&&assisted.point.y>config.shuttle.corkRadius){
     const net=sweptShuttleNet(before,after.pos,config.shuttle.radius);
     if(!net||assisted.t<net.t)hit=assisted;
    }
   }
   if(this.keyboardSmash){
    const mode=this.keyboardSmash;
    const covered=this.canKeyboardSmash(shuttle)&&(mode==='ground'?this.owner.grounded:this.owner.airborne);
    const net=sweptShuttleNet(before,after.pos,config.shuttle.radius);
    if(!covered||hit&&(!keyboardSmashContact(hit.point,this.owner.pos,this.owner.pos.y,mode,this.owner.side)||net&&hit.t>=net.t))hit=null;
    if(!hit&&covered&&!this.unguided&&this.elapsed>=this.contactIdeal){
     // Arcade guidance for the explicit E action only: use the same high-cork
     // window as the cue. No larger hitbox for a mouse stroke or for the bot.
     const t=Math.max(lo,Math.min(hi,(this.contactIdeal-this.prior)/this.dt));
     const point=before.clone().lerp(after.pos,t);
     if(keyboardSmashContact(point,this.owner.pos,this.owner.pos.y,mode,this.owner.side)&&(!net||t<net.t)){
      hit={t,point,centering:.95};
     }
    }
   }
   // ShuttleController advances the floor sweep after this method. A dive
   // cannot rescue a cork that touched the floor earlier in the same tick.
   if(hit&&hit.point.y>config.shuttle.corkRadius&&(!this.airSmash||this.owner.airborne&&hit.point.y>=cfg.airSmashMinWorldY))return hit;
  }
  return null;
 }
 private get swingEnd():number{return this.dive?this.duration:this.duration*config.swing.activeEnd;}
 /** Play a probed contact, then close the swing when its active window has passed. */
 commitContact(shuttle:ShuttleController,hit:RacketContact|null):void{
  if(this.state!=='swinging')return;
  if(hit&&this.shot){
    const {side,seatId}=this.owner;
    const actual=this.prior+hit.t*this.dt;
    // The long racket sweep touches with its leading edge before its center reaches the cork.
    const timingError=actual-this.contactIdeal+(this.airSmash&&!this.keyboardSmash?config.swing.airSmashEdgeLead:0);
    const out=computeOutcome({shot:this.shot,from:hit.point,aim:this.aim,errorS:timingError,
      upstroke:this.dive?true:this.humanStroke?this.family==='under':undefined,
      centering:hit.centering,charge:this.charge,backhand:this.hand==='back',side,rng:this.rng,scatterMul:this.scatterMul,assist:this.easyAssist});
    shuttle.launch(hit.point,out.vel,side,seatId);
    this.events.emit('shuttleHit',{owner:side,...(seatId&&{seatId}),pos:hit.point.clone(),speed:out.speed,shot:this.shot,grade:out.grade,errorMs:out.errorMs});
    this.resolved=true;
    this.finishStart=Math.max(.6,this.elapsed/this.duration);
  }
  if(this.elapsed>=this.swingEnd){
   if(!this.resolved)this.emitMiss();
   if(this.dive)this.reset();
   else {this.state='follow';this.owner.swingSpeedMul=1;}
  }
 }
}

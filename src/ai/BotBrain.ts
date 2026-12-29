import { Vector3 } from 'three';
import { COURT, inDoubles, inSingles, netTopY } from '../court/CourtGeometry';
import { config,type Difficulty } from '../game/GameConfig';
import { emptyIntent,other,type PlayerIntent,type ShotType,type Side } from '../game/types';
import type { PlayerController } from '../player/PlayerController';
import { integrateShuttle,type ShuttleState } from '../shuttle/ShuttlePhysics';
import { computeOutcome } from '../shots/ShotOutcome';
import type { BotPerception } from './BotPerception';
import { diveSpot,smashSpot,smashTarget,type SmashSpot } from './BotSkills';
import { botStyle,difficultyParams,type BotParams,type BotStrength } from './Difficulty';
/** World data the AI can act upon. Actual rally shots come from perception. */
export interface BotView {self:PlayerController;opponentPos:Vector3;shuttle:ShuttleState|null;shuttleInPlay:boolean;lastHitter:Side|null;serving:boolean;serveKind?:'long'|'short';racketReady?:boolean;
 /** Doubles: where to wait when not playing the shuttle; the default is the middle of the half. */
 home?:Vector3;
 /** Doubles: a partner is responsible for this shuttle, so cover and never swing. */
 yields?:boolean}
export interface BotBrainOptions {
 /** Enable planned, ground-based returns for a Normal bot on either side. */
 rallyAssist?:boolean;
 /** Play shuttles out to the doubles sidelines. */
 doubles?:boolean;
}
type Choice={shot:ShotType;power:boolean;back:boolean;jump:boolean};
/** Normal return stance calibrated against the real racket, not a larger hitbox. */
const normalReturn={maxContactY:1.5,forwardTrim:.15,windupReserve:.14,targetZ:3.2,targetLateralTrack:.15};

/** Pick a playable stroke and an open lane; the real swing still decides contact. */
export function competitiveReturn(contact:Vector3,opponent:Vector3):{shot:ShotType;target:Vector3} {
 const d=Math.abs(contact.z), front=opponent.z<2.5, deep=opponent.z>3.65;
 const x=(opponent.x>=0?-1:1)*1.65;
 let shot:ShotType,depth:number,lane=x;
 if(contact.y<config.swing.zoneLow){
  if(d<1.6&&deep){shot='netShot';depth=.8;lane*=.7;}
  else{shot='lift';depth=front?5.5:4.2;}
 }else if(contact.y<config.swing.zoneHigh){
  if(contact.y>=1.12&&d<3.3&&!deep){shot='drive';depth=4.1;}
  else if(d<2.8&&deep){shot='block';depth=1.55;lane*=.8;}
  else{shot='lift';depth=front?5.5:4.2;}
 }else if(d<5.2&&deep){shot='drop';depth=1.5;lane*=.8;}
 else if(d<4.7&&contact.y>=1.38&&!front){shot='halfSmash';depth=3.6;}
 else{shot='clear';depth=front?5.65:4.8;}
 return {shot,target:new Vector3(lane,0,depth)};
}
/** Screen flat attacks with normal flight physics; never change the actual stroke. */
function attackClearsTape(shot:ShotType,contact:Vector3,target:Vector3,charge:number,backhand:boolean,side:Side):boolean{
 const {shuttle,physics}=config;
 const vel=computeOutcome({shot,from:contact,aim:target,errorS:0,centering:.6,charge,backhand,
  side,rng:()=>0,assist:true}).vel;
 const flight={pos:contact.clone(),vel};
 for(let t=0;t<1.5;t+=physics.fixedDt){
  const {x,y,z}=flight.pos;
  integrateShuttle(flight,shuttle,physics.fixedDt);
  if(z*contact.z>0&&flight.pos.z*contact.z<=0){
   const f=-z/(flight.pos.z-z);
   return y+(flight.pos.y-y)*f>=netTopY(x+(flight.pos.x-x)*f)+shuttle.radius+.055;
  }
  if(flight.pos.y<shuttle.corkRadius)return false;
 }
 return false;
}
/** Far-side planning coordinates keep the opponent at positive z; near is a half turn. */
const courtSign=(side:Side):1|-1=>side==='far'?1:-1;
/** Evaluate the return table in the hitter's own frame, then turn its target back. */
function mirroredReturn(contact:Vector3,opponent:Vector3,m:1|-1):{shot:ShotType;target:Vector3} {
 if(m===1)return competitiveReturn(contact,opponent);
 const turn=(p:Vector3)=>new Vector3(-p.x,p.y,-p.z),pick=competitiveReturn(turn(contact),turn(opponent));
 return {shot:pick.shot,target:turn(pick.target)};
}
const aimYaw=(a:Vector3,b:Vector3)=>Math.atan2(a.x-b.x,a.z-b.z);
/** Plans movement, interception and input edges without directly mutating players. */
export class BotBrain {
 debug:{intercept?:Vector3;plannedShot?:ShotType;target?:Vector3}={};
 private readonly difficulty:Difficulty;
 private readonly params:BotParams;
 private serve: {short:boolean;wait:number;toss:number;release:number;done:boolean}|null=null;
 private charging=false;
 private cool=0;
 private planned:Choice|null=null;
 private error=0;
 private resultTarget:Vector3|null=null;
 private rallyTiming:number|null=null;
 private rallyAim:Vector3|null=null;
 /** Rally strokes this bot has played since the last service. */
 private strokes=0;
 /** Building strokes this rally asks for on top of the usual ones; null until the first chance to attack. */
 private extraBuildUp:number|null=null;
 private pressure:ShotType|null=null;
 private pressureDecided=false;
 /** Smash chosen for this incoming shuttle; `pressed` once the stroke has been asked for. */
 private attack:{mode:SmashSpot['mode'];aim:Vector3;pressed:boolean}|null=null;
 private attackDecided=false;
 private diveDecided=false;
 private hardRead:{fast:boolean;smashPace:boolean;age:number}|null=null;
 constructor(private readonly strength:BotStrength, private rng:()=>number, private options:BotBrainOptions={}) {
  this.difficulty=botStyle(strength);this.params=difficultyParams(strength);
 }
 /** Signed timing bias in seconds, sampled once per shot. */
 sampleTiming():number {return Math.sqrt(-2*Math.log(Math.max(1e-8,this.rng())))*Math.cos(2*Math.PI*this.rng())*this.params.timingSigmaMs/1000;}
 private targetFor(side:Side, opponent:Vector3):Vector3 {
  const sign=side==='near'?1:-1, xs=COURT.singlesHalfWidth-0.35;
  let best=new Vector3(), dist=-1;
  for(const x of [-xs,xs])for(const z of [0.9,3.5,6.15]){
   const p=new Vector3(x,0,sign*z);
   const d=p.distanceToSquared(opponent);if(d>dist){dist=d;best=p;}
  }
  const a=this.rng()*2*Math.PI,r=Math.sqrt(this.rng())*0.4*this.params.scatterMul;
  best.x=Math.max(-xs,Math.min(xs,best.x+r*Math.cos(a)));
  best.z=sign*Math.max(0.35,Math.min(COURT.halfLength-0.2,Math.abs(best.z)+r*Math.sin(a)));
  return best;
 }
 private choose(h:number,z:number):Choice {
  const r=this.rng(), near=Math.abs(z)<4.5;
  const shot:ShotType=h>=config.swing.zoneHigh?(near?(r<.6?'jumpSmash':r<.8?'drop':'clear'):(r<.5?'clear':r<.85?'drop':'halfSmash')):
    h>=config.swing.zoneLow?(r<.6?'drive':'block'):(r<.55||Math.abs(z)>config.swing.netShotMaxDist?'lift':'netShot');
  return {shot,power:!['drop','block','netShot'].includes(shot),back:shot==='clear',jump:shot==='jumpSmash'};
 }
 private get halfWidth():number{return this.options.doubles?COURT.doublesHalfWidth:COURT.singlesHalfWidth;}
 /** Inside this format's court, or close enough outside it to be worth playing. */
 private playable(x:number,z:number,side:Side):boolean{return (this.options.doubles?inDoubles:inSingles)(x,z,side,.4);}
 /** Where this player would meet the shuttle if they set off after `delay` seconds, how soon, and how far they must run; null if it never comes down in court. */
 reach(shuttle:ShuttleState,self:PlayerController,delay=0):{pos:Vector3;t:number;run:number;reachable:boolean}|null{
  const hit=this.assistIntercept(shuttle,self,aimYaw(self.pos,new Vector3(0,0,courtSign(self.side)*normalReturn.targetZ)),delay);
  return hit&&{pos:hit.pos,t:hit.t,run:Math.hypot(hit.stand.x-self.pos.x,hit.stand.z-self.pos.z),reachable:hit.reachable};
 }
 private stand(p:Vector3, self:PlayerController,yaw:number,forwardTrim=0):Vector3 {
  const sign=self.side==='near'?1:-1,c=Math.cos(yaw),s=Math.sin(yaw);
  const reachX=self.motion.hand*(p.y>=config.swing.zoneHigh?0.38:0.45);
  const reachZ=(p.y>=config.swing.zoneHigh?0.46:0.62)-forwardTrim;
  const x=p.x-(reachX*c-reachZ*s), z=p.z-(-reachX*s-reachZ*c);
  return new Vector3(Math.max(-this.halfWidth,Math.min(this.halfWidth,x)),0,
   sign*Math.max(config.movement.netGap+0.06,Math.min(COURT.halfLength+1,sign*z)));
 }
 private intercept(s:ShuttleState,self:PlayerController):{pos:Vector3;stand:Vector3;t:number}|null {
  const a={pos:s.pos.clone(),vel:s.vel.clone()}, step=1/120;
  let fallback:null|{pos:Vector3;stand:Vector3;t:number}=null;
  for(let j=1;j<=300;j++){
   integrateShuttle(a,config.shuttle,step);
   if(a.pos.y<config.shuttle.corkRadius)break;
   if(j%3 || a.pos.y<.22 || a.pos.y>2.6 || a.pos.z*(self.side==='near'?1:-1)<=0 || !this.playable(a.pos.x,a.pos.z,self.side))continue;
   const stand=this.stand(a.pos,self,aimYaw(self.pos,this.resultTarget??new Vector3(0,0,self.side==='near'?-4:4))), t=j*step;
   const d=Math.hypot(stand.x-self.pos.x,stand.z-self.pos.z);
   const v=(self.stamina.value>config.stamina.lunge?config.movement.sprintSpeed:config.movement.walkSpeed)*this.params.speedMul;
   if(d>v*t+.15)continue;
   const result={pos:a.pos.clone(),stand,t};
   fallback??=result;
   if(a.pos.y>=1.3)return result;
  }
  return fallback;
 }
 private move(i:PlayerIntent, self:PlayerController, stand:Vector3):number {
  const x=stand.x-self.pos.x,z=stand.z-self.pos.z,n=Math.hypot(x,z),c=Math.cos(i.facingYaw),s=Math.sin(i.facingYaw);
  if(n>0.09){const f=Math.min(1,n*5)*this.params.speedMul/n; i.moveX=(x*c-z*s)*f;i.moveY=(-x*s-z*c)*f;}
  return n;
 }
 private assistIntercept(s:ShuttleState,self:PlayerController,yaw:number,delay=0):{pos:Vector3;stand:Vector3;t:number;reachable:boolean}|null {
  const a={pos:s.pos.clone(),vel:s.vel.clone()},step=config.physics.fixedDt,tune=config.bot.rallyAssist;
  const hard=this.difficulty==='hard', quick=hard&&this.hardRead?.fast===true;
  const speed=(self.stamina.value>config.stamina.lunge?config.movement.sprintSpeed:config.movement.walkSpeed)*this.params.speedMul;
  const m=courtSign(self.side);
  let fallback:null|{pos:Vector3;stand:Vector3;t:number;reachable:boolean}=null,fallbackShortfall=Infinity;
  for(let j=1;j<=Math.ceil(tune.maxPlanSeconds/step);j++){
   integrateShuttle(a,config.shuttle,step);
   const {x,y,z}=a.pos;
   if(y<=config.shuttle.corkRadius)break;
   if((!quick&&j%3)||a.vel.y>(quick ? .5 : 0)||y<(quick ? .26 : tune.minContactY)||y>Math.min(tune.maxContactY,normalReturn.maxContactY)||z*m>=0||!this.playable(x,z,self.side))continue;
   // A compact return needs a shallower forward offset than a full overhead swing.
   const stand=this.stand(a.pos,self,yaw,normalReturn.forwardTrim+(quick ? (this.hardRead?.smashPace ? .15 : .20) : 0)),t=j*step;
   if(quick&&!this.hardRead?.smashPace&&self.motion.hand*x*m>1.15&&z*m<-2.3){
    // In the receiver's own frame this is the wide backhand lane. Put the body closer
    // to the shuttle's original side instead of running past it to set up.
    const shift=.45*self.motion.hand;
    stand.x=Math.max(-this.halfWidth,Math.min(this.halfWidth,stand.x+shift*Math.cos(yaw)));
    stand.z=m*Math.max(-COURT.halfLength-1,Math.min(-config.movement.netGap-.06,m*(stand.z-shift*Math.sin(yaw))));
   }
   const d=Math.hypot(stand.x-self.pos.x,stand.z-self.pos.z);
   let travel=speed*Math.max(0,t-delay-Math.max(tune.windupMoveReserve,normalReturn.windupReserve));
   if(quick){
    // Estimate ground travel with current momentum and acceleration, not instant top speed.
    const driveTime=Math.max(0,t-.072);
    const v=d>1e-6?(self.vel.x*(stand.x-self.pos.x)+self.vel.z*(stand.z-self.pos.z))/d:0;
    const accel=config.movement.groundAccel,toSpeed=Math.max(0,(speed-v)/accel);
    const accelerating=Math.min(driveTime,toSpeed);
    travel=Math.max(0,v*accelerating+.5*accel*accelerating**2+speed*(driveTime-accelerating));
   }
   const shortfall=d-travel-tune.arrivalSlack;
   if(shortfall<=0)return {pos:a.pos.clone(),stand,t,reachable:true};
   if(shortfall<fallbackShortfall){fallback={pos:a.pos.clone(),stand,t,reachable:false};fallbackShortfall=shortfall;}
  }
  return fallback;
 }
 /** Whether this rally has had enough building strokes to attack; `patience` sometimes asks for one more. */
 private builtUp(strokes:number):boolean {
  const {patience}=this.params;
  if(!patience||this.options.doubles)return this.strokes>=strokes;
  return this.strokes>=strokes+(this.extraBuildUp??=this.rng()<patience?1:0);
 }
 /** After a building stroke, Normal attacks the open lane with a drive or a short ball. */
 private planPressure(contact:Vector3,opponent:Vector3,m:1|-1):{shot:ShotType;target:Vector3}|null {
  const tune=config.bot.rallyAssist.pressure;
  if(contact.y<config.swing.zoneLow)return null;
  const drive=this.rng()<tune.driveShare;
  const shot:ShotType=drive?'drive':contact.y>=config.swing.zoneHigh?'drop':'block';
  const lane=opponent.x*m>=0?-1:1,lateral=tune.lateralMin+(tune.lateralMax-tune.lateralMin)*this.rng();
  return {shot,target:new Vector3(m*lane*lateral,0,m*(drive?tune.driveDepth:tune.shortDepth))};
 }
 /** Smash a high shuttle with the player's own E stroke, jumping when chosen. Null leaves the shuttle to the ordinary return. */
 private smashReturn(i:PlayerIntent,view:BotView,shuttle:ShuttleState):PlayerIntent|null {
  const self=view.self,{skills}=this.params,tune=config.bot.attack;
  const speed=(self.stamina.value>config.stamina.lunge?config.movement.sprintSpeed:config.movement.walkSpeed)*this.params.speedMul;
  const find=(mode:SmashSpot['mode'],aim:Vector3)=>smashSpot(shuttle,self,mode,speed,p=>this.stand(p,self,aimYaw(self.pos,aim)));
  if(!this.attackDecided){
   this.attackDecided=true;
   const roll=this.rng(),mode=roll<skills.jumpSmash?'air':roll<skills.jumpSmash+skills.smash?'ground':null;
   const cost=mode==='air'?config.stamina.jumpSmash:config.stamina.smash;
   if(mode&&this.builtUp(skills.buildUp)&&self.grounded&&self.stamina.value>=cost){
    const aim=smashTarget(view.opponentPos,self.side,this.rng);
    if(find(mode,aim))this.attack={mode,aim,pressed:false};
   }
  }
  const attack=this.attack;
  if(!attack)return null;
  i.aim.copy(attack.aim);i.facingYaw=aimYaw(self.pos,i.aim);
  const spot=find(attack.mode,attack.aim);
  if(attack.pressed){
   // The queue lets go of a stroke it cannot play any more; return the shuttle the ordinary way then.
   if(view.racketReady!==false){this.attack=null;this.charging=false;return null;}
  }else if(!spot){this.attack=null;return null;}
  if(spot){
   const distance=this.move(i,self,spot.stand);
   i.sprint=distance>config.movement.walkSpeed*spot.t*.8&&self.stamina.value>config.stamina.lunge;
   if(!attack.pressed&&view.racketReady!==false&&distance<=tune.pressRadius&&spot.t<=tune.pressSeconds){
    attack.pressed=this.charging=true;this.strokes++;
    i.smashPressed=true;i.jumpPressed=attack.mode==='air';
   }
   this.debug={intercept:spot.pos,plannedShot:attack.mode==='air'?'jumpSmash':'halfSmash',target:i.aim.clone()};
  }
  return i;
 }
 /** Dive with the player's own Q save when running can no longer reach the shuttle. */
 private rescue(i:PlayerIntent,view:BotView,shuttle:ShuttleState):boolean {
  const self=view.self;
  if(this.diveDecided||view.racketReady===false||!self.grounded||self.lungeDive.state!=='none'||self.stamina.value<config.stamina.dive)return false;
  const spot=diveSpot(shuttle,self,self.side,Boolean(this.options.doubles));
  if(!spot)return false;
  this.diveDecided=true;
  if(this.rng()>=this.params.skills.dive)return false;
  // A high ball down the middle buys the time to get up again.
  i.aim.set(0,0,courtSign(self.side)*config.bot.rescue.returnDepth);
  i.facingYaw=aimYaw(self.pos,i.aim);
  this.move(i,self,spot.pos);
  i.sprint=i.lungePressed=true;
  this.debug={intercept:spot.pos,plannedShot:'lift',target:i.aim.clone()};
  return true;
 }
 private safetyReturn(i:PlayerIntent,view:BotView,shuttle:ShuttleState,confirmed:boolean):PlayerIntent {
  const self=view.self,tune=config.bot.rallyAssist,m=courtSign(self.side);
  if(confirmed){const smash=this.smashReturn(i,view,shuttle);if(smash)return smash;}
  if(!this.rallyAim){
   const clamp=(n:number,max:number)=>Math.max(-max,Math.min(max,n));
   this.rallyAim=new Vector3(clamp(view.opponentPos.x*Math.min(tune.targetLateralTrack,normalReturn.targetLateralTrack),tune.targetLateralMax),0,
    m*(normalReturn.targetZ+clamp((view.opponentPos.z*m-normalReturn.targetZ)*tune.targetDepthTrack,tune.targetDepthWindow)));
  }
  i.aim.copy(this.rallyAim);
  i.facingYaw=aimYaw(self.pos,i.aim);
  let hit=this.assistIntercept(shuttle,self,i.facingYaw);
  // Aim and stance are locked together once an early reachable plan is available.
  if(this.difficulty==='hard'&&hit&&this.planned===null&&hit.reachable){
   const pick=mirroredReturn(hit.pos,view.opponentPos,m);
   if(hit.t>.21){
    this.rallyAim=pick.target;
    i.aim.copy(this.rallyAim);i.facingYaw=aimYaw(self.pos,i.aim);
    hit=this.assistIntercept(shuttle,self,i.facingYaw)??hit;
    this.planned={shot:pick.shot,power:true,jump:false,back:false};
   }
  }
  if(this.difficulty==='normal'&&hit?.reachable&&!this.pressureDecided&&this.builtUp(tune.pressure.afterStrokes)&&hit.t>tune.pressure.minLeadSeconds){
   this.pressureDecided=true;
   const pick=this.planPressure(hit.pos,view.opponentPos,m);
   if(pick){
    const yaw=aimYaw(self.pos,pick.target),attack=this.assistIntercept(shuttle,self,yaw);
    // Keep the safe return whenever the attacking stance cannot be reached.
    if(attack?.reachable){this.pressure=pick.shot;this.rallyAim=pick.target;i.aim.copy(pick.target);i.facingYaw=yaw;hit=attack;}
   }
  }
  if(confirmed&&!hit?.reachable&&this.rescue(i,view,shuttle))return i;
  if(!hit){this.debug={};this.move(i,self,view.home??new Vector3(0,0,-m*config.bot.baseZ));return i;}
  if(this.rallyTiming===null){
   const own=typeof this.strength==='string'?null:this.strength.rallySigmaMs;
   const sigma=this.difficulty==='easy'?own??30:this.difficulty==='hard'?(own??12)*(this.hardRead?.fast?.5:1):own??tune.settledTimingSigmaMs;
   this.rallyTiming=this.sampleTiming()*sigma/Math.max(1,this.params.timingSigmaMs);
  }
  const distance=this.move(i,self,hit.stand);
  i.sprint=distance>config.movement.walkSpeed*hit.t&&self.stamina.value>config.stamina.lunge;
  i.backHeld=true; // Legacy bot selector: clear from high, lift from mid/low.
  let shot:ShotType=hit.pos.y>=config.swing.zoneHigh?'clear':'lift';
  // Normal keeps the exchange moving with a flatter clear, then plays its chosen attack.
  if(this.pressure)shot=this.pressure;
  else if(this.difficulty==='normal'&&shot==='clear')shot='attackClear';
  if(this.difficulty==='hard'){
   const pick=mirroredReturn(hit.pos,view.opponentPos,m);
   // Reconfirm the stroke family against the current contact window.
   // Keep the movement target stable; only adjust depth to match the stroke.
   shot=pick.shot;
   i.aim.z=pick.target.z;
   // Keep the swing compact when the cork is already dropping into a low window.
   if(this.hardRead?.fast&&hit.t<.19&&hit.pos.y<1.26&&shuttle.vel.y<-.5){
    shot=Math.abs(hit.pos.z)<2.75?'block':'lift';
    i.aim.z=m*(shot==='block'?1.65:4.65);
   }
  }
  const soft=shot==='block'||shot==='netShot'||shot==='drop'||this.hardRead?.fast===true&&shot==='lift'&&hit.pos.y<1.12;
  const duration=soft?config.swing.softDuration:config.swing.powerDuration;
  // A steep lob closes the racket's vertical window quickly. Wait for the
  // cork to drop into the authored stroke rather than reaching over it.
  const steepLob=this.hardRead?.fast===false&&shuttle.vel.y<-5.6&&Math.abs(shuttle.vel.z)<2;
  const time=duration*config.swing.idealPhase+this.rallyTiming-(steepLob ? .035 : 0);
  if(confirmed&&hit.reachable&&view.racketReady!==false&&self.lungeDive.state==='none'&&this.cool===0&&hit.t<=time){
   if((this.difficulty==='hard'||this.pressure)&&(shot==='halfSmash'||shot==='drive')){
    const dx=hit.pos.x-self.pos.x,dz=hit.pos.z-self.pos.z;
    const backhand=self.motion.hand*(dx*Math.cos(i.facingYaw)-dz*Math.sin(i.facingYaw))<-.12;
    if(!attackClearsTape(shot,hit.pos,i.aim,0,backhand,self.side)){
     shot=hit.pos.y>=config.swing.zoneHigh?'clear':'lift';
     i.aim.z=m*4.65;
    }
   }
   i.preferredShot=shot;
   if(soft)i.softPressed=true;else{i.powerPressed=true;i.powerReleased=true;}
   this.cool=duration;this.strokes++;
  }
  this.debug={intercept:hit.pos,plannedShot:shot,target:i.aim.clone()};
  return i;
 }
 /** Drop every decision tied to the previous incoming shuttle. */
 private resetReturn():void{this.rallyTiming=null;this.rallyAim=null;this.hardRead=null;this.pressure=null;this.pressureDecided=false;this.attack=null;this.attackDecided=false;this.diveDecided=false;}
 /** Produce one frame of the same input type as a local player. */
 think(dt:number,view:BotView,perception:BotPerception):PlayerIntent {
  const i=emptyIntent(), self=view.self, enemy=other(self.side);
  const rallyAssist=this.difficulty!=='normal'||this.options.rallyAssist,m=courtSign(self.side);
  if(rallyAssist&&!view.serving)i.aim.copy(this.rallyAim??i.aim.set(0,0,m*normalReturn.targetZ));
  else i.aim.copy(this.resultTarget??this.targetFor(enemy,view.opponentPos));
  i.facingYaw=aimYaw(self.pos,i.aim);
  if(view.serving){
   this.resetReturn();this.strokes=0;this.extraBuildUp=null;
   if(!this.serve){
    const short=view.serveKind?view.serveKind==='short':this.rng()<(this.difficulty==='hard'?.8:this.difficulty==='easy'?.2:.5);
    const {tossHandY,tossApexY,idealContactY}=config.serve;
    const g=config.shuttle.gravity,k=g/config.shuttle.terminalVelocity**2,step=config.physics.fixedDt;
    const toss={pos:new Vector3(0,tossHandY,0),vel:new Vector3(0,Math.sqrt(g*Math.expm1(2*k*(tossApexY-tossHandY))/k),0)};
    let flight=0;
    while(flight<2){integrateShuttle(toss,config.shuttle,step);flight+=step;if(toss.vel.y<0&&toss.pos.y<=idealContactY)break;}
    const lead=(short?config.swing.softDuration:config.swing.powerDuration)*config.swing.idealPhase;
    this.serve={short,wait:config.serve.botDelayMin+this.rng()*(config.serve.botDelayMax-config.serve.botDelayMin),
     toss:0,release:Math.max(0,flight-lead)+this.sampleTiming()*0.45,done:false};
   }
   const s=this.serve;
   if(s.done)return i;
   const before=s.wait;s.wait-=dt;
   if(before>0&&s.wait<=0){if(s.short)i.softPressed=true;else i.powerPressed=true;return i;}
   if(s.wait<=0){s.toss+=dt;if(s.toss>=s.release){s.done=true;if(s.short)i.softReleased=true;else i.powerReleased=true;}
    else if(s.short)i.softHeld=true;else i.powerHeld=true;}
   return i;
  }
  this.serve=null;this.cool=Math.max(0,this.cool-dt);
  const confirmed=perception.known();
  const shuttle=confirmed??(rallyAssist?perception.knownForMovement():null);
  if(!view.shuttleInPlay || view.yields || view.lastHitter===self.side || !shuttle){
   if(this.charging)i.cancel=true;this.charging=false;this.planned=null;this.resultTarget=null;this.resetReturn();this.debug={};
   const recoveryX=this.difficulty==='hard'&&view.lastHitter===self.side?
    Math.max(-.5,Math.min(.5,view.opponentPos.x*.22)):0;
   this.move(i,self,view.home??new Vector3(recoveryX,0,(self.side==='near'?1:-1)*config.bot.baseZ));return i;
  }
  if(rallyAssist){
   if(this.difficulty==='hard'){
    const read=this.hardRead??={fast:shuttle.vel.y<3&&shuttle.pos.y<3.1,smashPace:shuttle.vel.lengthSq()>26**2,age:0};
    // Do not repeatedly commit to a steep-lob stance from its earliest noisy reading.
    if(!read.fast&&read.age<.039){read.age+=dt;this.move(i,self,view.home??new Vector3(0,0,-m*config.bot.baseZ));return i;}
   }
   return this.safetyReturn(i,view,shuttle,confirmed!==null);
  }
  const hit=this.intercept(shuttle,self);
  if(!hit){if(this.charging)i.cancel=true;this.charging=false;this.planned=null;this.resultTarget=null;return i;}
  if(!this.planned){this.planned=this.choose(hit.pos.y,hit.pos.z);this.error=this.sampleTiming();this.resultTarget=this.targetFor(enemy,view.opponentPos);}
  const p=this.planned;
  i.aim.copy(this.resultTarget!);i.facingYaw=aimYaw(self.pos,i.aim);
  const d=this.move(i,self,hit.stand);
  i.sprint=d>config.movement.walkSpeed*hit.t && self.stamina.value>config.stamina.lunge;
  i.lungePressed=d>0.7 && d<config.lunge.distance && hit.t<0.25 && self.stamina.value>=config.stamina.lunge && self.lungeDive.state==='none';
  i.backHeld=p.back;
  const jumpLead=Math.sqrt(2*config.jump.height/config.jump.gravity)+config.jump.startup;
  i.jumpPressed=p.jump && hit.pos.y>2 && hit.t<=jumpLead && self.grounded && d<1;
  const time=(p.power?config.swing.powerDuration:config.swing.softDuration)*config.swing.idealPhase+this.error;
  if(this.cool===0){
   if(p.power){
    if(!this.charging && hit.t<=time+config.swing.chargeTime){this.charging=true;i.powerPressed=true;i.powerHeld=true;}
    else if(this.charging && hit.t<=time){this.charging=false;i.powerReleased=true;this.cool=config.swing.powerDuration;}
    else if(this.charging)i.powerHeld=true;
   } else if(hit.t<=time){i.softPressed=true;this.cool=config.swing.softDuration;}
  }
  this.debug={intercept:hit.pos,plannedShot:p.shot,target:i.aim.clone()};return i;
 }
}

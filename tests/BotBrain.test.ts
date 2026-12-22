import { computeOutcome } from '../src/shots/ShotOutcome';
import { simulateUntil } from '../src/shuttle/ShuttlePhysics';
import { mulberry32 } from '../src/core/rng';
import modelUrl from '../public/models/athlete.glb?url&inline';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SwingSystem } from '../src/shots/SwingSystem';
import { ShuttleController } from '../src/shuttle/ShuttleController';
import { BodyHitbox } from '../src/player/BodyHitbox';
import { GameEvents } from '../src/game/GameEvents';
import { config } from '../src/game/GameConfig';
import { AnimationController } from '../src/player/AnimationController';
import { loadCharacter } from '../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF } from '../src/player/ChibiRig';
import { expect,it } from 'vitest';
import { Vector3 } from 'three';
import { BotBrain, competitiveReturn } from '../src/ai/BotBrain';
import { BotPerception } from '../src/ai/BotPerception';
import { difficultyParams } from '../src/ai/Difficulty';
import { PlayerController } from '../src/player/PlayerController';
it('hard bot chooses a short serve with a low RNG draw',()=>{
 const rng=()=>0.1, b=new BotBrain('hard',rng), p=new BotPerception(difficultyParams('hard'),rng);
 const v={self:new PlayerController('mai','far'),opponentPos:new Vector3(),shuttle:null,shuttleInPlay:false,lastHitter:null,serving:true};
 expect(b.think(2,v,p).softPressed).toBe(true);
 expect(b.think(0.6,v,p).softReleased).toBe(true);
});

it('targets within the opposing half and plans an actual reachable trajectory',()=>{
 const rng=()=>.2,b=new BotBrain('normal',rng),p=new BotPerception(difficultyParams('normal'),rng);
 const self=new PlayerController('mai','far');self.pos.set(0,0,-3);
 const shuttle={pos:new Vector3(0,2,0.8),vel:new Vector3(0,5,-6)};
 p.update(.21,shuttle,self.pos);
 const i=b.think(1/120,{self,opponentPos:new Vector3(2,0,2),shuttle,shuttleInPlay:true,lastHitter:'near',serving:false},p);
 expect(b.debug.intercept!.z).toBeLessThan(0);
 expect(i.aim.z).toBeGreaterThan(0);expect(i.aim.z).toBeLessThanOrEqual(6.7);
 expect(Math.abs(i.aim.x)).toBeLessThanOrEqual(2.59);
 expect(Math.hypot(i.moveX,i.moveY)).toBeGreaterThan(0);
});
it('has approximately the configured hard timing deviation',()=>{
 let a=3124;
 const rng=()=>((a=(Math.imul(a,1664525)+1013904223)>>>0)/4294967296);
 const b=new BotBrain('hard',rng), values=Array.from({length:200},()=>1000*b.sampleTiming());
 const mean=values.reduce((sum,x)=>sum+x,0)/values.length;
 const sd=Math.sqrt(values.reduce((sum,x)=>sum+(x-mean)**2,0)/values.length);
 expect(sd).toBeGreaterThan(18);expect(sd).toBeLessThan(26);
});

function assistedRally(){
 const rng=()=>.25;
 const brain=new BotBrain('normal',rng,{rallyAssist:true}),p=new BotPerception(difficultyParams('normal'),rng);
 const self=new PlayerController('mai','far');self.pos.set(0,0,-3);self.facingYaw=Math.PI;
 const shuttle={pos:new Vector3(-.38,1.5,-2.54),vel:new Vector3(0,-.7,0)};
 const view={self,opponentPos:new Vector3(0,0,3),shuttle,shuttleInPlay:true,lastHitter:'near' as 'near'|'far',serving:false,racketReady:true};
 p.update(.21,shuttle,self.pos);
 return {brain,p,self,view,shuttle};
}
it('settled Normal assist selects an uncharged high return on the same frame',()=>{
 const {brain,p,view}=assistedRally();
 const intent=brain.think(1/120,view,p);
 expect(intent.powerPressed).toBe(true);
 expect(intent.powerReleased).toBe(true);
 expect(intent.powerHeld).toBe(false);
 expect(intent.backHeld).toBe(true);
 expect(intent.jumpPressed).toBe(false);
 expect(intent.aim.x).toBeCloseTo(0);
 expect(intent.aim.z).toBeGreaterThan(2);
});
it('keeps moving without precharging, then retries only with the real racket ready',()=>{
 const {brain,p,self,view}=assistedRally();
 self.pos.x=1.8;view.racketReady=false;
 const moving=brain.think(1/120,view,p);
 expect(Math.hypot(moving.moveX,moving.moveY)).toBeGreaterThan(0);
 expect(moving.powerHeld||moving.powerPressed||moving.softPressed).toBe(false);
 self.pos.x=0;
 const blocked=brain.think(1/120,view,p);
 expect(blocked.powerPressed||blocked.softPressed).toBe(false);
 view.racketReady=true;
 const retry=brain.think(1/120,view,p);
 expect(retry.powerPressed&&retry.powerReleased).toBe(true);
 const repeated=brain.think(1/120,view,p);
 expect(repeated.powerPressed).toBe(false);
});
it('does not schedule a safety swing on an ascending sample or after its own return',()=>{
 const {brain,p,view,shuttle}=assistedRally();
 shuttle.vel.y=3;p.update(1/120,shuttle,view.self.pos);
 let intent=brain.think(1/120,view,p);
 expect(intent.powerReleased||intent.softPressed).toBe(false);
 expect(brain.debug.intercept?.y).toBeGreaterThan(.3);
 shuttle.vel.y=-1;view.lastHitter='far';p.update(1/120,shuttle,view.self.pos);
 intent=brain.think(1/120,view,p);
 expect(intent.powerPressed||intent.softPressed).toBe(false);
 expect(brain.debug.intercept).toBeUndefined();
});

it('returns a steep descending serve with the real Mai racket',async()=>{
 const data=await (await fetch(modelUrl)).arrayBuffer();
 const {scene}=await new GLTFLoader().parseAsync(data,'');
 const {root,rig}=await loadCharacter(scene,ATHLETE_RIG_DEF);
 const rng=()=>.25, brain=new BotBrain('normal',rng,{rallyAssist:true});
 const perception=new BotPerception(difficultyParams('normal'),rng);
 const self=new PlayerController('mai','far');
 const events=new GameEvents(),shuttle=new ShuttleController(events),swing=new SwingSystem(self,rig,events,rng);
 const animation=new AnimationController(rig),body=new BodyHitbox('far'),localVel=new Vector3();
 const dt=config.physics.fixedDt,opponentPos=new Vector3(-1.4,0,3.6);
 self.pos.set(-.778,0,-3.383);self.vel.set(-.195,0,.157);
 shuttle.launch(new Vector3(-1.099,2.493,-2.647),new Vector3(-.413,-5.901,-1.231),'near');
 let contacted=false, firstPlannedHeight:number|undefined;
 for(let n=0;n<100&&shuttle.inPlay;n++){
  perception.update(dt,shuttle.state,self.pos);
  const intent=brain.think(dt,{self,opponentPos,shuttle:shuttle.state,shuttleInPlay:shuttle.inPlay,
   lastHitter:shuttle.lastHitter,serving:false,racketReady:swing.state==='ready'},perception);
  if(intent.powerPressed)firstPlannedHeight??=brain.debug.intercept?.y;
  swing.update(dt,intent,shuttle,{bot:true,assist:Boolean(intent.preferredShot)});
  self.step(dt,intent,null,true);root.position.copy(self.pos);root.rotation.y=self.facingYaw;
  self.localVelocity(localVel);swing.guide(shuttle);
  animation.update(dt,{localVel,speed:Math.hypot(localVel.x,localVel.z),grounded:true,vy:0,landingT:1,
   time:n*dt,lunge:'none'},swing.state==='ready'?null:out=>swing.upperPose(out)??out);
  const bodies:Parameters<BodyHitbox['capsules']>[1]=[];body.capsules(self,bodies);
  swing.resolveContact(shuttle);
  if(shuttle.lastHitter==='far'){contacted=true;break;}
  shuttle.step(dt,bodies);events.flush();
 }
 expect(firstPlannedHeight).toBeLessThanOrEqual(1.5);
 expect(contacted).toBe(true);
});



it('varies hard shot families with contact height, court depth, and opponent coverage',()=>{
 const opponent=new Vector3(1,0,5.4);
 expect(competitiveReturn(new Vector3(0,.45,-1),opponent).shot).toBe('netShot');
 expect(competitiveReturn(new Vector3(0,.45,-5),opponent).shot).toBe('lift');
 expect(competitiveReturn(new Vector3(0,.87,-2),opponent).shot).toBe('block');
 expect(competitiveReturn(new Vector3(0,1.18,-2),new Vector3(0,0,3)).shot).toBe('drive');
 expect(competitiveReturn(new Vector3(0,1.4,-3),opponent).shot).toBe('drop');
 expect(competitiveReturn(new Vector3(0,1.48,-4.6),new Vector3(1,0,1.5)).shot).toBe('clear');
 const attack=competitiveReturn(new Vector3(0,1.48,-2),new Vector3(1,0,3));
 expect(attack.shot).toBe('halfSmash');
 expect(attack.target.x).toBeLessThan(0);
 expect(attack.target.z).toBeGreaterThan(0);
});
it('gives stronger opponents progressively faster movement and earlier reactions',()=>{
 const levels=['easy','normal','hard'] as const;
 const brains=levels.map(d=>new BotBrain(d,()=>.5));
 expect(levels.map(d=>difficultyParams(d).reaction)).toEqual([.235,.20,.065]);
 for(let n=0;n<levels.length;n++){
  const self=new PlayerController('mai','far');self.pos.set(1,0,-3);
  const i=brains[n].think(config.physics.fixedDt,{self,opponentPos:new Vector3(),shuttle:null,shuttleInPlay:false,lastHitter:null,serving:false},
   new BotPerception(difficultyParams(levels[n]),()=>.5));
  expect(Math.hypot(i.moveX,i.moveY)).toBeCloseTo([.9,.96,1][n]);
 }
});

it('hard Mai can block an in-reach smash but cannot return it from out of position',async()=>{
 const data=await (await fetch(modelUrl)).arrayBuffer();
 const dt=config.physics.fixedDt,from=new Vector3(0,2.75,2.9),aim=new Vector3(0,0,-3.5);
 const {vel}=computeOutcome({shot:'jumpSmash',from,aim,errorS:0,centering:1,charge:1,backhand:false,
  side:'near',rng:()=>0,upstroke:false,assist:true});
 const meet=simulateUntil({pos:from,vel},config.shuttle,p=>p.z<-.45&&p.y<=1.48)!;
 const returns:boolean[]=[];
 for(const covered of [true,false]){
  const {scene}=await new GLTFLoader().parseAsync(data,'');
  const {root,rig}=await loadCharacter(scene,ATHLETE_RIG_DEF);
  const rng=mulberry32(40971),self=new PlayerController('mai','far');
  const brain=new BotBrain('hard',rng),perception=new BotPerception(difficultyParams('hard'),rng);
  const events=new GameEvents(),shuttle=new ShuttleController(events),swing=new SwingSystem(self,rig,events,rng);
  const animation=new AnimationController(rig),body=new BodyHitbox('far'),localVel=new Vector3();
  self.pos.set(covered?meet.pos.x+.43:0,0,covered?meet.pos.z-.4:-3);self.facingYaw=Math.PI;
  shuttle.launch(from,vel,'near');perception.onShuttleHit(shuttle.state,0);
  for(let n=0;n<100&&shuttle.inPlay;n++){
   perception.update(dt,shuttle.state,self.pos);
   const intent=brain.think(dt,{self,opponentPos:new Vector3(0,0,3),shuttle:shuttle.state,shuttleInPlay:shuttle.inPlay,
    lastHitter:shuttle.lastHitter,serving:false,racketReady:swing.state==='ready'},perception);
   swing.update(dt,intent,shuttle,{bot:true,assist:Boolean(intent.preferredShot)});
   self.step(dt,intent,null,true);root.position.copy(self.pos);root.rotation.y=self.facingYaw;self.localVelocity(localVel);
   swing.guide(shuttle);animation.update(dt,{localVel,speed:Math.hypot(localVel.x,localVel.z),grounded:true,vy:0,landingT:1,
    time:n*dt,lunge:'none'},swing.state==='ready'?null:out=>swing.upperPose(out)??out);
   const bodies:Parameters<BodyHitbox['capsules']>[1]=[];body.capsules(self,bodies);
   swing.resolveContact(shuttle);if(shuttle.lastHitter==='far')break;
   shuttle.step(dt,bodies);events.flush();
  }
  returns.push(shuttle.lastHitter==='far');
 }
 expect(returns).toEqual([true,false]);
});

it('hard Mai reaches a wide drive using the real racket without widening contact',async()=>{
 const data=await (await fetch(modelUrl)).arrayBuffer();
 const {scene}=await new GLTFLoader().parseAsync(data,'');
 const {root,rig}=await loadCharacter(scene,ATHLETE_RIG_DEF);
 const rng=mulberry32(40971),self=new PlayerController('mai','far');
 const brain=new BotBrain('hard',rng),perception=new BotPerception(difficultyParams('hard'),rng);
 const events=new GameEvents(),shuttle=new ShuttleController(events),swing=new SwingSystem(self,rig,events,rng);
 const animation=new AnimationController(rig),body=new BodyHitbox('far'),localVel=new Vector3();
 const dt=config.physics.fixedDt,from=new Vector3(0,1.9,2.9),aim=new Vector3(1.55,0,-3.7);
 const {vel}=computeOutcome({shot:'drive',from,aim,errorS:0,centering:1,charge:1,backhand:false,
  side:'near',rng:()=>0,assist:true});
 self.pos.set(-1.295,0,-4.34);
 shuttle.launch(from,vel,'near');perception.onShuttleHit(shuttle.state,0);
 for(let n=0;n<150&&shuttle.inPlay;n++){
  perception.update(dt,shuttle.state,self.pos);
  const intent=brain.think(dt,{self,opponentPos:new Vector3(1.295,0,4.34),shuttle:shuttle.state,shuttleInPlay:shuttle.inPlay,
   lastHitter:shuttle.lastHitter,serving:false,racketReady:swing.state==='ready'},perception);
  swing.update(dt,intent,shuttle,{bot:true,assist:Boolean(intent.preferredShot)});
  self.step(dt,intent,null,true);root.position.copy(self.pos);root.rotation.y=self.facingYaw;self.localVelocity(localVel);
  swing.guide(shuttle);animation.update(dt,{localVel,speed:Math.hypot(localVel.x,localVel.z),grounded:true,vy:0,landingT:1,
   time:n*dt,lunge:'none'},swing.state==='ready'?null:out=>swing.upperPose(out)??out);
  const bodies:Parameters<BodyHitbox['capsules']>[1]=[];body.capsules(self,bodies);
  swing.resolveContact(shuttle);if(shuttle.lastHitter==='far')break;
  shuttle.step(dt,bodies);events.flush();
 }
 expect(shuttle.lastHitter).toBe('far');
});

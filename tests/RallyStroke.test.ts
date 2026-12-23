import { expect,it } from 'vitest';
import { Vector3 } from 'three';
import modelUrl from '../public/models/athlete.glb?url&inline';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SwingSystem } from '../src/shots/SwingSystem';
import { ShuttleController } from '../src/shuttle/ShuttleController';
import { PlayerController } from '../src/player/PlayerController';
import { BodyHitbox } from '../src/player/BodyHitbox';
import { GameEvents } from '../src/game/GameEvents';
import { emptyIntent,other } from '../src/game/types';
import { config } from '../src/game/GameConfig';
import { AnimationController } from '../src/player/AnimationController';
import { loadCharacter } from '../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF } from '../src/player/ChibiRig';

const data=await (await fetch(modelUrl)).arrayBuffer();
const {scene}=await new GLTFLoader().parseAsync(data,'');
const dt=config.physics.fixedDt;
// Exercise the actual wrist, racket and cross-fade. A shot label alone cannot
// tell whether the strings are travelling up or down when the shuttle is hit.
it.each([
 {left:true,height:1.48,x:.42,shot:'halfSmash',hand:'fore'},
 {left:true,height:1.48,x:.42,shot:'clear',hand:'fore',aimHeight:1 as const},
 {left:true,height:1.48,x:.42,shot:'drop',hand:'fore',short:true},
 {left:true,height:.83,x:.42,shot:'netShot',hand:'fore',short:true},
 {left:true,height:1.02,x:.42,shot:'drive',hand:'fore'},
 {left:true,height:1.02,x:-.4,shot:'drive',hand:'fore'},
 {left:false,height:1.48,x:.42,shot:'block',hand:'fore'},
 {left:false,height:1.02,x:0,shot:'block',hand:'fore'},
 {left:false,height:1.02,x:-.4,shot:'drive',hand:'back'},
 {left:false,height:.42,x:.42,shot:'lift',hand:'fore'},
 {left:false,height:.42,x:-.4,shot:'lift',hand:'back'},
])('sweeps through $shot using $hand (left click = $left)',async({left,height,x,shot,hand,aimHeight,short})=>{
 const {root,rig}=await loadCharacter(scene,ATHLETE_RIG_DEF);
 const events=new GameEvents(), owner=new PlayerController('kai','near'), shuttle=new ShuttleController(events);
 const swing=new SwingSystem(owner,rig,events,()=>.5), anim=new AnimationController(rig);
 const intent=emptyIntent(); intent.aim.set(0,0,short?-1.2:-3);
 owner.pos.set(0,0,shot==='netShot'?1.45:3);root.position.copy(owner.pos);
 const lead=(left?config.swing.powerDuration:config.swing.softDuration)*config.swing.idealPhase;
 shuttle.launch(new Vector3(x,height+.5*9.81*lead**2,owner.pos.z-.5),new Vector3(),'far');
 let vertical=0,launchY=0;
 for(let k=0;k<35;k++){
  intent.powerPressed=intent.powerReleased=left&&k===1;
  intent.softPressed=intent.softReleased=!left&&k===1;
  swing.update(dt,intent,shuttle,{aimHeight});
  swing.guide(shuttle);
  anim.update(dt,{localVel:new Vector3(),speed:0,grounded:true,vy:0,landingT:1,time:0,lunge:'none'},
   swing.state==='ready'?null:out=>swing.upperPose(out)??out);
  swing.resolveContact(shuttle);
  if(!vertical && shuttle.lastHitter==='near'){
   vertical=swing.hitbox.curr.y-swing.hitbox.prev.y;
   launchY=shuttle.state.vel.y;
   expect(swing.hand).toBe(hand);
   expect(swing.family).toBe(left?'overhead':'under');
  }
  shuttle.step(dt,[]);events.flush();
 }
 const hits=events.recent.filter(e=>e.type==='shuttleHit');
 expect(hits).toHaveLength(1);
 expect(hits[0].data).toMatchObject({shot});
 if(left){expect(vertical).toBeLessThan(0);if(aimHeight===1)expect(launchY).toBeGreaterThan(0);}
 else{
  expect(vertical).toBeGreaterThan(0);
  expect(launchY).toBeGreaterThan(0);
 }
});

for(const c of [
 {label:'left tap inside the inner ring',z:3.25,y:2,tapTick:25,event:'shuttleHit'},
 {label:'early left tap inside the outer ring behind Kai',z:3.60,y:2,tapTick:0,event:'shuttleHit'},
 {label:'unreachable cork beyond the outer ring',z:3.97,y:2,tapTick:0,event:'shuttleLanded'},
 {label:'cork already inside the torso before the windup',z:3,y:.65,tapTick:0,event:'shuttleBody'},
 {label:'tap after the cork has already landed',z:3.25,y:.20,tapTick:30,event:'shuttleLanded'},
] as const)for(const side of ['near','far'] as const){
 it(`handles a real descending cork on the ${side} side: `+c.label,async()=>{
  const sign=side==='near'?1:-1;
  const {root,rig}=await loadCharacter(scene,ATHLETE_RIG_DEF);
  const events=new GameEvents(), owner=new PlayerController('kai',side), shuttle=new ShuttleController(events);
  const swing=new SwingSystem(owner,rig,events,()=>.5), anim=new AnimationController(rig), body=new BodyHitbox(side);
  const intent=emptyIntent(); intent.aim.set(0,0,-3*sign);intent.facingYaw=owner.facingYaw;
  owner.pos.set(0,0,3*sign); root.position.copy(owner.pos);root.rotation.y=owner.facingYaw;
  shuttle.launch(new Vector3(0,c.y,c.z*sign),new Vector3(0,-1,0),other(side));
  const witnessed:(typeof events.recent)[number][]=[];
  for(let k=0;k<100;k++){
   intent.powerPressed=intent.powerReleased=k===c.tapTick;
   swing.update(dt,intent,shuttle,{assist:true,inputBuffer:true,receiveAssist:true});
   swing.guide(shuttle);
   anim.update(dt,{localVel:new Vector3(),speed:0,grounded:true,vy:0,landingT:1,time:k*dt,lunge:'none'},
    swing.state==='ready'?null:out=>swing.upperPose(out)??out);
   const bodies:Parameters<BodyHitbox['capsules']>[1]=[];
   body.capsules(owner,bodies);
   const before=shuttle.state.pos.clone(), lastHitter=shuttle.lastHitter;
   swing.resolveContact(shuttle);
   if(lastHitter!==side&&shuttle.lastHitter===side){
    expect(swing.hitbox.curr.y-swing.hitbox.prev.y).toBeLessThanOrEqual(0);
    expect(shuttle.state.pos.x).toBeCloseTo(before.x,8);
    expect(shuttle.state.pos.z).toBeCloseTo(before.z,8);
    expect(shuttle.state.pos.y).toBeGreaterThan(config.shuttle.corkRadius);
   }
   shuttle.step(dt,bodies);events.flush();
   for(const e of events.recent) if(!witnessed.includes(e)) witnessed.push(e);
   if(k>=c.tapTick&&witnessed.some(e=>e.type==='shuttleHit'||e.type==='shuttleLanded'||e.type==='shuttleBody'))break;
  }
  const decisive=witnessed.filter(e=>e.type==='shuttleHit'||e.type==='shuttleLanded'||e.type==='shuttleBody');
  expect(decisive.map(e=>e.type)).toEqual([c.event]);
 });
}

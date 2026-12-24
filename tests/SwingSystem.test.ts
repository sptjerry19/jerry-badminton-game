import { describe,expect,it } from 'vitest';
import { Vector3 } from 'three';
import { SwingSystem } from '../src/shots/SwingSystem';
import { ShuttleController } from '../src/shuttle/ShuttleController';
import { PlayerController } from '../src/player/PlayerController';
import { GameEvents } from '../src/game/GameEvents';
import { emptyIntent,other,type Side } from '../src/game/types';
import { config } from '../src/game/GameConfig';

/** The far side is the near side turned half a circle around the net. */
function fixture(side:Side='near') {
 const events=new GameEvents(), owner=new PlayerController('kai',side), shuttle=new ShuttleController(events);
 const sign=side==='near'?1:-1, at=(x:number,y:number,z:number)=>new Vector3(x*sign,y,z*sign);
 owner.pos.set(0,0,3*sign);
 const face=at(0,1.8,2.25), swing=new SwingSystem(owner,{racketFaceWorld:(out)=>out.copy(face)},events,()=>0.5);
 const intent=emptyIntent(); intent.aim.set(0,0,-3*sign);intent.facingYaw=owner.facingYaw;
 return {events,owner,shuttle,swing,intent,at,rival:other(side)};
}
it('keeps a charged airborne left release a smash despite shallow aim or Bổng',()=>{
 const {owner,shuttle,swing,intent}=fixture();
 owner.pos.y=.9;owner.grounded=false;owner.jump.jumped=true;owner.vel.y=1;
 intent.aim.set(0,0,-1.5);
 shuttle.launch(new Vector3(.32,2.7,2.5),new Vector3(0,-.8,0),'far');
 intent.powerPressed=true;intent.powerHeld=true;
 swing.update(.30,intent,shuttle,{aimHeight:1});
 intent.powerPressed=false;intent.powerHeld=false;intent.powerReleased=true;
 swing.update(config.physics.fixedDt,intent,shuttle,{aimHeight:1});
 expect(swing.shot).toBe('jumpSmash');
 expect(swing.family).toBe('overhead');
});
it('charges, cancels on focus loss, and refuses an unaffordable jump smash',()=>{
 const {events,owner,shuttle,swing,intent}=fixture();
 intent.powerPressed=true; intent.powerHeld=true; swing.update(0.35,intent,shuttle,{});
 expect(swing.charge).toBe(1);
 intent.powerPressed=false;intent.cancel=true;swing.update(0.01,intent,shuttle,{});
 expect(swing.state).toBe('ready'); events.flush(); expect(events.recent).toHaveLength(0);
 owner.grounded=false;owner.stamina.value=10;
 shuttle.launch(new Vector3(0,2,2.3),new Vector3(),'far');
 intent.cancel=false;intent.powerPressed=true;swing.update(0.01,intent,shuttle,{});
 intent.powerPressed=false;intent.powerHeld=false;intent.powerReleased=true;
 swing.update(0.01,intent,shuttle,{});
 expect(swing.shot).toBe('halfSmash');
});
for(const [ms,grade] of [[0,'perfect'],[-40,'good'],[-60,'poor']] as const){
 it('grades a swept contact at '+ms+'ms and emits at most once',()=>{
  const {events,shuttle,swing,intent}=fixture(),dt=config.physics.fixedDt;
  shuttle.launch(new Vector3(0,1.8,2.25),new Vector3(),'far');
  intent.powerPressed=true;swing.update(0,intent,shuttle,{});
  intent.powerPressed=false;intent.powerReleased=true;
  const crossing=.12+ms/1000;
  for(let k=0;k<35;k++){
   swing.update(dt,intent,shuttle,{});intent.powerReleased=false;
   const contact=k*dt<=crossing && (k+1)*dt>crossing;
   shuttle.state.pos.set(contact?0:0.8,1.8,contact?2.52:2.25);
   shuttle.state.vel.set(0,0,contact?-52:0);
   swing.resolveContact(shuttle);
  }
  events.flush(); const hits=events.recent.filter(e=>e.type==='shuttleHit');
  expect(hits).toHaveLength(1); expect(hits[0]?.data).toMatchObject({grade});
 });
}
it('reports one miss for a shuttle outside reach',()=>{
 const {events,shuttle,swing,intent}=fixture();
 shuttle.launch(new Vector3(0.8,1.8,2.25),new Vector3(),'far');
 intent.softPressed=true;intent.softHeld=true;swing.update(1/120,intent,shuttle,{});
 intent.softPressed=false;intent.softHeld=false;intent.softReleased=true;swing.update(1/120,intent,shuttle,{});intent.softReleased=false;
 for(let k=0;k<40;k++){swing.update(1/120,intent,shuttle,{});swing.resolveContact(shuttle);}
 events.flush();expect(events.recent.filter(e=>e.type==='swingMissed')).toHaveLength(1);
 expect(events.recent.filter(e=>e.type==='shuttleHit')).toHaveLength(0);
});

it.each([true,false])('only scoops a dive return if the racket reaches it (in reach = %s)',inReach=>{
 const {events,owner,shuttle,swing,intent}=fixture(),dt=config.physics.fixedDt;
 owner.lungeDive.start('dive',new Vector3(0,0,-2),.28);
 const landing=owner.lungeDive.duration;
 swing.startDive(intent);
 // The racket double remains centred at (0,1.8,2.25). Move the cork into
 // range after landing and keep it there to check single-hit behaviour.
 shuttle.launch(new Vector3(.7,1.8,2.25),new Vector3(),'far');
 for(let t=0;t<landing+.25;t+=dt){
  owner.lungeDive.update(dt);
  if(inReach&&t>landing+.04)shuttle.state.pos.x=0;
  swing.update(dt,intent,shuttle);
  swing.resolveContact(shuttle);
 }
 events.flush();
 const hits=events.recent.filter(e=>e.type==='shuttleHit');
 expect(hits).toHaveLength(inReach?1:0);
 expect(events.recent.filter(e=>e.type==='swingMissed')).toHaveLength(inReach?0:1);
 if(inReach){
  expect(hits[0].data).toMatchObject({shot:'lift'});
  expect(shuttle.state.vel.y).toBeGreaterThan(0);
 }
});

it('charges the right button and releases the selected upstroke only on mouse-up',()=>{
 const {swing,intent,shuttle}=fixture(),dt=config.physics.fixedDt;
 shuttle.launch(new Vector3(0,.55,2.25),new Vector3(),'far');
 intent.softPressed=true;intent.softHeld=true;swing.update(dt,intent,shuttle);
 intent.softPressed=false;
 for(let k=0;k<24;k++) swing.update(dt,intent,shuttle);
 expect(swing.state).toBe('charging');
 expect(swing.charge).toBeGreaterThan(.45);
 expect(swing.charge).toBeLessThan(.7);
 intent.softHeld=false;intent.softReleased=true;swing.update(dt,intent,shuttle);
 expect(swing.state).toBe('swinging');
 expect(swing.family).toBe('under');
 expect(swing.shot).not.toBeNull();
});

function earlyRelease(){
 const sample=fixture(),{intent,swing,shuttle}=sample,dt=config.physics.fixedDt;
 const opts={inputBuffer:true};
 shuttle.launch(new Vector3(0,1.8,-4),new Vector3(),'far');
 intent.powerPressed=true;intent.powerHeld=true;swing.update(dt,intent,shuttle,opts);
 intent.powerPressed=false;intent.powerHeld=false;intent.powerReleased=true;
 swing.update(dt,intent,shuttle,opts);intent.powerReleased=false;
 return {...sample,dt,opts};
}

it('holds an early release for an approaching cork and returns it once when reachable',()=>{
 const {events,shuttle,swing,intent,dt,opts}=earlyRelease();
 expect(swing.state).toBe('ready');
 for(let k=0;k<168;k++){swing.update(dt,intent,shuttle,opts);swing.resolveContact(shuttle);}
 events.flush();expect(events.recent).toHaveLength(0);
 shuttle.state.pos.set(0,1.65,2.25);
 for(let k=0;k<40;k++){swing.update(dt,intent,shuttle,opts);swing.resolveContact(shuttle);}
 events.flush();
 expect(events.recent.filter(e=>e.type==='shuttleHit')).toHaveLength(1);
 expect(events.recent.filter(e=>e.type==='swingMissed')).toHaveLength(0);
});

it('expires an unreachable input once after two seconds and never swings on its stale release',()=>{
 const {events,shuttle,swing,intent,dt,opts}=earlyRelease();
 for(let k=0;k<239;k++){swing.update(dt,intent,shuttle,opts);swing.resolveContact(shuttle);}
 events.flush();expect(events.recent).toHaveLength(0);
 for(let k=0;k<3;k++){swing.update(dt,intent,shuttle,opts);swing.resolveContact(shuttle);}
 events.flush();expect(events.recent.filter(e=>e.type==='swingMissed')).toHaveLength(1);
 shuttle.state.pos.set(0,1.8,2.25);
 for(let k=0;k<40;k++){swing.update(dt,intent,shuttle,opts);swing.resolveContact(shuttle);}
 events.flush();
 expect(events.recent.filter(e=>e.type==='shuttleHit')).toHaveLength(0);
 expect(events.recent.filter(e=>e.type==='swingMissed')).toHaveLength(1);
});

it.each(['focus loss','dead flight','floor contact'] as const)('does not return a buffered stroke across %s',reason=>{
 const {events,shuttle,swing,intent,dt,opts}=earlyRelease();
 if(reason==='focus loss')intent.cancel=true;
 else if(reason==='dead flight')shuttle.hold(new Vector3(0,1,2.25));
 else {
  shuttle.state.pos.set(0,config.shuttle.corkRadius,2.25);
  shuttle.state.vel.set(0,-1,0);
 }
 swing.update(dt,intent,shuttle,opts);swing.resolveContact(shuttle);
 if(reason==='floor contact'){
  shuttle.step(dt,[]);
  expect(shuttle.inPlay).toBe(false);
  swing.update(dt,intent,shuttle,opts);
 }
 intent.cancel=false;
 if(reason!=='focus loss')shuttle.launch(new Vector3(0,1.8,2.25),new Vector3(),'far');
 else shuttle.state.pos.set(0,1.8,2.25);
 for(let k=0;k<40;k++){swing.update(dt,intent,shuttle,opts);swing.resolveContact(shuttle);}
 events.flush();
 expect(events.recent.filter(e=>e.type==='shuttleHit')).toHaveLength(0);
 expect(events.recent.filter(e=>e.type==='swingMissed')).toHaveLength(0);
});
describe.each(['near','far'] as const)('receive help on the %s side',side=>{
it.each([
 ['nearby incoming',true,3,1.8,-1,true],
 ['radius assist disabled',false,3,1.8,-1,false],
 ['outside the landing radius',true,3.25,1.8,-1,false],
 ['above the racket vertical reach',true,3,2.1,-1,false],
 ['not descending yet',true,3,1.8,1,false],
] as const)('limits receive assistance to valid physical contacts: %s',(_label,receiveAssist,ownerZ,corkY,corkVy,willHit)=>{
 const {events,owner,shuttle,swing,intent,at,rival}=fixture(side),dt=config.physics.fixedDt;
 owner.pos.copy(at(0,0,ownerZ));
 const opts={receiveAssist};
 // Horizontal separation is beyond the unaided face radius (0.20 + 0.0125 m).
 shuttle.launch(at(.24,corkY,2.25),new Vector3(0,corkVy,0),rival);
 intent.powerPressed=true;intent.powerHeld=true;swing.update(dt,intent,shuttle,opts);
 intent.powerPressed=false;intent.powerHeld=false;intent.powerReleased=true;
 for(let k=0;k<40;k++){
  swing.update(dt,intent,shuttle,opts);intent.powerReleased=false;
  swing.resolveContact(shuttle);
 }
 events.flush();
 expect(events.recent.filter(e=>e.type==='shuttleHit')).toHaveLength(willHit?1:0);
});
it('queues E inside the landing circle and returns a descending overhead cork once',()=>{
 const {shuttle,swing,intent,events,at,rival}=fixture(side),dt=config.physics.fixedDt;
 shuttle.launch(at(0,2.65,3),new Vector3(0,-1,0),rival);
 intent.smashPressed=true;
 swing.update(dt,intent,shuttle,{inputBuffer:true,receiveAssist:true});intent.smashPressed=false;
 expect(swing.bufferedKeyboardSmash).toBe('ground');
 for(let n=0;n<120;n++){
  swing.update(dt,intent,shuttle,{inputBuffer:true,receiveAssist:true});
  swing.resolveContact(shuttle);
  shuttle.step(dt,[]); events.flush();
 }
 expect(events.recent.filter(e=>e.type==='shuttleHit').map(e=>(e.data as {shot:string}).shot)).toEqual(['halfSmash']);
});
it('does not queue E below the shoulder, outside the circle or during a serve',()=>{
 for(const [x,y,active] of [[0,1.02,true],[1.3,2.5,true],[0,2.5,false]] as const){
  const {shuttle,swing,intent,at,rival}=fixture(side);
  shuttle.launch(at(x,y,3),new Vector3(0,-1,0),rival);intent.smashPressed=true;
  swing.update(config.physics.fixedDt,intent,shuttle,{inputBuffer:active,receiveAssist:active});
  expect(swing.bufferedKeyboardSmash).toBeNull();
  expect(swing.shot).toBeNull();
 }
});

it('Space + E holds the jump until a high contact is available, then hits in the air',()=>{
 const {owner,shuttle,swing,intent,events,at,rival}=fixture(side),dt=config.physics.fixedDt;
 shuttle.launch(at(0,5.3,2.7),new Vector3(0,-.25,0),rival);
 intent.smashPressed=true;intent.jumpPressed=true;
 let hitFromAir=false;
 for(let n=0;n<200&&shuttle.inPlay;n++){
  swing.update(dt,intent,shuttle,{inputBuffer:true,receiveAssist:true});
  if(n===0){expect(swing.bufferedKeyboardSmash).toBe('air');expect(intent.jumpPressed).toBe(false);}
  owner.step(dt,intent);intent.smashPressed=false;intent.jumpPressed=false;
  swing.resolveContact(shuttle);
  if(shuttle.lastHitter===side){hitFromAir=owner.airborne&&shuttle.state.vel.y<0;events.flush();break;}
  shuttle.step(dt,[]);events.flush();
 }
 expect(hitFromAir).toBe(true);
 expect(events.recent.filter(e=>e.type==='shuttleHit').map(e=>(e.data as {shot:string}).shot)).toEqual(['jumpSmash']);
});
it('clears a queued keyboard smash when Kai leaves the receive circle',()=>{
 const {owner,shuttle,swing,intent,at,rival}=fixture(side),dt=config.physics.fixedDt;
 shuttle.launch(at(0,3,3),new Vector3(0,-1,0),rival);
 intent.smashPressed=true;swing.update(dt,intent,shuttle,{inputBuffer:true,receiveAssist:true});
 expect(swing.bufferedKeyboardSmash).toBe('ground');
 intent.smashPressed=false;owner.pos.x=1.2;
 swing.update(dt,intent,shuttle,{inputBuffer:true,receiveAssist:true});
 expect(swing.bufferedKeyboardSmash).toBeNull();
});
it('gives no help for a cork that will land on the other side of the net',()=>{
 const {shuttle,swing,intent,at,rival}=fixture(side);
 shuttle.launch(at(0,2.65,-.3),new Vector3(0,-1,0),rival);intent.smashPressed=true;
 expect(swing.canAssistReceive(shuttle)).toBe(false);
 swing.update(config.physics.fixedDt,intent,shuttle,{inputBuffer:true,receiveAssist:true});
 expect(swing.bufferedKeyboardSmash).toBeNull();
});
});
it('a standing smash costs stamina and a tired one is softer, never refused',()=>{
 const smash=(stamina:number)=>{
  const {owner,shuttle,swing,intent}=fixture();owner.stamina.value=stamina;
  shuttle.launch(new Vector3(0,2,2.3),new Vector3(),'far');
  intent.powerPressed=true;intent.powerHeld=true;swing.update(.35,intent,shuttle,{});
  intent.powerPressed=false;intent.powerHeld=false;intent.powerReleased=true;swing.update(.01,intent,shuttle,{});
  expect(swing.shot).toBe('halfSmash');
  return {left:owner.stamina.value,charge:swing.charge};
 };
 expect(smash(100)).toEqual({left:100-config.stamina.smash,charge:1});
 expect(smash(5)).toEqual({left:5,charge:config.swing.airSmashTiredCharge});
});

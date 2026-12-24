import { expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import modelUrl from '../public/models/athlete.glb?url&inline';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SwingSystem } from '../src/shots/SwingSystem';
import { config } from '../src/game/GameConfig';
import { AnimationController } from '../src/player/AnimationController';
import { loadCharacter } from '../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF } from '../src/player/ChibiRig';
import { MatchRules } from '../src/match/MatchRules';
import { RallyReferee } from '../src/match/RallyReferee';
import { GameEvents } from '../src/game/GameEvents';
import { emptyIntent } from '../src/game/types';
import { ShuttleController } from '../src/shuttle/ShuttleController';
import { PlayerController } from '../src/player/PlayerController';
import { ServeSystem } from '../src/shots/ServeSystem';
it('tosses to the intended apex and a canceled toss is replayed without swinging', () => {
 const events = new GameEvents(), s = new ShuttleController(events);
 const startServe = vi.fn(), owner = new PlayerController('kai','near');
 owner.pos.z = 3;
 const a = new ServeSystem(owner, {startServe}, s, events);
 const dt = 1/120; a.update(dt,{...emptyIntent(),powerPressed:true});
 let max = 0, result = '';
 for(let i=0; i<170; i++){ s.step(dt,[]); events.flush(); max=Math.max(max,s.state.pos.y);
 result=a.update(dt,{...emptyIntent(),cancel:i===6,powerReleased:i===22});
 if(result==='reserve') break; }
 expect(max).toBeCloseTo(1.3,2); expect(result).toBe('reserve'); expect(startServe).not.toHaveBeenCalled();
});

it('requests short serve when released at the intended time, and returns the contact result once', () => {
 const events=new GameEvents(), s=new ShuttleController(events), owner=new PlayerController('kai','near');
 const startServe=vi.fn();owner.pos.z=3;const a=new ServeSystem(owner,{startServe},s,events), dt=1/120;
 a.update(dt,{...emptyIntent(),softPressed:true});
 for(let i=0;i<56;i++){s.step(dt,[]);a.update(dt,emptyIntent());}
 a.update(dt,{...emptyIntent(),softReleased:true});
 expect(startServe.mock.calls[0][0]).toBe('serveShort');
 expect(startServe.mock.calls[0][3]).toBeGreaterThan(0.08);
 expect(startServe.mock.calls[0][3]).toBeLessThan(0.16);
 s.launch(s.state.pos,s.state.vel,'near');
 events.emit('shuttleHit',{owner:'near',pos:s.state.pos.clone(),speed:10,shot:'serveShort',grade:'perfect',errorMs:0});
 events.flush();
 expect(a.update(dt,emptyIntent())).toBe('served');expect(a.update(dt,emptyIntent())).toBe('none');
});
it('reports a missed early swing rather than a reserve',()=>{
 const events=new GameEvents(),s=new ShuttleController(events),owner=new PlayerController('kai','near');
 const startServe=vi.fn();owner.pos.z=3;const a=new ServeSystem(owner,{startServe},s,events),dt=1/120;
 a.update(dt,{...emptyIntent(),powerPressed:true});
 for(let i=0;i<6;i++){s.step(dt,[]);a.update(dt,emptyIntent());}
 a.update(dt,{...emptyIntent(),powerReleased:true});
 expect(startServe.mock.calls[0][3]).toBeGreaterThan(.4);
 events.emit('swingMissed',{owner:'near'});events.flush();
 expect(a.update(dt,emptyIntent())).toBe('miss');
});

it('auto-tosses and swings from a single left press, keeping its chosen target', () => {
 const events=new GameEvents(), s=new ShuttleController(events), owner=new PlayerController('kai','near');
 const startServe=vi.fn(); owner.pos.z=3;
 const a=new ServeSystem(owner,{startServe},s,events), dt=1/120;
 a.update(dt,{...emptyIntent(),softPressed:true},true);
 expect(a.state).toBe('holding');
 const click={...emptyIntent(),powerPressed:true}; click.aim.set(-1,0,-4.2);
 a.update(dt,click,true);
 expect(a.state).toBe('tossed');
 expect(startServe).not.toHaveBeenCalled();
 click.aim.set(2,0,-6); // subsequent movement must not change this serve
 for(let i=0;i<90 && !startServe.mock.calls.length;i++){
  s.step(dt,[]); events.flush();
  a.update(dt,emptyIntent(),true); // no mouseup or second click
 }
 expect(startServe).toHaveBeenCalledTimes(1);
 const [kind,intent,shuttle,delay]=startServe.mock.calls[0];
 expect(kind).toBe('serveLong');
 expect(intent.aim.toArray()).toEqual([-1,0,-4.2]);
 expect(shuttle).toBe(s);
 expect(delay).toBeGreaterThan(0.105);
 expect(delay).toBeLessThanOrEqual(0.12);
 a.update(dt,{...emptyIntent(),powerReleased:true},true);
 expect(startServe).toHaveBeenCalledTimes(1);
});

it.each([
 {score:0,short:false},{score:1,short:false},{score:0,short:true},{score:1,short:true}
])('lands a one-click service in the legal box at score $score (short = $short)', async ({score,short}) => {
 const data=await (await fetch(modelUrl)).arrayBuffer();
 const {scene}=await new GLTFLoader().parseAsync(data,'');
 const {root,rig}=await loadCharacter(scene,ATHLETE_RIG_DEF);
 const rules=new MatchRules(21);rules.score.near=score;
 const serverBox=rules.serverBox(),receiverBox=rules.receiverBox();
 const center=(a:number,b:number)=>(a+b)/2;
 const events=new GameEvents(),s=new ShuttleController(events),owner=new PlayerController('kai','near');
 owner.pos.set(center(serverBox.minX,serverBox.maxX),0,center(serverBox.minZ,serverBox.maxZ));
 root.position.copy(owner.pos);root.updateMatrixWorld(true);
 const swing=new SwingSystem(owner,rig,events,()=>0.5),anim=new AnimationController(rig);
 const serve=new ServeSystem(owner,swing,s,events),dt=config.physics.fixedDt;
 const click={...emptyIntent(),powerPressed:true};
 click.aim.set(center(receiverBox.minX,receiverBox.maxX),0,short?-2.65:center(receiverBox.minZ,receiverBox.maxZ));
 const hits:string[]=[], landed:Vector3[]=[];
 events.on('shuttleHit',e=>hits.push(e.shot));
 events.on('shuttleLanded',e=>{if(e.lastHitter==='near')landed.push(e.pos.clone());});
 const idle=emptyIntent();
 for(let k=0;k<600&&!landed.length;k++){
  serve.update(dt,k===1?click:idle,true);
  swing.update(dt,idle,s);
  anim.update(dt,{localVel:new Vector3(),speed:0,grounded:true,vy:0,landingT:1,time:k*dt,lunge:'none'},
   swing.state!=='ready'?out=>swing.upperPose(out)??out:
    serve.state==='tossed'||serve.state==='holding'?out=>serve.preparation(out):null);
  if(swing.shot)expect(swing.hand).toBe(short?'back':'fore');
  swing.resolveContact(s);
  s.step(dt,[]);events.flush();
 }
 expect(hits).toEqual([short?'serveShort':'serveLong']);
 expect(landed).toHaveLength(1);
 const referee=new RallyReferee();referee.beginRally('near',receiverBox);
 expect(referee.judgeLanded(landed[0],'near').call).toBe('in');
});

it('leaves no listener behind once disposed', () => {
 const events = new GameEvents(), heard = vi.fn(), off = events.on('shuttleHit', heard);
 const serve = new ServeSystem(new PlayerController('kai','near'), {startServe:vi.fn()}, new ShuttleController(events), events);
 const listeners = (events as unknown as {listeners:Map<string,unknown[]>}).listeners;
 const count = () => [...listeners.values()].reduce((n,l)=>n+l.length,0);
 expect(count()).toBe(3);
 serve.dispose(); expect(count()).toBe(1);
 off(); expect(count()).toBe(0);
});

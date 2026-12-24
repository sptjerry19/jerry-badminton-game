import {expect,it} from 'vitest';
import {Vector3} from 'three';
import {TouchInput} from '../src/core/TouchInput';
import {GameEvents} from '../src/game/GameEvents';
import {PlayerController} from '../src/player/PlayerController';
import {ShuttleController} from '../src/shuttle/ShuttleController';
import {SwingSystem} from '../src/shots/SwingSystem';
import {config} from '../src/game/GameConfig';
import {COURT} from '../src/court/CourtGeometry';

function ready(side:'near'|'far'='near'){
 const touch=new TouchInput();
 touch.sync({phase:'rally',session:0,side,facingYaw:0,halfWidth:COURT.singlesHalfWidth,courtAim:{x:0,z:side==='near'?-3:3}});
 return touch;
}

it('preserves movement and emits one combined stroke on release only',()=>{
 const t=ready();
 t.pointerDown(1,'move',0,0);
 t.pointerMove(1,35,0);
 t.pointerDown(2,'hit',100,100);
 expect(t.pointerDown(3,'aim',10,10)).toBe(false);
 const i=t.sampleIntent();
 expect(i.powerHeld).toBe(true);
 expect(i.powerReleased).toBe(false);
 expect(i.moveX).toBeGreaterThan(0);
 t.pointerMove(2,70,135);
 t.pointerUp(2);
 t.sampleIntent(i);
 expect(i.aim.x).toBeLessThan(0);
 expect(Math.abs(i.aim.z)).toBeLessThan(2.5);
 expect(i.autoStroke && i.powerReleased).toBe(true);
 expect(i.moveX).toBeGreaterThan(0);
 t.sampleIntent(i);
 expect(i.autoStroke).toBeUndefined();
 expect(i.powerReleased).toBe(false);
});
it('mirrors aim across ends and cancels without hitting',()=>{
 const near=ready(),far=ready('far');
 for(const t of [near,far]){
  t.pointerDown(1,'hit',100,100);
  t.pointerMove(1,145,5);
  t.pointerCancel(1);
  t.pointerUp(1);
  expect(t.sampleIntent()).toMatchObject({cancel:true,powerReleased:false});
 }
 expect(near.target().x).toBe(-far.target().x);
 expect(near.target().z).toBe(-far.target().z);
});
it.each([
 [-.55,2.5,'back','drop'], [.55,1,'fore','drop'],
 [-.55,5,'back','clear'], [.55,5,'fore','clear'],
] as const)('chooses the hand at contact x=%s and landing depth=%s',(x,depth,hand,shot)=>{
 const events=new GameEvents(), owner=new PlayerController('kai','near'), shuttle=new ShuttleController(events);
 owner.pos.set(0,0,3);
 const swing=new SwingSystem(owner,{racketFaceWorld:out=>out},events,()=>.5);
 const t=ready();
 t.pointerDown(1,'hit',100,100);
 t.pointerUp(1);
 const i=t.sampleIntent();
 i.aim.set(-Math.sign(x)*2,0,-depth);
 shuttle.launch(new Vector3(x,2,2.5),new Vector3(),'far');
 swing.update(config.physics.fixedDt,i,shuttle);
 expect(swing.hand).toBe(hand);
 expect(swing.shot).toBe(shot);
});
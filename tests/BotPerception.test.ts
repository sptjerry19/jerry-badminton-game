import { expect,it } from 'vitest';
import { Vector3 } from 'three';
import { BotPerception } from '../src/ai/BotPerception';
import { difficultyParams } from '../src/ai/Difficulty';
it('waits out reaction delay, and perceives velocity exactly at one metre',()=>{
 const p=new BotPerception(difficultyParams('normal'),()=>0.2);
 const s={pos:new Vector3(1,0,0),vel:new Vector3(2,3,4)};
 p.onShuttleHit(s,0); p.update(0.19,s); expect(p.known()).toBeNull(); p.update(0.02,s);
 expect(p.known()!.vel).toEqual(s.vel);
});

it('allows coarse movement before Normal confirms a swing, and flushes both on a new flight',()=>{
 const p=new BotPerception(difficultyParams('normal'),()=>.5,.10);
 const s={pos:new Vector3(.5,2,-1),vel:new Vector3(0,-1,-4)};
 p.onShuttleHit(s,0);
 p.update(.09,s,new Vector3(0,0,-3));
 expect(p.knownForMovement()).toBeNull();
 p.update(.02,s,new Vector3(0,0,-3));
 expect(p.known()).toBeNull();
 expect(p.knownForMovement()?.pos).toEqual(s.pos);
 expect(p.knownForMovement()?.pos).not.toBe(s.pos);
 p.update(.10,s,new Vector3(0,0,-3));
 expect(p.known()).not.toBeNull();
 expect(p.knownForMovement()).toBe(p.known());
 p.onShuttleHit(s,.21);
 expect(p.knownForMovement()).toBeNull();
 expect(p.known()).toBeNull();
});
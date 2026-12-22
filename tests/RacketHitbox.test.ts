import { expect,it } from 'vitest';
import { Vector3 } from 'three';
import { RacketHitbox } from '../src/shots/RacketHitbox';
it('sweeps a fast shuttle through a stationary face without tunnelling',()=>{
 const box=new RacketHitbox(), face=new Vector3(0,1.6,3);
 box.sample({racketFaceWorld:(out)=>out.copy(face)});
 const hit=box.sweep(new Vector3(0,1.6,3.3),new Vector3(0,1.6,2.87));
 expect(hit?.t).toBeGreaterThan(0); expect(hit?.t).toBeLessThan(1);
 expect(box.sweep(new Vector3(0.8,1.6,3.3),new Vector3(0.8,1.6,2.87))).toBeNull();
});

it('extends horizontal receive reach without expanding vertical reach or moving the shuttle',()=>{
 const box=new RacketHitbox(),face=new Vector3(0,1.6,3);
 box.sample({racketFaceWorld:(out)=>out.copy(face)});
 const from=new Vector3(.4,1.6,3.7),to=new Vector3(.4,1.6,2.87);
 expect(box.sweep(from,to)).toBeNull();
 const assisted=box.sweep(from,to,0,1,3);
 expect(assisted?.point.x).toBeCloseTo(.4);
 expect(assisted?.t).toBeGreaterThan(0);
 expect(box.sweep(from.clone().setY(2),to.clone().setY(2),0,1,3)).toBeNull();
 expect(box.sweep(from.clone().setX(.65),to.clone().setX(.65),0,1,3)).toBeNull();
});

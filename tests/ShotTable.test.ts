import { expect, it } from 'vitest';
import { gradeTiming, heightZone, selectBotShot, selectShot, type Button, type HeightZone } from '../src/shots/ShotTable';
it('retains bot shot planning combinations', () => {
 const table: [Button, HeightZone, boolean, boolean, number, string][] = [
 ['power','high',true,false,4,'jumpSmash'],['power','high',true,true,4,'attackClear'],['soft','high',true,false,4,'fastDrop'],
 ['power','high',false,false,4,'halfSmash'],['power','high',false,true,4,'clear'],['soft','high',false,false,4,'drop'],
 ['power','mid',false,false,4,'drive'],['power','mid',false,true,4,'lift'],['soft','mid',false,false,4,'block'],
 ['power','low',false,false,4,'lift'],['power','low',true,true,4,'lift'],['soft','low',false,false,2.5,'netShot'],
 ['soft','low',false,false,2.6,'block']];
 for(const [b,h,a,s,d,want] of table) expect(selectBotShot(b,h,a,s,d)).toBe(want);
});
it('selects the overhead or forehand technique by position, depth and cut',()=>{
 expect(selectShot('power','high',true,false,3)).toBe('jumpSmash');
 expect(selectShot('power','high',true,true,3)).toBe('attackClear');
 expect(selectShot('power','high',false,false,3)).toBe('halfSmash');
 expect(selectShot('power','high',false,true,3)).toBe('clear');
 expect(selectShot('power','high',false,false,3,2)).toBe('drop');
 expect(selectShot('power','high',false,false,3,2,1.5)).toBe('fastDrop');
 expect(selectShot('power','mid',false,false,3)).toBe('drive');
 expect(selectShot('power','mid',false,false,1,1.5)).toBe('netShot');
 expect(selectShot('power','low',false,false,1)).toBe('netShot');
});
it('keeps defense, lift and backhand drive on the upstroke',()=>{
 expect(selectShot('soft','high',true,false,3)).toBe('block');
 expect(selectShot('soft','mid',false,false,3)).toBe('block');
 expect(selectShot('soft','mid',false,true,3)).toBe('lift');
 expect(selectShot('soft','mid',false,false,3,4,0,true)).toBe('drive');
 expect(selectShot('soft','low',false,false,1)).toBe('lift');
});
it('honors height and timing boundaries', () => {
 expect([0.549,0.55,1.249,1.25].map(heightZone)).toEqual(['low','mid','mid','high']);
 expect([25,26,55,56,-30].map(gradeTiming)).toEqual(['perfect','good','good','poor','good']);
});

import {expect,it} from 'vitest';
import {TrainingStats} from '../src/training/TrainingStats';
it('averages absolute timing and only records smash speeds',()=>{
 const stats=new TrainingStats();
 stats.hit('drive',70,10); stats.hit('jumpSmash',52,-20); stats.hit('halfSmash',30,30);stats.miss();stats.target();
 expect(stats.snapshot()).toEqual({hits:3,misses:1,fastestSmashKmh:187,avgTimingMs:20,targetHits:1});
});

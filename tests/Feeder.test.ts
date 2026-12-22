import {expect,it,vi} from 'vitest';
import {Vector3} from 'three';
import {Feeder} from '../src/training/Feeder';
import {predictLanding} from '../src/shuttle/ShuttlePhysics';
import {config} from '../src/game/GameConfig';
it.each(['lift','short'] as const)('feeds %s into near court',kind=>{
 const launch=vi.fn();new Feeder({launch},()=>0.5).feed(kind,new Vector3(1,0,5));
 const [pos,vel,side]=launch.mock.calls[0];
 const landing=predictLanding({pos,vel},config.shuttle)!.pos;
 expect(side).toBe('far');
 if(kind==='lift') expect(landing.distanceTo(new Vector3(1,0,5))).toBeLessThan(0.3);
 else {expect(landing.z).toBeGreaterThan(0); expect(landing.z).toBeLessThanOrEqual(1.2);}
});

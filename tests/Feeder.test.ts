import {expect,it,vi} from 'vitest';
import {Vector3} from 'three';
import {Feeder} from '../src/training/Feeder';
import {predictLanding} from '../src/shuttle/ShuttlePhysics';
import {GameEvents} from '../src/game/GameEvents';
import {ShuttleController} from '../src/shuttle/ShuttleController';
import {config} from '../src/game/GameConfig';
it.each(['lift','short'] as const)('feeds %s into near court',kind=>{
 const launch=vi.fn();new Feeder({launch},()=>0.5).feed(kind,new Vector3(1,0,5));
 const [pos,vel,side]=launch.mock.calls[0];
 const landing=predictLanding({pos,vel},config.shuttle)!.pos;
 expect(side).toBe('far');
 if(kind==='lift') expect(landing.distanceTo(new Vector3(1,0,5))).toBeLessThan(0.3);
 else {expect(landing.z).toBeGreaterThan(0); expect(landing.z).toBeLessThanOrEqual(1.2);}
});
it.each([[0,.6],[1.2,.8],[-2,1.16]])('short feed to x=%d z=%d clears the net in the real flight',(x,z)=>{
 const events=new GameEvents(),shuttle=new ShuttleController(events),net=vi.fn();events.on('shuttleNet',net);
 new Feeder(shuttle).feed('short',new Vector3(x,0,z));
 for(let i=0;i<600&&shuttle.inPlay;i++){shuttle.step(config.physics.fixedDt,[]);events.flush();}
 expect(net).not.toHaveBeenCalled();
 expect(shuttle.state.pos.z).toBeCloseTo(z,0);expect(shuttle.state.pos.z).toBeGreaterThan(0);
});

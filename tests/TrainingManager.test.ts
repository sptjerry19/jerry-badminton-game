import {it,expect,vi} from 'vitest';
import {Vector3} from 'three';
import {TrainingManager} from '../src/training/TrainingManager';
import {TrainingStats} from '../src/training/TrainingStats';
import {TargetZones} from '../src/training/TargetZones';
import {GameEvents} from '../src/game/GameEvents';
it('samples fifty valid smash feeds',()=>{
 const feed=vi.fn(); const m=new TrainingManager({feed},new TrainingStats(),new TargetZones(),new GameEvents());
 m.setMode('smash'); for(let i=0;i<50;i++)m.command('KeyT',new Vector3());
 for(const [kind,p] of feed.mock.calls){expect(kind).toBe('lift');expect(Math.abs(p.x)).toBeLessThanOrEqual(2.2);expect(p.z).toBeGreaterThanOrEqual(3.5);expect(p.z).toBeLessThanOrEqual(6);}
 expect(feed).toHaveBeenCalledTimes(50);
});

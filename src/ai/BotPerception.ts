import { Vector3 } from 'three';
import type { ShuttleState } from '../shuttle/ShuttlePhysics';
import type { BotParams } from './Difficulty';
/** A delayed, noisy view of the shuttle; resets when a new stroke occurs. */
export class BotPerception {
 private age = Infinity;
 private sample: ShuttleState | null = null;
 private movementSample: ShuttleState | null = null;
 private noise = new Vector3();
 /** An optional earlier observation gives movement time without authorizing an early stroke. */
 constructor(private params: BotParams, private rng: () => number, private movementReaction?:number) {}
 onShuttleHit(_state: ShuttleState, _t: number): void {
  this.age=0; this.sample=null; this.movementSample=null;
  this.noise.set(this.rng()*2-1,this.rng()*2-1,this.rng()*2-1).clampLength(0,1);
 }
 update(dt: number, trueState: ShuttleState, observer = new Vector3()): void {
  this.age += dt;
  const confirmed=this.age>=this.params.reaction;
  if(!confirmed&&(this.movementReaction===undefined||this.age<this.movementReaction))return;
  const distance = trueState.pos.distanceTo(observer);
  const slip = Math.min(1,Math.max(0,(distance-1)/9))*0.06*trueState.vel.length();
  const observed=confirmed?(this.sample??= {pos:new Vector3(),vel:new Vector3()}):
   (this.movementSample??= {pos:new Vector3(),vel:new Vector3()});
  observed.pos.copy(trueState.pos);
  observed.vel.copy(trueState.vel).addScaledVector(this.noise,slip);
 }
 /** The full reaction window must elapse before dispatching a racquet stroke. */
 known(): ShuttleState | null {return this.sample;}
 /** An optional earlier sample may be used to move, not to strike. */
 knownForMovement(): ShuttleState | null {return this.sample??this.movementSample;}
}

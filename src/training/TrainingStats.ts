import type {ShotType} from '../game/types';
/** Independent counters for a training session. */
export class TrainingStats {
 private hits=0; private misses=0; private fastest=0; private total=0; private targetHits=0;
 /** Register one player contact. */
 hit(shot:ShotType,speed:number,errorMs:number):void{
  this.hits++; this.total+=Math.abs(errorMs);
  if(shot==='halfSmash'||shot==='jumpSmash')this.fastest=Math.max(this.fastest,speed);
 }
 /** Register a swing without contact. */
 miss():void{this.misses++;}
 /** Register a landing in a target. */
 target():void{this.targetHits++;}
 /** Clear session results. */
 reset():void{this.hits=this.misses=this.total=this.fastest=this.targetHits=0;}
 /** Return a detached view for the HUD. */
 snapshot(){return {hits:this.hits,misses:this.misses,fastestSmashKmh:Math.round(this.fastest*3.6),avgTimingMs:this.hits?this.total/this.hits:0,targetHits:this.targetHits};}
}

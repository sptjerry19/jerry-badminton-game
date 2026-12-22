import {Vector3} from 'three';
import {config,type TrainingMode} from '../game/GameConfig';
import type {GameEvents} from '../game/GameEvents';
import type {Feeder,FeedKind} from './Feeder';
import type {TargetZones} from './TargetZones';
import type {TrainingStats} from './TrainingStats';
// Account for floating-point drift when accumulating fixed simulation ticks.
const FEED_DEADLINE_EPSILON_SECONDS=1e-9;
const modes:TrainingMode[]=['smash','defense','net','serve','free'];
/** Owns training mode, timed feeds and session counters. */
export class TrainingManager {
 mode:TrainingMode=config.training.mode; active=true;
 private elapsed=0;
 constructor(private readonly feeder:Pick<Feeder,'feed'> & Partial<Pick<Feeder,'random'>>,readonly stats:TrainingStats,readonly zones:TargetZones,events:GameEvents,private readonly rng:()=>number=()=>feeder.random?.()??Math.random()){
  events.on('shuttleHit',e=>{if(this.active&&e.owner==='near')stats.hit(e.shot,e.speed,e.errorMs);});
  events.on('swingMissed',e=>{if(this.active&&e.owner==='near')stats.miss();});
  events.on('shuttleLanded',e=>{if(this.active&&e.lastHitter==='near'&&zones.hitTest(e.pos)!==null)stats.target();});
 }
 /** Change the drill and reset the feed interval. */
 setMode(mode:TrainingMode):void{this.mode=mode;config.training.mode=mode;this.elapsed=0;}
 /** Tick on an active training session. Serve mode is driven by the game ServeSystem. */
 update(dt:number,player:Vector3):void{
  if(!this.active||!config.training.autoFeed||this.mode==='free'||this.mode==='serve')return;
  this.elapsed+=dt;
  if(this.elapsed+FEED_DEADLINE_EPSILON_SECONDS>=config.training.feedInterval){this.fire(player);this.elapsed=0;}
 }
 /** Apply a single keyboard command. */
 command(code:string,player:Vector3):void{
  if(!this.active)return;
  if(code==='KeyT'){this.fire(player);this.elapsed=0;}
  else if(code==='KeyR'){this.stats.reset();this.elapsed=0;}
  else if(code==='KeyB'){config.training.autoFeed=!config.training.autoFeed;this.elapsed=0;}
  else if(/^Digit[1-5]$/.test(code))this.setMode(modes[Number(code.slice(-1))-1]);
 }
 private fire(player:Vector3):void{
  let kind:FeedKind='lift'; let x=0,z=0;
  if(this.mode==='serve')return;
  if(this.mode==='defense'){
   kind=this.rng()<.5?'smash':'drive'; x=player.x+(2*this.rng()-1)*1.2; z=Math.max(.2,player.z+(2*this.rng()-1)*1.2);
  }else if(this.mode==='net'){
   kind='short';x=(2*this.rng()-1)*2;z=.6+this.rng()*.56;
  }else{x=(2*this.rng()-1)*2.2; z=3.5+this.rng()*2.5;}
  this.feeder.feed(kind,new Vector3(x,0,z));
 }
}

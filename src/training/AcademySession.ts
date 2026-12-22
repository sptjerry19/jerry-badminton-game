import type {ShotType,Side} from '../game/types';
import {ALPHA_ATTEMPTS,landingFault,starsFor,type Goal,type LandingFault} from './Lessons';

type Mode='sample'|'practice'|'official';
type Point={readonly x:number;readonly y:number;readonly z:number};
export interface AttemptSpec {
 readonly mode:Mode;readonly owner:Side;readonly goal:Goal;readonly ticks:number;
}
export interface AttemptContact {
 readonly attemptId:number;readonly owner:Side;readonly shot:ShotType;
 readonly position:Point;readonly tick:number;readonly errorMs:number;readonly grounded:boolean;
 readonly speedKmh:number;
 /** The body was diving or lunging. */
 readonly saving:boolean;
 /** Distance of the opponent from the net. */
 readonly rivalDepth:number;
}
type Whiff='early'|'late'|'out-of-reach';
export type AcademyFeedback=Whiff|'on-time'|'abandoned'|'wrong-shot'|LandingFault
 |'landed'|'no-save'|'wrong-order'|'not-pulled'|'no-centre'|'timeout';
export interface AttemptResult {
 readonly id:number;readonly success:boolean;readonly feedback:AcademyFeedback;
 readonly contact:AttemptContact|null;readonly technique:string;
 /** Which way an unreachable shuttle passed the learner. */
 readonly missSide:'left'|'right'|null;
}
type Active={id:number;spec:AttemptSpec;end:number;contact:AttemptContact|null;whiff:Whiff|null;missSide:'left'|'right'|null;part:number};
const goalOf=(a:Active):Goal=>a.spec.goal.chain?.[a.part-1]??a.spec.goal;
const SMASHES:readonly ShotType[]=['jumpSmash','halfSmash'];
const timing=(ms:number):AcademyFeedback=>ms<0?'early':ms>0?'late':'on-time';

/** Fixed-tick evaluation, independent of UI, animation and storage. */
export class AcademySession {
 private tick=0;
 private nextId=1;
 private active:Active|null=null;
 private scored:AttemptResult[]=[];
 private readonly runs=new Map<number,AttemptResult[]>();
 private latest:AttemptResult|null=null;

 /** Begin an isolated sample, practice, or official shuttle attempt. */
 begin(spec:AttemptSpec):number{
  if(!Number.isSafeInteger(spec.ticks)||spec.ticks<1)throw new RangeError('Invalid Academy attempt');
  if(this.active)throw new Error('Previous Academy attempt is still live');
  if(spec.mode==='official'&&this.scored.length>=ALPHA_ATTEMPTS)throw new Error('Official session already graded');
  const id=this.nextId++;
  this.active={id,spec,end:this.tick+spec.ticks,contact:null,whiff:null,missSide:null,part:0};
  this.latest=null;
  return id;
 }

 /** Advance after processing physics events for each tick. */
 advance():AttemptResult|null{
  this.tick++;
  return this.active&&this.tick>=this.active.end?this.expire():null;
 }
 /** Close the live attempt when its time or its shuttle ran out without a graded landing; `passed` tells on which side it stayed out of reach. */
 expire(passed:'left'|'right'|null=null):AttemptResult|null{
  const a=this.active;
  if(a&&passed&&!a.whiff){a.whiff='out-of-reach';a.missSide=passed;}
  return a&&this.finish(false,a.spec.goal.route?'timeout':a.contact?'off-target':a.whiff??(a.spec.goal.pullDepth!==undefined&&a.part?'rally-over':'abandoned'));
 }
 /** Shuttles of a chained attempt, waypoints of a route, or answers of a live opponent so far. */
 get part():number{return this.active?.part??0;}
 /** Follow the learner's feet along a route; skipping a waypoint settles the attempt. */
 moved(position:{readonly x:number;readonly z:number}):AttemptResult|null{
  const a=this.active,route=a?.spec.goal.route;if(!a||!route)return null;
  const inside=(c:typeof route[number])=>Math.hypot(position.x-c.x,position.z-c.z)<=c.radius;
  if(inside(route[a.part]))return ++a.part===route.length?this.finish(true,'on-time'):null;
  return a.part<2&&inside(route[2])?this.finish(false,a.part?'no-centre':'wrong-order'):null;
 }
 /** The opponent sent the shuttle back, so only the learner's next contact can settle the rally. */
 returned(attemptId:number):void{
  const a=this.active;
  if(a?.id===attemptId&&a.contact){a.part++;a.contact=null;a.whiff=null;a.end=this.tick+a.spec.ticks;}
 }

 /** Register a diagnostic whiff without prematurely consuming a shuttle. */
 missed(attemptId:number,owner:Side,why:Whiff,side:'left'|'right'|null=null):void{
  const a=this.active;
  if(a?.id===attemptId&&a.spec.mode!=='sample'&&a.spec.owner===owner){a.whiff=why;a.missSide=side;}
 }

 /** Record the first real contact for this attempt; old IDs and other owners are ignored. */
 contact(event:Omit<AttemptContact,'tick'>):boolean{
  const a=this.active;
  if(!a||a.id!==event.attemptId||a.spec.owner!==event.owner||a.contact||a.spec.mode==='sample'||
   !Number.isFinite(event.errorMs)||![event.position.x,event.position.y,event.position.z].every(Number.isFinite))return false;
  a.contact=Object.freeze({...event,tick:this.tick,position:Object.freeze({...event.position})});
  // A struck shuttle gets a full window to land, however late the contact was.
  a.end=this.tick+a.spec.ticks;
  return true;
 }

 /** Settle a tagged landing once; later duplicates cannot affect any attempt. */
 landed(attemptId:number,owner:Side|null,position:Point):AttemptResult|null{
  const a=this.active;if(!a||a.id!==attemptId||owner!==a.spec.owner||!a.contact)return null;
  const fault=this.fault(a,a.contact,position);
  if(!fault&&a.part<(a.spec.goal.chain?.length??0)){
   a.part++;a.contact=null;a.whiff=null;a.missSide=null;a.end=this.tick+a.spec.ticks;return null;
  }
  return this.finish(!fault,fault??timing(a.contact.errorMs));
 }
 /** First broken rule: body state and stroke, then landing, then the tactical condition. */
 private fault(a:Active,c:AttemptContact,position:Point):AcademyFeedback|null{
  const goal=goalOf(a),plays=(g:Goal)=>!g.shots||g.shots.includes(c.shot);
  if(goal.airborne&&c.grounded)return 'landed';
  if(goal.save&&!c.saving)return 'no-save';
  if(!plays(goal))return [a.spec.goal,...a.spec.goal.chain??[]].some(g=>g!==goal&&g.shots&&plays(g))?'wrong-order':'wrong-shot';
  if(goal.grounded&&!c.grounded)return 'wrong-shot';
  return landingFault(goal,position)??(goal.pullDepth!==undefined&&!(c.rivalDepth<=goal.pullDepth)?'not-pulled':null);
 }

 /** Invalidate pending events and start a clean official run; IDs never repeat. */
 resetOfficial():void{this.abort();this.scored.length=0;}
 /** Switch lesson: the live attempt is dropped, settled attempts stay with their own lesson. */
 select(lesson:number):void{
  this.abort();this.scored=this.runs.get(lesson)??[];this.runs.set(lesson,this.scored);
 }
 /** Forget every lesson run, for another profile. */
 clear():void{this.runs.clear();this.scored=[];this.abort();}
 /** Drop sample, practice, or in-flight official work without granting credit. */
 abort():void{this.active=null;this.latest=null;}

 /** Derive counts, signed feedback records and official contact-only average. */
 snapshot(){
  const correct=this.scored.filter(r=>r.success).length,finished=this.scored.length===ALPHA_ATTEMPTS;
  const actual=this.scored.flatMap(r=>r.contact?[Math.abs(r.contact.errorMs)]:[]);
  const smashes=this.scored.flatMap(r=>r.contact&&SMASHES.includes(r.contact.shot)?[r.contact.speedKmh]:[]);
  return {attemptId:this.active?.id??null,latest:this.latest,results:[...this.scored],correct,finished,
   stars:finished?starsFor(correct):null,
   nextUnlocked:finished&&correct>=6,topSmashKmh:Math.round(Math.max(0,...smashes)),meanAbsoluteMs:actual.length?actual.reduce((sum,n)=>sum+n,0)/actual.length:null};
 }

 private finish(success:boolean,feedback:AcademyFeedback):AttemptResult{
  const a=this.active!;
  const result=Object.freeze({id:a.id,success,feedback,contact:a.contact,technique:goalOf(a).technique,missSide:feedback==='out-of-reach'?a.missSide:null});
  this.active=null;this.latest=result;
  if(a.spec.mode==='official')this.scored.push(result);
  return result;
 }
}

export type TutorialStep='move'|'aim'|'serve'|'return';
const TUTORIAL=['move','aim','serve','return'] as const;
/** Track only witnessed correct actions; skipping or viewing samples grants no grade. */
export class AcademyTutorial {
 private index=0;
 private skipped=false;
 get step():TutorialStep|null{return this.skipped?null:TUTORIAL[this.index]??null;}
 get complete():boolean{return this.index===TUTORIAL.length;}
 /** Move forward only after the runtime confirms the expected action. */
 confirm(action:TutorialStep):boolean{
  if(action!==this.step)return false;
  this.index++;return true;
 }
 /** End this ungraded tutorial without marking it complete. */
 skip():void{this.skipped=true;}
}

import type {ShotType,Side} from '../game/types';

export const ALPHA_ATTEMPTS=10;
type Mode='sample'|'practice'|'official';
type Point={readonly x:number;readonly y:number;readonly z:number};
type Target={readonly x:number;readonly z:number;readonly radius:number};
export interface AttemptSpec {
 readonly mode:Mode;readonly owner:Side;readonly target:Target;readonly shot:ShotType;readonly ticks:number;
}
export interface AttemptContact {
 readonly attemptId:number;readonly owner:Side;readonly shot:ShotType;
 readonly position:Point;readonly tick:number;readonly errorMs:number;
}
export type AcademyFeedback='early'|'late'|'on-time'|'out-of-reach'|'abandoned'|'wrong-shot'|'off-target';
export interface AttemptResult {
 readonly id:number;readonly success:boolean;readonly feedback:AcademyFeedback;
 readonly contact:AttemptContact|null;
}
type Active={id:number;spec:AttemptSpec;end:number;contact:AttemptContact|null;outOfReach:boolean};
const timing=(ms:number):AcademyFeedback=>ms<0?'early':ms>0?'late':'on-time';

/** Fixed-tick evaluation, independent of UI, animation and storage. */
export class AcademySession {
 private tick=0;
 private nextId=1;
 private active:Active|null=null;
 private scored:AttemptResult[]=[];
 private latest:AttemptResult|null=null;

 /** Begin an isolated sample, practice, or official shuttle attempt. */
 begin(spec:AttemptSpec):number{
  if(!Number.isSafeInteger(spec.ticks)||spec.ticks<1||
   !Number.isFinite(spec.target.x)||!Number.isFinite(spec.target.z)||!Number.isFinite(spec.target.radius)||spec.target.radius<=0)
   throw new RangeError('Invalid Academy attempt');
  if(this.active)throw new Error('Previous Academy attempt is still live');
  if(spec.mode==='official'&&this.scored.length>=ALPHA_ATTEMPTS)throw new Error('Official session already graded');
  const id=this.nextId++;
  this.active={id,spec:{...spec,target:{...spec.target}},end:this.tick+spec.ticks,contact:null,outOfReach:false};
  this.latest=null;
  return id;
 }

 /** Advance after processing physics events for each tick. */
 advance():AttemptResult|null{
  this.tick++;
  const a=this.active;
  if(!a||this.tick<a.end)return null;
  return this.finish(false,a.contact?'off-target':a.outOfReach?'out-of-reach':'abandoned');
 }

 /** Register a diagnostic whiff without prematurely consuming a shuttle. */
 unreachable(attemptId:number,owner:Side):void{
  const a=this.active;
  if(a?.id===attemptId&&a.spec.mode!=='sample'&&a.spec.owner===owner)a.outOfReach=true;
 }

 /** Record the first real contact for this attempt; old IDs and other owners are ignored. */
 contact(event:Omit<AttemptContact,'tick'>):boolean{
  const a=this.active;
  if(!a||a.id!==event.attemptId||a.spec.owner!==event.owner||a.contact||a.spec.mode==='sample'||
   !Number.isFinite(event.errorMs)||![event.position.x,event.position.y,event.position.z].every(Number.isFinite))return false;
  a.contact=Object.freeze({...event,tick:this.tick,position:Object.freeze({...event.position})});
  return true;
 }

 /** Settle a tagged landing once; later duplicates cannot affect any attempt. */
 landed(attemptId:number,owner:Side|null,position:Point):AttemptResult|null{
  const a=this.active;if(!a||a.id!==attemptId||owner!==a.spec.owner||!a.contact)return null;
  const target=a.spec.target;
  if(a.contact.shot!==a.spec.shot)return this.finish(false,'wrong-shot');
  const inside=(position.x-target.x)**2+(position.z-target.z)**2<=target.radius**2;
  return this.finish(inside,inside?timing(a.contact.errorMs):'off-target');
 }

 /** Invalidate pending events and start a clean official run; IDs never repeat. */
 resetOfficial():void{this.abort();this.scored=[];}
 /** Drop sample, practice, or in-flight official work without granting credit. */
 abort():void{this.active=null;this.latest=null;}

 /** Derive counts, signed feedback records and official contact-only average. */
 snapshot(){
  const correct=this.scored.filter(r=>r.success).length,finished=this.scored.length===ALPHA_ATTEMPTS;
  const actual=this.scored.flatMap(r=>r.contact?[Math.abs(r.contact.errorMs)]:[]);
  return {attemptId:this.active?.id??null,latest:this.latest,results:[...this.scored],correct,finished,
   stars:finished?(correct>=10?3:correct>=8?2:correct>=6?1:0):null,
   nextUnlocked:finished&&correct>=6,meanAbsoluteMs:actual.length?actual.reduce((sum,n)=>sum+n,0)/actual.length:null};
 }

 private finish(success:boolean,feedback:AcademyFeedback):AttemptResult{
  const a=this.active!;
  const result=Object.freeze({id:a.id,success,feedback,contact:a.contact});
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

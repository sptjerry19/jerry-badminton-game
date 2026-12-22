export interface LessonPoint {readonly x:number; readonly z:number}
export interface LessonCircle extends LessonPoint {readonly radius:number}
export interface MovementTrialSpec {readonly stand:LessonCircle; readonly aim:LessonCircle; readonly deadlineTicks:number}
export type MovementOutcome='success'|'wrong-aim'|'late';
export interface MovementTrialResult {readonly id:number;readonly outcome:MovementOutcome;readonly tick:number}
const TRIALS=10;
const inside=(point:LessonPoint,zone:LessonCircle)=>
 (point.x-zone.x)**2+(point.z-zone.z)**2<=zone.radius**2;
function copyZone(z:LessonCircle):LessonCircle{
 if(!Number.isFinite(z.x)||!Number.isFinite(z.z)||!Number.isFinite(z.radius)||z.radius<=0)
  throw new RangeError('Invalid movement lesson zone');
 return Object.freeze({...z});
}

/** Lesson 01: the actual player and aim must both qualify when the cue sounds. */
export class MovementLesson {
 private readonly results:MovementTrialResult[]=[];
 private live:{id:number;spec:MovementTrialSpec;tick:number}|null=null;
 private aborted=false;

 /** Start a timed attempt. IDs increase and exactly ten settled attempts are allowed. */
 begin(spec:MovementTrialSpec):number{
  if(this.live||this.aborted||this.results.length>=TRIALS)throw new Error('Cannot start movement lesson trial');
  if(!Number.isSafeInteger(spec.deadlineTicks)||spec.deadlineTicks<1)throw new RangeError('Invalid deadline');
  const id=this.results.length+1;
  this.live={id,spec:{stand:copyZone(spec.stand),aim:copyZone(spec.aim),deadlineTicks:spec.deadlineTicks},tick:0};
  return id;
 }

 /** Consume one fixed-step position/aim sample. At T the single result is frozen. */
 step(id:number,position:LessonPoint,aim:LessonPoint):MovementTrialResult|null{
  const t=this.live;
  if(!t||t.id!==id)return null;
  if(++t.tick<t.spec.deadlineTicks)return null;
  const outcome=inside(position,t.spec.stand)?inside(aim,t.spec.aim)?'success':'wrong-aim':'late';
  const result=Object.freeze({id:t.id,outcome,tick:t.tick});
  this.live=null;this.results.push(result);
  return result;
 }

 /** Leaving or resetting abandons any active and incomplete session without credit. */
 abort():void{this.live=null;this.aborted=true;}

 /** Final stars exist only after all ten trials; callers cannot inject the count. */
 snapshot(){
  const correct=this.results.filter(r=>r.outcome==='success').length;
  const finished=!this.aborted&&this.results.length===TRIALS;
  return {results:[...this.results],correct,finished,
   remainingTicks:this.live?this.live.spec.deadlineTicks-this.live.tick:null,
   stars:finished?(correct>=10?3:correct>=8?2:correct>=6?1:0):null,
   nextUnlocked:finished&&correct>=6};
 }
}

import * as THREE from 'three';
import { config, type TrainingMode } from '../game/GameConfig';
import type { GameEventMap, GameEvents } from '../game/GameEvents';
import type { PlayerIntent } from '../game/types';
import { inBox, type Box } from '../court/CourtGeometry';
import { ImpactMarker } from '../fx/ImpactMarker';
import type { FinishedRun } from '../profile/GuestProfileSession';
import type { ShuttleController } from '../shuttle/ShuttleController';
import { predictLanding } from '../shuttle/ShuttlePhysics';
import { AcademySession, AcademyTutorial, type AttemptResult } from './AcademySession';
import { Feeder } from './Feeder';
import { LESSONS, correction, forHand, lessonStep, type Circle, type LessonStep } from './Lessons';
import { MovementLesson } from './MovementLesson';
import { ZoneMarker } from './TargetZones';

/** `fix` replays the failed situations of the finished run and is never graded officially. */
export type AcademyKind='tutorial'|'sample'|'practice'|'official'|'fix';
/** What a lesson reads from, or asks of, the running game. */
export interface LessonHost {
 readonly scene:THREE.Scene;
 readonly shuttle:ShuttleController;
 readonly events:GameEvents;
 /** Live position of the learner. */
 readonly learner:THREE.Vector3;
 /** Live position of the opponent, on court only while a lesson asks for one. */
 readonly rival:THREE.Vector3;
 /** The learner is diving or lunging. */
 saving():boolean;
 /** Put a fresh, live opponent on the far court. */
 prepareRival(spot:{readonly x:number;readonly z:number}):void;
 /** Live aim point on the opposite court. */
 readonly aim:THREE.Vector3;
 usesTouch():boolean;
 /** Put a hint for keyboard and mouse in the words of the controller in use. */
 reword?(hint:string):string;
 /** The touch buttons are mirrored for a left-handed player. */
 leftHanded?():boolean;
 profileId():string;
 receiverBox():Box;
 setTrainingMode(mode:TrainingMode):void;
 resetPracticeServe():void;
 /** Put the learner in a service court, ready to serve to the diagonal box. */
 prepareServe(court:'right'|'left'):void;
 /** Best stars of the current profile, by lesson number. */
 stars():Readonly<Record<string,number>>;
 /** The first of the ten official attempts of a lesson is about to be played. */
 beginOfficial?(lesson:number):void;
 /** Persist a finished lesson; true when it only lasts for this session. */
 recordLesson(owner:string,lesson:number,run:FinishedRun):boolean;
 /** Return to the Academy panel after an attempt. */
 showAcademy():void;
}
const within=(p:{readonly x:number;readonly z:number},c:Circle)=>Math.hypot(p.x-c.x,p.z-c.z)<=c.radius;
const ticks=(seconds:number)=>Math.round(seconds/config.physics.fixedDt);
const RALLY_SECONDS=5,SERVE_SECONDS=20,SAMPLE_SECONDS=8,STAND_RADIUS=.3,DROP_RADIUS=.75,READY_SECONDS=1.5;

/** Yellow ring to stand in, lit target to aim at, and the dashed ring to walk to next. */
interface Marks {readonly stand?:Circle|null;readonly lit?:Box|Circle|null;readonly next?:Circle|null}
const NO_MARKS:Marks={};
/** First stand and aim circles of a beginner; lesson 1 mirrors its own pair. */
const TUTORIAL_STAND:Circle={x:.95,z:3,radius:.52},TUTORIAL_AIM:Circle={x:-1.3,z:-4.15,radius:.75};
const FIRST_STAND:Circle={x:.8,z:3,radius:.57},FIRST_AIM:Circle={x:-1.3,z:-4.15,radius:.7};

/** Runs the Academy attempts, the beginner tutorial and the movement lesson on top of free practice. */
export class LessonDirector {
 /** On-court instruction line; the owner decides where it is mounted. */
 readonly status=document.createElement('p');
 private readonly run=new AcademySession();
 private tutorial:AcademyTutorial|null=null;
 private kind:AcademyKind|null=null;
 private lastNote='';
 private owner:string|null=null;
 private sampleTicks=0;
 private current=1;
 private live:LessonStep|null=null;
 /** Ungraded tries since the lesson opened; they walk through the same script. */
 private tries=0;
 private demoTicks=0;
 /** The live opponent has answered, so the attempt is in its finishing stroke. */
 private answered=false;
 /** Shuttles still to come in a chained attempt. */
 private queue:LessonStep[]=[];
 /** Closest pass of the incoming shuttle, to tell an unreachable one from one that was left alone. */
 private pass={distance:Infinity,x:0};
 /** Reminder shown while a failed situation is replayed, and the results of those replays. */
 private advice='';
 private fixed:AttemptResult[]=[];
 /** Time left to walk to the marked spot before the launcher fires. */
 private feedIn=0;
 private readonly zone:ZoneMarker;
 private readonly stand:ImpactMarker;
 private readonly target:ImpactMarker;
 private marks:Marks=NO_MARKS;
 private movement:{practice:boolean;owner:string;engine:MovementLesson;trial:number;wait:number;message:string}|null=null;

 constructor(private readonly host:LessonHost){
  this.stand=new ImpactMarker(host.scene,0xffd23f);
  this.target=new ImpactMarker(host.scene,0x56dfff,true);
  this.zone=new ZoneMarker(host.scene);
  this.status.setAttribute('role','status');this.status.hidden=true;
  this.status.className='jb-lesson';
 }
 /** An Academy attempt or tutorial is in progress. */
 get academyActive():boolean{return this.kind!==null;}
 /** Any lesson owns the court, so ordinary drill commands are off. */
 get active():boolean{return this.kind!==null||this.movement!==null;}
 get note():string{return this.lastNote;}
 snapshot(){
  const run=this.run.snapshot();
  return {...run,faults:run.finished?this.faults().map(f=>({...f,advice:correction(lessonStep(this.current,f.index),f.result)})):[],
   fixed:[...this.fixed]};
 }
 /** Failed attempts of the finished official run, in order. */
 private faults():{index:number;result:AttemptResult}[]{
  return this.run.snapshot().results.map((result,index)=>({index,result})).filter(f=>!f.result.success);
 }
 /** A live opponent shares the court. */
 get hasRival():boolean{return Boolean(this.step?.rival);}
 /** The lesson opponent comes to the net freely but backs away slowly, so the rear court stays open. */
 pace(i:PlayerIntent):PlayerIntent{
  if(i.moveY<0){i.moveX*=config.academy.rivalRetreat;i.moveY*=config.academy.rivalRetreat;i.sprint=false;}
  return i;
 }
 /** The shuttle or route being played now; a chained attempt moves through several. */
 get step():LessonStep|null{return this.live;}
 /** Finished shuttles, waypoints or answers of the live attempt. */
 get part():number{return this.run.part;}
 /** Lesson that samples, practice and official attempts refer to. */
 get lesson():number{return this.current;}
 /** The learner's service court while a serve lesson is live. */
 get serveCourt():'right'|'left'|null{return this.step?.service??null;}
 /** Switch lesson; an unfinished attempt and its late events cannot count anywhere. */
 select(lesson:number):void{
  if(!LESSONS.some(l=>l.id===lesson))throw new RangeError('Unknown lesson '+lesson);
  this.reset();this.run.select(lesson);this.current=lesson;this.tries=0;this.fixed=[];this.lastNote='';
 }
 /** Official progress belongs to one profile; switching profile starts a clean run. */
 syncOwner():void{
  const owner=this.host.profileId();
  if(owner===this.owner)return;
  this.owner=owner;this.run.clear();
  const stars=this.host.stars();
  this.select(LESSONS.find(l=>!((stars[l.id]??0)>=1))?.id??LESSONS.length);
 }
 resetOfficial():void{this.run.resetOfficial();this.fixed=[];this.lastNote='';}

 /** Drop unfinished work when the player leaves for a menu that ends the session. */
 abandon():void{
  this.movement?.engine.abort();this.movement=null;
  if(this.kind){this.run.abort();this.kind=null;this.live=null;this.tutorial=null;this.host.events.tagAcademyAttempt(null);}
 }
 /** Lesson markers only show on a live court, and come back when it does. */
 setCourtVisible(visible:boolean):void{
  this.draw(visible?this.marks:NO_MARKS);if(!visible)this.status.hidden=true;
 }
 /** Clear every lesson before a new match or drill starts. */
 reset():void{
  this.movement?.engine.abort();this.movement=null;
  this.run.abort();this.host.events.tagAcademyAttempt(null);this.kind=null;this.live=null;this.tutorial=null;
  this.clearMarkers();this.status.hidden=true;
 }
 /** Begin a tutorial or one Academy shuttle. */
 startAcademy(kind:AcademyKind):void{
  this.kind=kind;
  if(kind==='tutorial'){
   this.tutorial=new AcademyTutorial();this.mark({stand:TUTORIAL_STAND});
   return;
  }
  if(this.current===1){
   if(kind!=='sample'){this.kind=null;this.startMovement(kind==='practice');return;}
   this.mark({stand:FIRST_STAND,lit:FIRST_AIM});
   this.sampleTicks=ticks(2.5);return;
  }
  const faults=kind==='fix'?this.faults():[];
  if(kind==='fix'&&!faults.length){this.kind=null;throw new Error('No finished run with mistakes to replay');}
  if(kind==='fix'&&this.fixed.length>=faults.length)this.fixed=[];
  const step=lessonStep(this.current,kind==='official'?this.run.snapshot().results.length:kind==='fix'?faults[this.fixed.length].index:this.tries++);
  if(kind==='official'&&!this.run.snapshot().results.length)this.host.beginOfficial?.(this.current);
  const id=this.run.begin({mode:kind==='fix'?'practice':kind,owner:'near',goal:step,ticks:ticks(kind==='sample'?SAMPLE_SECONDS:
   step.route?config.academy.routeSeconds:step.feed?READY_SECONDS+RALLY_SECONDS:SERVE_SECONDS)});
  this.host.events.tagAcademyAttempt(id);
  if(step.rival)this.host.prepareRival(step.rival);
  this.advice=kind==='fix'?correction(step,faults[this.fixed.length].result):'';this.queue=[...step.chain??[]];this.present(step);
 }
 /** Show one shuttle of the attempt and load the launcher or the serve for it. */
 private present(step:LessonStep):void{
  this.live=step;this.answered=false;this.pass.distance=Infinity;this.markStep(step);this.demoTicks=0;
  this.sampleTicks=ticks(SAMPLE_SECONDS);
  this.feedIn=step.feed?ticks(READY_SECONDS):0;
  if(step.feed)this.host.shuttle.hold(new THREE.Vector3().copy(step.feed.from));
  else if(step.service)this.host.prepareServe(step.service);
 }
 startMovement(practice=false):void{
  if(!practice)this.host.beginOfficial?.(1);
  this.movement={practice,owner:this.host.profileId(),engine:new MovementLesson(),trial:0,wait:0,message:''};
  this.nextMovementTrial();
 }
 /** Leave a live attempt without grading it. */
 leaveAcademy():void{this.run.abort();this.finishAcademy('Đã rời lượt, không tính.');}

 onHit(e:GameEventMap['shuttleHit']):void{
  if(e.academyAttemptId!==undefined){
   if(e.owner==='far'&&this.hasRival){this.run.returned(e.academyAttemptId);this.answered=true;this.demoTicks=0;this.pass.distance=Infinity;this.sampleTicks=ticks(SAMPLE_SECONDS);if(this.step)this.markStep(this.step);}
   else this.run.contact({attemptId:e.academyAttemptId,owner:e.owner,shot:e.shot,position:e.pos,errorMs:e.errorMs,
    grounded:this.host.learner.y<=0,saving:this.host.saving(),speedKmh:e.speed*3.6,rivalDepth:Math.abs(this.host.rival.z)});
  }
  if(this.tutorial?.step==='return'&&e.owner==='near'&&e.shot!=='serveLong'&&e.shot!=='serveShort'){
   this.tutorial.confirm('return');this.finishAcademy('Hướng dẫn hoàn tất. Bạn có thể vào trận đầu.');
  }
 }
 onMiss(e:GameEventMap['swingMissed'],face:THREE.Vector3|undefined):void{
  if(e.academyAttemptId===undefined||!face)return;
  const {shuttle,learner}=this.host,cork=shuttle.state.pos;
  const landing=shuttle.inPlay?predictLanding(shuttle.state,config.shuttle)?.pos:cork;
  // Standing where the shuttle comes down, only the moment was wrong.
  if(landing&&Math.hypot(landing.x-learner.x,landing.z-learner.z)<=config.swing.receiveLandingRadius)
   this.run.missed(e.academyAttemptId,e.owner,shuttle.inPlay&&cork.y>face.y?'early':'late');
  else if(face.distanceTo(cork)>config.swing.hitRadius)this.run.missed(e.academyAttemptId,e.owner,'out-of-reach',(landing??cork).x<learner.x?'left':'right');
 }
 /** Grade a tagged attempt from its landing. */
 onAttemptLanded(e:GameEventMap['shuttleLanded']):void{
  if(e.academyAttemptId===undefined)return;
  const part=this.run.part,result=this.run.landed(e.academyAttemptId,e.lastHitter,e.pos);
  if(result)this.graded(result);
  else if(this.queue.length&&(this.run.part>part||this.kind==='sample'&&e.lastHitter==='near'))this.present(this.queue.shift()!);
 }
 /** Advance the tutorial from its serve. */
 onTutorialLanded(e:GameEventMap['shuttleLanded']):void{
  if(this.tutorial?.step==='serve'&&e.lastHitter==='near'&&inBox(e.pos.x,e.pos.z,this.host.receiverBox(),config.shuttle.corkRadius)){
   this.tutorial.confirm('serve');this.host.setTrainingMode('free');
   this.feedLearner();
  }
 }

 /** Advance the Academy by one fixed tick. */
 stepAcademy():void{
  const kind=this.kind;if(!kind)return;
  const feed=this.step?.feed;
  if(feed&&this.feedIn>0&&--this.feedIn===0)new Feeder(this.host.shuttle).feed(feed.kind,new THREE.Vector3(feed.x,0,feed.z),feed.from);
  const {learner,aim}=this.host,touch=this.host.usesTouch(),t=this.tutorial;
  let text='';
  const {shuttle}=this.host,{x,y,z}=shuttle.state.pos,distance=Math.hypot(x-learner.x,z-learner.z);
  if(shuttle.inPlay&&shuttle.lastHitter==='far'&&z>0&&y<config.academy.reachHeight&&distance<this.pass.distance)this.pass={distance,x:x-learner.x};
  if(this.step?.route){
   const part=this.run.part,result=this.run.moved(learner);
   if(result&&kind!=='sample'){this.graded(result);return;}
   if(result){this.endSample();return;}
   if(this.run.part>part)this.markStep(this.step);
  }
  if(t){
   if(t.step==='move'&&within(learner,TUTORIAL_STAND)){
    t.confirm('move');this.mark({lit:TUTORIAL_AIM});
   }
   if(t.step==='aim'&&within(aim,TUTORIAL_AIM)){
    t.confirm('aim');this.clearMarkers();this.host.setTrainingMode('serve');this.host.resetPracticeServe();
   }
   // A shuttle that hits the learner never lands, so watch the flight itself.
   if(t.step==='return'&&!shuttle.inPlay&&!shuttle.held)this.feedLearner();
   if(t.step==='move')text=touch?'Kéo cần di chuyển để vào vòng vàng.':'Dùng W/A/S/D để vào vòng vàng.';
   else if(t.step==='aim')text=touch?this.byHand('Vuốt nửa phải màn hình để đưa vòng ngắm vào vòng xanh.'):'Rê chuột để đưa dấu ngắm vào vòng xanh.';
   else if(t.step==='serve')text=touch?this.byHand('Vuốt nửa phải màn hình để ngắm ô giao chéo sân rồi chạm Giao cầu.'):'Rê chuột ngắm ô giao chéo sân rồi bấm chuột trái.';
   else if(t.step==='return')text=touch?'Đứng đón cầu rồi chạm nút Đánh.':'Đón cầu rồi bấm chuột phải hoặc trái.';
  }else if(kind==='sample'){
   text='Mẫu đường cầu · không tính lượt.';
   if(this.step)text='Mẫu · '+this.hint(this.step);
   if(--this.sampleTicks<=0||this.shuttleDead()){this.endSample();return;}
  }else{
   const result=this.run.advance()??(this.shuttleDead()?this.run.expire(this.passedSide()):null);
   if(result){this.graded(result);return;}
   if(this.step)text=(this.advice?this.advice+' ':'')+(this.step.route?['Tới góc thứ nhất','Về vòng giữa','Tới góc thứ hai'][this.run.part]+' · ':'')+this.hint(this.step);
  }
  this.say(text);
 }
 /** Advance the movement lesson by one fixed tick. */
 stepMovement():void{
  const lesson=this.movement;if(!lesson)return;
  const before=lesson.engine.snapshot();
  if(!before.finished){
   if(lesson.wait>0){
    if(--lesson.wait===0)this.nextMovementTrial();
   }else{
    const result=lesson.engine.step(lesson.trial,this.host.learner,this.host.aim);
    if(result){
     const after=lesson.engine.snapshot();
     lesson.message=result.outcome==='success'?'Đạt':result.outcome==='wrong-aim'?'Ngắm sai vùng':'Đến trễ';
     if(lesson.practice){this.movement=null;this.finishAcademy('Làm thử · '+lesson.message+', không tính lượt.');return;}
     if(after.finished){
      const sessionOnly=this.host.recordLesson(lesson.owner,1,lesson.engine);
      lesson.message='Hoàn thành '+after.correct+'/10 · '+after.stars+' sao'+(sessionOnly?' · Chỉ dùng trong phiên này':'');
      this.clearMarkers();
     }else lesson.wait=ticks(.5);
    }
   }
  }
  const left=lesson.engine.snapshot().remainingTicks;
  const prompt=(lesson.practice?'Làm thử':'Lượt '+lesson.trial+'/10')+' · '+(this.host.usesTouch()
   ?this.byHand('Kéo cần di chuyển vào vòng vàng, vuốt nửa phải màn hình để ngắm vòng xanh'):'Dùng W/A/S/D vào vòng vàng, rê chuột ngắm vòng xanh')+' · '+((left??0)*config.physics.fixedDt).toFixed(1)+' giây';
  this.say(left===null?lesson.message:prompt);
 }

 private nextMovementTrial():void{
  const lesson=this.movement;if(!lesson)return;
  const sign=lesson.trial%2===0?1:-1;
  const stand={...FIRST_STAND,x:sign*FIRST_STAND.x},aim={...FIRST_AIM,x:sign*FIRST_AIM.x};
  lesson.trial=lesson.engine.begin({stand,aim,deadlineTicks:ticks(3)});
  this.mark({stand,lit:aim});
 }
 private finishAcademy(note:string):void{
  this.kind=null;this.live=null;this.tutorial=null;this.host.events.tagAcademyAttempt(null);
  this.clearMarkers();this.status.hidden=true;
  this.lastNote=note;this.host.showAcademy();
 }
 private endSample():void{this.run.abort();this.finishAcademy('Đã xem mẫu, không tính lượt.');}
 private feedLearner():void{
  const {learner,shuttle}=this.host;
  new Feeder(shuttle).feed('lift',new THREE.Vector3(learner.x+.35,0,learner.z-.45));
 }
 private clearMarkers():void{this.mark(NO_MARKS);}
 private mark(marks:Marks):void{this.marks=marks;this.draw(marks);}
 private draw({stand,lit,next}:Marks):void{
  const ring=(marker:ImpactMarker,c?:Circle|null)=>marker.update(c?new THREE.Vector3(c.x,0,c.z):null,c?.radius);
  ring(this.stand,stand);ring(this.target,next);this.zone.show(lit??null);
 }
 private markStep(step:LessonStep):void{
  if(step.route){
   this.mark({stand:step.route[this.run.part],next:step.route[this.run.part+1]});return;
  }
  // The rear court only matters once the opponent has been pulled up; until then show where to drop.
  const pulling=Boolean(step.finish)&&!this.answered;
  this.mark({stand:step.feed?{...step.stand,radius:STAND_RADIUS}:null,lit:pulling?{...step.aim,radius:DROP_RADIUS}:step.zone});
 }
 private hint(step:LessonStep):string{const s=this.answered&&step.finish||step;return this.host.usesTouch()?this.byHand(s.touch):s.pc;}
 private byHand(hint:string):string{return forHand(hint,Boolean(this.host.leftHanded?.()));}
 private passedSide():'left'|'right'|null{
  const {distance,x}=this.pass;
  return distance===Infinity||distance<=config.academy.standingReach?null:x<0?'left':'right';
 }
 /** The flight ended (floor, body or hall) and its landing event was already offered for grading. */
 private shuttleDead():boolean{
  const {shuttle}=this.host;return this.step!==null&&!this.step.route&&!shuttle.inPlay&&!shuttle.held;
 }
 /** Report a settled attempt and store the stars once ten official attempts are in. */
 private graded(result:AttemptResult):void{
  const official=this.kind==='official',s=this.run.snapshot();
  let note=official?'Lượt đã chấm.':'Làm thử, không tính lượt.';
  if(this.kind==='fix'){
   this.fixed.push(result);
   note='Sửa lỗi '+this.fixed.length+'/'+this.faults().length+', không tính lượt.';
  }
  if(official&&s.finished){
   const sessionOnly=this.host.recordLesson(this.host.profileId(),this.current,this.run);
   note='Hoàn thành bài '+this.current+(!s.nextUnlocked?'':this.current<LESSONS.length?' · Đã mở bài '+(this.current+1):' · Đã hết lộ trình '+LESSONS.length+' bài')+
    (sessionOnly?' · Chỉ dùng trong phiên này':'');
  }
  this.finishAcademy(note);
 }
 /** Scripted input for a sample: the learner's own figure walks to the shuttle and plays the stroke. */
 demo(out:PlayerIntent):PlayerIntent|null{
  if(this.kind!=='sample')return null;
  const {learner,shuttle}=this.host,step=this.step,play=this.answered&&step?.finish||step;
  // After the opponent's answer the shuttle can come down anywhere: stand just behind and left of it.
  const landing=this.answered?predictLanding(shuttle.state,config.shuttle)?.pos:undefined;
  const stand=landing?{x:landing.x-.35,z:landing.z+.45}:step?.route?.[this.run.part]??step?.stand??{x:.8,z:3},aim=play?.aim??{x:-1.3,z:-4.15};
  const dx=stand.x-learner.x,dz=stand.z-learner.z,far=Math.hypot(dx,dz),speed=Math.min(1,far*4)/Math.max(far,1e-6);
  const walk=far>.05&&!step?.service;
  const button=step?.route?undefined:play?.stroke.button,ready=step?.service?shuttle.held:
   button==='save'?shuttle.inPlay&&shuttle.state.pos.z>0:far<=.2&&shuttle.state.vel.y<0;
  if(button&&(this.demoTicks||ready))this.demoTicks++;
  const press=this.demoTicks===(step?.service?ticks(1):1),release=this.demoTicks===ticks(.2);
  Object.assign(out,{moveX:walk?dx*speed:0,moveY:walk?-dz*speed:0,sprint:false,jumpPressed:press&&Boolean(play?.stroke.jump),lungePressed:press&&button==='save',
   powerPressed:press&&button==='power',powerHeld:false,powerReleased:release&&button==='power',
   softPressed:press&&button==='soft',softHeld:false,softReleased:release&&button==='soft',
   smashPressed:press&&button==='smash',backHeld:Boolean(play?.stroke.back),facingYaw:0,cancel:false});
  delete out.autoStroke;delete out.preferredShot;
  out.aim.set(aim.x,0,aim.z);
  return out;
 }
 private say(text:string):void{
  if(!this.host.usesTouch())text=this.host.reword?.(text)??text;
  this.status.hidden=false;if(this.status.textContent!==text)this.status.textContent=text;
 }
}

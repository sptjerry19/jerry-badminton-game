import type {Grade,Side} from '../game/types';
import type {TrainingStats} from '../training/TrainingStats';
import {Vector3,type Camera} from 'three';
type Call='in'|'out'|'net'|'body'|'serveFault'|'outOfHall'|'wrongReceiver'|'doubleTouch';
/** Format player timing for the HUD. */
export function formatGrade(grade:Grade,ms:number):string{
 return grade==='perfect'?'HOÀN HẢO':grade==='good'?'TỐT':`${ms<0?'SỚM':'MUỘN'} ${Math.round(Math.abs(ms))}ms`;
}
/** Format a missed swing. */
export function formatMiss():string{return 'TRƯỢT';}
/** Format the referee call. */
export function formatCall(call:Call):string{return {in:'TRONG!',out:'NGOÀI',net:'CHẠM LƯỚI',body:'CHẠM NGƯỜI',serveFault:'GIAO HỎNG',outOfHall:'NGOÀI',wrongReceiver:'SAI NGƯỜI ĐỠ GIAO',doubleTouch:'HAI LẦN CHẠM'}[call];}
/** Convert meters per second for display. */
export function formatSpeed(mps:number):string{return `${Math.round(mps*3.6)} km/h`;}
/** Browsers only click for the first finger; let a second one press too while the joystick is held. */
export function clickAnyFinger(b:HTMLButtonElement):void{b.addEventListener('pointerup',e=>{if(e.pointerType==='touch'&&!e.isPrimary)b.click();});}
type TimingAction='soft'|'power'|'leftClick'|'rightRelease'|'smash';
export function timingPrompt(seconds:number,button:TimingAction):string{
 return button==='smash'&&seconds>=-.05?'Bấm E để đập':seconds>0.04?'Chuẩn bị':seconds< -0.05?'Muộn':button==='soft'?'Bấm chuột phải':button==='leftClick'?'Bấm chuột trái':button==='rightRelease'?'Nhả chuột phải':'Nhả chuột trái';
}
export interface HUDState {points?:number;score:Record<Side,number>; labels?:Readonly<Record<Side,string>>; server:Side; stamina:number; flashT:number; training?:ReturnType<TrainingStats['snapshot']>; interval?:boolean; serveReady?:boolean; serveKind?:'short'|'long'; aimHeight?:-1|0|1;}
/** Live match and training indicators. */
export class HUD{
 readonly el=document.createElement('div');
 private readonly top=document.createElement('div');
 private readonly stamina=document.createElement('progress');
 private readonly staminaValue=document.createElement('b');
 private readonly toast=document.createElement('div');
 private readonly center=document.createElement('div');
 private readonly cue=document.createElement('div');
 private readonly cueText=document.createElement('span');
 private timer=0;
 private scoreKey='';
 private readonly prompts=document.createElement('aside');
 private readonly guide=document.createElement('div');
 private readonly start=new Vector3();
 private readonly end=new Vector3();
 readonly pause=document.createElement('button');
 private get touch(){return document.body.matches('.jb-touch,.touch-match');}
 constructor(parent:HTMLElement){
  this.el.className='jb-hud';this.top.className='jb-score';this.stamina.max=100;this.stamina.className='jb-stamina';
  this.toast.className='jb-toast';this.toast.setAttribute('aria-live','polite'); this.center.className='jb-crosshair';
  this.cue.className='jb-timing-cue';this.cue.hidden=true;this.cue.append(this.cueText);
  const energy=document.createElement('div'),label=document.createElement('span');
  energy.className='jb-energy';label.textContent='Thể lực';
  this.stamina.setAttribute('aria-label','Thể lực');
  energy.append(label,this.staminaValue,this.stamina);
  this.pause.className='jb-pause';this.pause.setAttribute('aria-label','Tạm dừng');this.pause.title='Tạm dừng (Esc)';clickAnyFinger(this.pause);
  this.prompts.className='jb-shortcuts';
  this.prompts.innerHTML='<span><kbd>WASD</kbd> Di chuyển</span><span><kbd>Q</kbd> Cứu cầu</span><span><kbd>Space</kbd> Nhảy</span><span><kbd>E</kbd> Đập</span><strong><svg><use href="/ui/controls.svg#mouse"/></svg> Đánh</strong>';
  this.guide.className='jb-guide';this.guide.hidden=true;
  this.guide.innerHTML='<svg width="100%" height="100%"><path stroke="white" fill="none" stroke-width="2" stroke-dasharray="4 7" stroke-linecap="round"/></svg><i></i>';
  this.el.append(this.pause,this.prompts,this.guide);
  this.el.append(this.top,energy,this.center,this.toast,this.cue);parent.append(this.el);
 }
 /** A screen-space aim guide, independent of the actual shuttle simulation. */
 aim(camera:Camera,from:Vector3,target:Vector3,visible:boolean):void{
  if(!visible){this.guide.hidden=true;return;}
  const a=this.start.copy(from).project(camera),b=this.end.copy(target).project(camera);
  this.guide.hidden=a.z>1||b.z>1||Math.abs(b.x)>1||Math.abs(b.y)>1;
  if(this.guide.hidden)return;
  const w=innerWidth/2,h=innerHeight/2;
  const x=(1+a.x)*w,y=(1-a.y)*h,u=(1+b.x)*w,v=(1-b.y)*h;
  const marker=this.guide.querySelector('i')!;
  marker.style.left=u+'px';marker.style.top=v+'px';
  this.guide.querySelector('path')!.setAttribute('d','M'+x+' '+y+'Q'+(x+u)/2+' '+(Math.min(y,v)-h*.35)+' '+u+' '+v);
 }
 /** Update the current display and advance the notification timer. */
 update(s:HUDState,dt=0):void{
  const height=s.aimHeight===1?'Bổng':s.aimHeight===-1?'Thấp':'';
  const names=[s.labels?.near??'Kai',s.labels?.far??'Mai'];
  const key=[...names,s.score.near,s.score.far,s.server,s.points,height].join('|');
  if(s.training){
   this.scoreKey='';
   this.top.classList.add('training');
   const msg='Trúng '+s.training.hits+'　Trượt '+s.training.misses+'　Đích '+s.training.targetHits+'　'+s.training.fastestSmashKmh+' km/h　'+Math.round(s.training.avgTimingMs)+' ms '+height;
   if(this.top.textContent!==msg)this.top.textContent=msg;
  }else if(this.scoreKey!==key){
   this.scoreKey=key;
   this.top.classList.remove('training');
   this.top.innerHTML='<span></span><strong></strong><i></i><strong></strong><span></span><small></small>';
   const cells=this.top.children;
   cells[0].textContent=names[0];cells[4].textContent=names[1];
   cells[1].textContent=String(s.score.near);cells[3].textContent=String(s.score.far);
   cells[s.server==='near'?0:4].classList.add('server');
   cells[5].textContent=(s.points??21)+' điểm'+(height?' · '+height:'');
  }
  this.stamina.value=s.stamina;this.stamina.classList.toggle('jb-flash',s.flashT>0);
  const value=Math.round(this.stamina.value)+' / 100';
  if(this.staminaValue.textContent!==value)this.staminaValue.textContent=value;
  this.timer=Math.max(0,this.timer-dt);
  if(s.interval)this.hint('Nghỉ giữa ván');
  else if(s.serveReady&&this.timer===0)this.hint((s.serveKind==='short'?'Giao thấp trái tay':'Giao cao thuận tay')+(this.touch?' · Chạm Giao cầu':' · Bấm chuột trái'));
  else if(this.timer===0)this.hint('');
 }
 /** Display the predicted timing; a missing window never prompts a swing. */
 updateTiming(data:{countdownSeconds:number;progress:number}|null,button:TimingAction,buffered=false,inReceiveZone=false):void{
  this.cue.hidden=!data&&!buffered&&!inReceiveZone;if(this.cue.hidden)return;
  const t=data?.countdownSeconds??1;
  this.cue.dataset.stage=t>0.04?'wait':t< -0.05?'late':'now';
  this.cueText.textContent=buffered?'Đã nhận lệnh':!data&&inReceiveZone?'Đã vào vùng · chờ cầu vào tầm':this.touch?(t>0.04?'Chuẩn bị':t<-.05?'Muộn':button==='smash'?'Đập':'Đánh'):timingPrompt(t,button);
  this.cue.style.setProperty('--jb-cue-scale',String(1+1.15*(1-(data?.progress??0))));
 }
 /** Announce one hit. */ notifyHit(grade:Grade,ms:number,speed:number):void{this.showNotice(`${formatGrade(grade,ms)} · ${formatSpeed(speed)}`);}
 /** Announce one call. */ notifyCall(call:Call):void{this.showNotice(formatCall(call));}
 /** Announce one miss. */ notifyMiss():void{this.showNotice(formatMiss());}
 /** Set visibility. */ show():void{this.el.hidden=false;}
 /** Hide overlay. */ hide():void{this.el.hidden=true;}
 /** Called every frame; an unchanged live region must not be announced again. */
 private hint(s:string):void{if(this.toast.textContent!==s)this.toast.textContent=s;}
 private showNotice(s:string):void{this.toast.textContent=s;this.timer=1.2;}
}

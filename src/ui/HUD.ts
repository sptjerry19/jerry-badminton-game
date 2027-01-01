import {netConfig} from '../net/NetConfig';
import type {Grade,Side} from '../game/types';
import type {TrainingStats} from '../training/TrainingStats';
import {padText,type PadLabels} from './padLabels';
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
/** Keys and strokes of move assist (C09), light stroke first. */
export const assistPrompts=(pad:PadLabels|null):[string,string][]=>[[pad?.lt??'Chuột phải','Bỏ nhỏ'],[pad?.rt??'Chuột trái','Phông']];
/** How to serve with move assist. */
export const assistServeHint=(pad:PadLabels|null,touch:boolean):string=>touch?'Vuốt nhẹ giao ngắn · Vuốt mạnh giao dài'
 :`${pad?.lt??'Chuột phải'} giao ngắn · ${pad?.rt??'Chuột trái'} giao dài`;
const SERVE_LIMIT_S=netConfig.server.serveLimitTicks/netConfig.tickRate;
export interface HUDState {points?:number;score:Record<Side,number>; labels?:Readonly<Record<Side,string>>; server:Side; stamina:number; flashT:number; training?:ReturnType<TrainingStats['snapshot']>; interval?:boolean; serveReady?:boolean; serveKind?:'short'|'long'; aimHeight?:-1|0|1;
 /** Online only: round trip, null while unknown. */ pingMs?:number|null;}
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
 readonly pause=document.createElement('button');
 /** Switches between the high camera and the one behind the player. */
 readonly view=document.createElement('button');
 /** Asks for the click that gives the mouse to the game. */
 readonly lock=document.createElement('button');
 private readonly net=document.createElement('div');
 /** Controller in use; its buttons take the place of keys, mouse and touch in every hint. */
 private pad:PadLabels|null=null;
 private assist=false;
 private get touch(){return !this.pad&&document.body.matches('.jb-touch,.touch-match');}
 constructor(parent:HTMLElement){
  this.el.className='jb-hud';this.top.className='jb-score';this.stamina.max=100;this.stamina.className='jb-stamina';
  this.toast.className='jb-toast';this.toast.setAttribute('aria-live','polite'); this.center.className='jb-crosshair';
  this.cue.className='jb-timing-cue';this.cue.hidden=true;this.cue.append(this.cueText);
  const energy=document.createElement('div'),label=document.createElement('span');
  energy.className='jb-energy';label.textContent='Thể lực';
  this.stamina.setAttribute('aria-label','Thể lực');
  energy.append(label,this.staminaValue,this.stamina);
  this.pause.className='jb-pause';this.pause.setAttribute('aria-label','Tạm dừng');this.pause.title='Tạm dừng (Esc)';clickAnyFinger(this.pause);
  this.view.type='button';this.view.className='jb-view';this.view.setAttribute('aria-label','Đổi góc nhìn');clickAnyFinger(this.view);
  this.view.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg><kbd></kbd>';
  this.prompts.className='jb-shortcuts';
  this.setPad(null);
  this.lock.type='button';this.lock.className='jb-lock';this.lock.textContent='Bấm để điều khiển chuột';this.lock.hidden=true;
  this.net.className='jb-net';this.net.hidden=true;
  this.el.append(this.pause,this.view,this.prompts,this.lock,this.net);
  this.el.append(this.top,energy,this.center,this.toast,this.cue);parent.append(this.el);
 }
 /** Show the buttons of the controller in use, or those of keyboard and mouse. */
 setPad(labels:PadLabels|null):void{
  this.pad=labels;
  if(this.assist)this.prompts.innerHTML=assistPrompts(labels).map(([key,does])=>`<strong><kbd>${key}</kbd> ${does}</strong>`).join('');
  else{
  const keys=labels?[['LS','Di chuyển'],['RS','Ngắm'],[labels.b,'Cứu cầu'],[labels.a,'Nhảy'],[labels.x,'Đập']]:[['WASD','Di chuyển'],['Q','Cứu cầu'],['Space','Nhảy'],['E','Đập']];
  this.prompts.innerHTML=keys.map(([key,does])=>`<span><kbd>${key}</kbd> ${does}</span>`).join('')
   +(labels?`<strong><kbd>${labels.rt}</kbd> Đánh trên</strong><strong><kbd>${labels.lt}</kbd> Đánh dưới</strong>`
    :'<strong><svg><use href="'+import.meta.env.BASE_URL+'ui/controls.svg#mouse"/></svg> Đánh</strong>');
  }
  this.pause.title=labels?`Tạm dừng (${labels.start})`:'Tạm dừng (Esc)';
  const key=labels?.y??'V';this.view.title=`Đổi góc nhìn (${key})`;this.view.lastElementChild!.textContent=key;
 }
 /** Move assist is running: only its two strokes are named, and `body.jb-assist` lays the screen out for it. */
 setAssist(on:boolean):void{
  if(on===this.assist)return;
  this.assist=on;document.body.classList.toggle('jb-assist',on);this.setPad(this.pad);
 }
 /** Lay the HUD out for the high camera, with the timing cue at `player` in normalised screen coordinates; null for the other views. */
 setHigh(player:{readonly x:number;readonly y:number}|null):void{
  this.el.classList.toggle('jb-high',player!==null);
  this.cue.style.left=player?`${50+50*player.x}%`:'';this.cue.style.top=player?`${50-50*player.y}%`:'';
 }
 private words(hint:string):string{return this.pad?padText(hint,this.pad):hint;}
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
  this.net.hidden=s.pingMs===undefined;
  if(s.pingMs!==undefined){
   const text=s.pingMs===null?'… ms':Math.max(0,Math.round(s.pingMs))+' ms',level=s.pingMs===null?'':s.pingMs<90?'good':s.pingMs<180?'fair':'poor';
   if(this.net.textContent!==text){this.net.textContent=text;this.net.setAttribute('aria-label','Độ trễ mạng '+text);}
   if(this.net.dataset.level!==level)this.net.dataset.level=level;
  }
  this.stamina.value=s.stamina;this.stamina.classList.toggle('jb-flash',s.flashT>0);
  const value=Math.round(this.stamina.value)+' / 100';
  if(this.staminaValue.textContent!==value)this.staminaValue.textContent=value;
  this.timer=Math.max(0,this.timer-dt);
  if(s.interval)this.hint('Nghỉ giữa ván');
  else if(s.serveReady&&this.timer===0)this.hint((this.assist?assistServeHint(this.pad,this.touch):(s.serveKind==='short'?'Giao thấp trái tay':'Giao cao thuận tay')+(this.touch?' · Chạm Giao cầu':this.words(' · Bấm chuột trái')))+(s.pingMs===undefined?'':' · Quá '+SERVE_LIMIT_S+' giây máy sẽ giao hộ'));
  else if(this.timer===0)this.hint('');
 }
 /** Display the predicted timing; a missing window never prompts a swing. */
 updateTiming(data:{countdownSeconds:number;progress:number}|null,button:TimingAction,buffered=false,inReceiveZone=false):void{
  this.cue.hidden=!data&&!buffered&&!inReceiveZone;if(this.cue.hidden)return;
  const t=data?.countdownSeconds??1;
  this.cue.dataset.stage=t>0.04?'wait':t< -0.05?'late':'now';
  this.cueText.textContent=buffered?'Đã nhận lệnh':!data&&inReceiveZone?'Đã vào vùng · chờ cầu vào tầm':this.touch?(t>0.04?'Chuẩn bị':t<-.05?'Muộn':button==='smash'?'Đập':'Đánh'):this.words(timingPrompt(t,button));
  this.cue.style.setProperty('--jb-cue-scale',String(1+1.15*(1-(data?.progress??0))));
 }
 /** Announce one hit. */ notifyHit(grade:Grade,ms:number,speed:number):void{this.showNotice(`${formatGrade(grade,ms)} · ${formatSpeed(speed)}`);}
 /** Announce one call. */ notifyCall(call:Call):void{this.showNotice(formatCall(call));}
 /** Announce one miss. */ notifyMiss():void{this.showNotice(formatMiss());}
 /** Name the assisted stroke just ordered. */ notifyOrder(text:string):void{this.showNotice(text);}
 /** Tell something about the whole match at its start. */ announce(text:string):void{this.showNotice(text);this.timer=3;}
 /** Set visibility. */ show():void{this.el.hidden=false;}
 /** Hide overlay. */ hide():void{this.el.hidden=true;}
 /** Called every frame; an unchanged live region must not be announced again. */
 private hint(s:string):void{if(this.toast.textContent!==s)this.toast.textContent=s;}
 /** Drop the last stroke's message, so a new match opens without the previous one's. */ clearNotice():void{this.toast.textContent='';this.timer=0;}
 private showNotice(s:string):void{this.toast.textContent=s;this.timer=1.2;}
}

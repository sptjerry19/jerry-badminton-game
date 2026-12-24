import {TEAM_CALL_LABELS,type TeamCall} from '../ai/DoublesTactics';
import {clickAnyFinger} from './HUD';
import './doubles.css';

const CALLS=Object.keys(TEAM_CALL_LABELS) as TeamCall[];
/** Doubles calls: keys 1–3, or taps on a touch screen, plus who should take the shuttle now. */
export class TeamCalls{
 private readonly el=document.createElement('div');
 private readonly status=document.createElement('output');
 constructor(parent:HTMLElement,private readonly send:(call:TeamCall)=>boolean){
  this.el.className='jb-calls';this.el.hidden=true;
  CALLS.forEach((call,i)=>{
   const b=document.createElement('button');b.type='button';
   b.innerHTML=`<kbd>${i+1}</kbd> ${TEAM_CALL_LABELS[call]}`;
   b.onclick=()=>this.call(call);clickAnyFinger(b);
   this.el.append(b);
  });
  this.el.append(this.status);parent.append(this.el);
 }
 /** Handle a key press; false when it is not a call key. */
 key(code:string):boolean{
  const call=CALLS[['Digit1','Digit2','Digit3'].indexOf(code)];
  if(call)this.call(call);
  return Boolean(call);
 }
 /** Show the bar in doubles only, with the player who should take the incoming shuttle. */
 update(visible:boolean,taker:'self'|'partner'|null):void{
  this.el.hidden=!visible;
  const text=taker==='self'?'Bạn đón':taker==='partner'?'Đồng đội đón':'';
  if(this.status.value!==text)this.status.value=text;
  if(!visible)this.mark(null);
 }
 /** Highlight the call in force, or none. */
 mark(call:TeamCall|null):void{
  CALLS.forEach((c,i)=>this.el.children[i]!.setAttribute('aria-pressed',String(c===call)));
 }
 private call(call:TeamCall):void{if(this.send(call))this.mark(call);}
}

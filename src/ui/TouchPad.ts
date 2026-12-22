import {TouchInput,type TouchFrame,type TouchRole} from '../core/TouchInput';
import {config} from '../game/GameConfig';

/** Mobile controls use the same fixed-tick intent and court aim as the touch lab. */
export class TouchPad{
 readonly input=new TouchInput();
 private readonly root=document.createElement('div');
 private readonly nub=document.createElement('i');
 private readonly hint=document.createElement('output');
 private readonly contacts=new Map<number,{x:number;y:number;role:TouchRole}>();
 private readonly events=new AbortController();
 private phase='';
 constructor(parent:HTMLElement,frame:()=>TouchFrame,pause:()=>void){
  document.body.classList.add('jb-touch');
  this.root.className='jb-pad';
  parent.append(this.root);
  const controls=[['move','Di chuyển',''],['save','Cứu cầu','save'],['jump','Nhảy','jump'],['smash','Đập','smash'],['hit','Đánh','racket'],['serve','Giao cầu','bird'],['aim','Ngắm giao cầu','']] as const;
  for(const [role,label,art] of controls){
   const el=document.createElement('button');el.dataset.role=role;
   el.setAttribute('aria-label',label);
   if(art)el.innerHTML='<svg><use href="/ui/controls.svg#'+art+'"/></svg>'+label;
   if(role==='move')el.append(this.nub);
   this.root.append(el);
   el.onpointerdown=e=>{
    this.input.sync(frame());
    if(!this.input.pointerDown(e.pointerId,role,e.clientX,e.clientY,{left:0,top:0,width:innerWidth,height:innerHeight}))return;
    el.setPointerCapture(e.pointerId);
    this.contacts.set(e.pointerId,{x:e.clientX,y:e.clientY,role});
    e.preventDefault();
   };
   const move=(e:PointerEvent)=>{
    const c=this.contacts.get(e.pointerId);if(!c)return;
    this.input.pointerMove(e.pointerId,e.clientX,e.clientY);
    if(role==='move'){
     const dx=e.clientX-c.x,dy=e.clientY-c.y;
     const scale=Math.min(1,el.clientWidth*.3/Math.max(1,Math.hypot(dx,dy)));
     const sign=document.body.classList.contains('jb-left')?-1:1;
     this.nub.style.transform='translate('+sign*dx*scale+'px,'+dy*scale+'px)';
    }
   };
   const end=(e:PointerEvent)=>{
    if(!this.contacts.delete(e.pointerId))return;
    if(e.type==='pointerup')this.input.pointerUp(e.pointerId);
    else this.input.pointerCancel(e.pointerId);
    if(role==='move')this.nub.style.transform='';
   };
   el.onpointermove=move;el.onpointerup=e=>{move(e);end(e);};
   el.onpointercancel=el.onlostpointercapture=end;
  }
  this.root.append(this.hint);
  const interrupt=()=>{this.reset();pause();};
  window.addEventListener('blur',interrupt,{signal:this.events.signal});
  matchMedia('(orientation: portrait)').addEventListener('change',interrupt,{signal:this.events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();},{signal:this.events.signal});
 }
 update(frame:TouchFrame){
  if(frame.phase!==this.phase){
   this.root.dataset.phase=this.phase=frame.phase;
   if(this.phase==='inactive')this.reset();
  }
  const aiming=this.phase==='rally'&&[...this.contacts.values()].some(c=>c.role==='hit');
  this.hint.hidden=!aiming;
  if(aiming){
   const depth=Math.abs(frame.courtAim.z);
   const label=(depth<=config.swing.netShotMaxDist?'Bỏ nhỏ':'Đánh')+' · '+depth.toFixed(1).replace('.',',')+' m';
   if(this.hint.value!==label)this.hint.value=label;
  }
 }
 reset(){this.contacts.clear();this.nub.style.transform='';this.input.clear();}
 dispose(){this.events.abort();this.root.remove();document.body.classList.remove('jb-touch');}
}

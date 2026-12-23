import {TouchInput,type TouchFrame,type TouchRole} from '../core/TouchInput';
import {config} from '../game/GameConfig';
import {menuButton} from './MainMenu';
import {clickAnyFinger} from './HUD';

/** Practice buttons and the keyboard command each one stands for. */
export const practiceCommands=[['Digit1','Đập','smash'],['Digit2','Phòng thủ','defense'],['Digit3','Bỏ nhỏ','net'],['Digit4','Giao','serve'],['Digit5','Tự do','free'],
 ['KeyT','Bắn cầu'],['KeyB','Tự bắn'],['KeyR','Đặt lại']] as const;

/** Mobile controls use the same fixed-tick intent and court aim as the touch lab. */
export class TouchPad{
 readonly input=new TouchInput();
 private readonly root=document.createElement('div');
 private readonly stick=document.createElement('b');
 private readonly nub=document.createElement('i');
 private readonly contacts=new Map<number,{x:number;y:number;role:TouchRole}>();
 private readonly events=new AbortController();
 private phase='';
 private readonly drills=document.createElement('nav');
 private readonly rotate=document.createElement('p');
 private drillKey='';
 constructor(parent:HTMLElement,frame:()=>TouchFrame,pause:()=>void,practice:(code:string)=>void){
  document.body.classList.add('jb-touch');
  this.root.className='jb-pad';
  parent.append(this.root);
  const controls=[['move','Di chuyển',''],['save','Cứu cầu','save'],['jump','Nhảy','jump'],['smash','Đập','smash'],['hit','Đánh','racket'],['serve','Giao cầu','bird'],['aim','Xoay góc nhìn và ngắm','']] as const;
  for(const [role,label,art] of controls){
   const el=document.createElement('button');el.dataset.role=role;
   el.setAttribute('aria-label',label);
   if(art)el.innerHTML='<svg><use href="'+import.meta.env.BASE_URL+'ui/controls.svg#'+art+'"/></svg>'+label;
   if(role==='move'){this.stick.append(this.nub);el.append(this.stick);}
   this.root.append(el);
   el.onpointerdown=e=>{
    this.input.sync(frame());
    if(!this.input.pointerDown(e.pointerId,role,e.clientX,e.clientY,{left:0,top:0,width:innerWidth,height:innerHeight}))return;
    // The finger can already be gone; an untracked contact would hold the button down for good.
    try{el.setPointerCapture(e.pointerId);}catch{this.input.pointerCancel(e.pointerId);return;}
    this.contacts.set(e.pointerId,{x:e.clientX,y:e.clientY,role});
    if(role==='move'){
     // The stick comes to the thumb, wherever it lands in the movement area.
     const rest=this.stick.getBoundingClientRect(),dx=e.clientX-rest.left-rest.width/2,dy=e.clientY-rest.top-rest.height/2;
     this.stick.style.transform='translate('+this.mirror()*dx+'px,'+dy+'px)';
    }
    e.preventDefault();
   };
   const move=(e:PointerEvent)=>{
    const c=this.contacts.get(e.pointerId);if(!c)return;
    this.input.pointerMove(e.pointerId,e.clientX,e.clientY);
    if(role==='move'){
     const dx=e.clientX-c.x,dy=e.clientY-c.y;
     const scale=Math.min(1,this.stick.clientWidth*.3/Math.max(1,Math.hypot(dx,dy)));
     this.nub.style.transform='translate('+this.mirror()*dx*scale+'px,'+dy*scale+'px)';
    }
   };
   const end=(e:PointerEvent)=>{
    if(!this.contacts.delete(e.pointerId))return;
    if(e.type==='pointerup')this.input.pointerUp(e.pointerId);
    else this.input.pointerCancel(e.pointerId);
    if(role==='move')this.centre();
   };
   el.onpointermove=move;el.onpointerup=e=>{move(e);end(e);};
   el.onpointercancel=el.onlostpointercapture=end;
  }
  this.drills.className='jb-drills';this.drills.setAttribute('aria-label','Bài tập');this.drills.hidden=true;
  for(const [code,label] of practiceCommands){
   const b=menuButton(label,()=>practice(code));clickAnyFinger(b);this.drills.append(b);
  }
  this.rotate.className='jb-rotate';this.rotate.textContent='⟳ Xoay ngang điện thoại để chơi';
  parent.append(this.drills);parent.parentElement!.append(this.rotate);
  const interrupt=()=>{this.reset();pause();};
  window.addEventListener('blur',interrupt,{signal:this.events.signal});
  // Turning from one landscape side to the other never passes through portrait.
  window.addEventListener('orientationchange',interrupt,{signal:this.events.signal});
  matchMedia('(orientation: portrait)').addEventListener('change',interrupt,{signal:this.events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();},{signal:this.events.signal});
 }
 /** Refresh once per rendered frame; `practice` shows the drill buttons. */
 update(frame:TouchFrame,practice=false){
  const {mode,autoFeed}=config.training,drillKey=[practice,mode,autoFeed].join();
  if(drillKey!==this.drillKey){
   this.drillKey=drillKey;this.drills.hidden=!practice;
   practiceCommands.forEach(([code,label,drill],i)=>{
    const b=this.drills.children[i] as HTMLButtonElement;
    if(drill)b.setAttribute('aria-pressed',String(drill===mode));
    if(code==='KeyT')b.disabled=mode==='serve';
    if(code==='KeyB'){b.textContent=label+(autoFeed?': Bật':': Tắt');b.setAttribute('aria-pressed',String(autoFeed));}
   });
  }
  if(frame.phase!==this.phase){
   this.root.dataset.phase=this.phase=frame.phase;
   if(this.phase==='inactive')this.reset();
  }
 }
 /** The left-handed layout flips the whole pad, so screen offsets flip with it. */
 private mirror(){return document.body.classList.contains('jb-left')?-1:1;}
 private centre(){this.nub.style.transform=this.stick.style.transform='';}
 reset(){this.contacts.clear();this.centre();this.input.clear();}
 dispose(){this.events.abort();this.root.remove();this.drills.remove();this.rotate.remove();document.body.classList.remove('jb-touch');}
}

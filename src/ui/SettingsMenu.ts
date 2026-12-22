import './screens.css';
import {config} from '../game/GameConfig';
import {GuestProfileStore} from '../profile/GuestProfileStore';
import {GuestProfileSession} from '../profile/GuestProfileSession';
import {MenuPanel,menuButton} from './MainMenu';
export interface Settings{sensitivity:number;invertY:boolean;volume:number;showLanding:boolean|null;}
/** Read current settings, migrating a pre-profile save when present. */
export function readSettings():Settings{
 return {...new GuestProfileStore().open('default').profile.settings};
}
import {icon,topbar,account} from './Visuals';

export class SettingsMenu extends MenuPanel{
 readonly settings:Settings;
 private readonly refreshProfile:()=>void;
 constructor(parent:HTMLElement,back:()=>void,onChange:(s:Settings)=>void,profiles=new GuestProfileSession()){
  super(parent,'Cài đặt');
  this.el.classList.add('jb-config');
  this.content.innerHTML=topbar('Cài đặt',icon('gear'))+`<div class="jb-config-panel">
   <nav></nav><section>
   <label data-section="3">${icon('sound')} Âm lượng<input type="range" min="0" max="1" step=".01"><output></output></label>
   <label data-section="1">${icon('mouse')} Độ nhạy<input type="range" min=".0005" max=".008" step=".0001"><output></output></label>
   <label data-section="1"><b>↕</b> Đảo trục dọc<input type="checkbox" aria-label="Đảo trục dọc"></label>
   <div data-section="2"><b>◎</b> Điểm rơi<div class="jb-segment"></div></div>
   <div data-section="1"><b>☝︎</b> Tay thuận<div class="jb-segment"></div></div>
   <p role="status" hidden></p></section>
   <footer><button>⟳　Đặt lại</button><button class="jb-primary">✓　Xong</button></footer>
  </div>`;
  this.content.querySelector<HTMLElement>('.jb-return')!.onclick=back;
  const [v,s,i]=Array.from(this.content.querySelectorAll('input'));
  const [reset,done]=Array.from(this.content.querySelectorAll<HTMLButtonElement>('footer button'));
  done.onclick=back;
  const notice=this.content.querySelector('p')!;
  const nav=this.content.querySelector('nav')!;
  const tabs=['Chung','Điều khiển','Hình ảnh','Âm thanh'].map((title,index)=>{
   const b=menuButton(title,()=>{
    tabs.forEach(btn=>btn.setAttribute('aria-pressed',String(btn===b)));
    this.content.querySelectorAll<HTMLElement>('[data-section]').forEach(row=>row.hidden=index!==0&&Number(row.dataset.section)!==index);
   });
   b.innerHTML=icon((['gear','game','screen','sound'] as const)[index])+title;nav.append(b);return b;
  });
  tabs[0].click();
  let current=profiles.current(),left=false;
  const key=()=>'badminton.hand.'+current.profile.id;
  this.settings={...current.profile.settings};
  const segments=this.content.querySelectorAll('.jb-segment');
  const options=[null,true,false];
  const landing=['Theo chế độ','Hiện','Ẩn'].map((label,index)=>menuButton(label,()=>{
   this.settings.showLanding=options[index];save();
  }));
  const hands=['Trái','Phải'].map((label,index)=>menuButton(label,()=>{left=index===0;save();}));
  segments[0].append(...landing);segments[1].append(...hands);
  const refresh=()=>{
   document.body.classList.toggle('jb-left',left);
   account(this.content.querySelector('.jb-account')!,current.profile.name);
   notice.textContent=current.warning==='corrupt'?'Hồ sơ bị lỗi. Đang dùng cài đặt mặc định.':current.warning?'Chỉ lưu trong phiên này.':'';
   notice.hidden=!notice.textContent;
   s.value=String(this.settings.sensitivity);v.value=String(this.settings.volume);i.checked=this.settings.invertY;
   for(const input of [s,v]){
    const pct=Math.round(100*(+input.value-Number(input.min))/(Number(input.max)-Number(input.min)))+'%';
    input.style.setProperty('--pct',pct);input.nextElementSibling!.textContent=pct;
   }
   landing.forEach((b,j)=>b.setAttribute('aria-pressed',String(options[j]===this.settings.showLanding)));
   hands.forEach((b,j)=>b.setAttribute('aria-pressed',String(left===(j===0))));
   config.camera.sensitivity=this.settings.sensitivity;config.camera.invertY=this.settings.invertY;onChange(this.settings);
  };
  const save=()=>{
   current=profiles.settings({...this.settings});
   try{localStorage.setItem(key(),String(left));}catch{/* profile warning covers restricted storage */}
   refresh();
  };
  for(const input of [s,i,v])input.oninput=()=>{
   Object.assign(this.settings,{volume:+v.value,sensitivity:+s.value,invertY:i.checked});save();
  };
  reset.onclick=()=>{left=false;Object.assign(this.settings,{volume:.7,sensitivity:.0022,invertY:false,showLanding:null});save();};
  this.refreshProfile=()=>{
   current=profiles.current();Object.assign(this.settings,current.profile.settings);
   try{left=localStorage.getItem(key())==='true';}catch{left=false;}
   refresh();
  };
  this.refreshProfile();
 }
 reloadProfile():void{this.refreshProfile();}
}

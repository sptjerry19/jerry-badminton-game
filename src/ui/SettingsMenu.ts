import './screens.css';
import {config} from '../game/GameConfig';
import {GuestProfileStore,defaultSettings,type GuestProfile} from '../profile/GuestProfileStore';
import {GuestProfileSession} from '../profile/GuestProfileSession';
import {MenuPanel,menuButton} from './MainMenu';
export type Settings=GuestProfile['settings'];
/** Read current settings, migrating a pre-profile save when present. */
export function readSettings():Settings{
 return {...new GuestProfileStore().open('default').profile.settings};
}
import {icon,topbar,account} from './Visuals';
const slider=(key:string,min:number,max:number,step:number)=>`<input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}"><output></output>`;
const toggle=(key:string,label:string)=>`<input type="checkbox" data-key="${key}" aria-label="${label}">`;

export class SettingsMenu extends MenuPanel{
 readonly settings:Settings;
 private readonly refreshProfile:()=>void;
 constructor(parent:HTMLElement,back:()=>void,onChange:(s:Settings)=>void,profiles=new GuestProfileSession()){
  super(parent,'Cài đặt');
  this.el.classList.add('jb-config');
  this.content.innerHTML=topbar('Cài đặt',icon('gear'))+`<div class="jb-config-panel">
   <nav></nav><section>
   <label data-section="3">${icon('sound')} Âm lượng${slider('volume',0,1,.01)}</label>
   <label data-section="1">${icon('mouse')} Độ nhạy ngắm${slider('sensitivity',.0005,.008,.0001)}</label>
   <label data-section="1"><b>↕</b> Đảo trục dọc${toggle('invertY','Đảo trục dọc')}</label>
   <label data-section="1" class="jb-assist-row"><b>⇄</b> <span>Hỗ trợ di chuyển<small>Tự chạy tới cầu. Bạn chỉ chọn bỏ nhỏ hoặc phông.</small></span>${toggle('moveAssist','Hỗ trợ di chuyển')}</label>
   <div data-section="2"><b>◎</b> Điểm rơi<div class="jb-segment"></div></div>
   <div data-section="1"><b>☝︎</b> Tay thuận<div class="jb-segment"></div></div>
   <label data-section="1" data-more data-touch><b>⤢</b> Cỡ nút${slider('buttonSize',.8,1.4,.05)}</label>
   <label data-section="1" data-more data-touch><b>↔</b> Đưa nút đánh vào trong${slider('hitX',0,1,.05)}</label>
   <label data-section="1" data-more data-touch><b>⇡</b> Nâng nút đánh${slider('hitY',0,1,.05)}</label>
   <label data-section="1" data-more><b>✚</b> Hỗ trợ khi tập${toggle('practiceAssist','Hỗ trợ khi tập')}</label>
   <div data-section="2" data-more>${icon('screen')} Đồ họa<div class="jb-segment"></div></div>
   <div data-section="2" data-more>${icon('bars')} Khung hình<div class="jb-segment"></div></div>
   <label data-section="2" data-more><b>〰</b> Vệt cầu${toggle('showTrail','Vệt cầu')}</label>
   <label data-section="2" data-more><b>✹</b> Hiệu ứng đập${toggle('showSmash','Hiệu ứng đập')}</label>
   <label data-section="2" data-more><b>✦</b> Pháo giấy ăn mừng${toggle('showCelebration','Pháo giấy ăn mừng')}</label>
   <label data-section="2" data-more><b>#</b> Hiện số đo khung hình${toggle('showPerf','Hiện số đo khung hình')}</label>
   </section><p role="status" hidden></p>
   <footer><button>⟳　Đặt lại</button><button class="jb-primary">✓　Xong</button></footer>
  </div>`;
  this.content.querySelector<HTMLElement>('.jb-return')!.onclick=back;
  const inputs=Array.from(this.content.querySelectorAll('input')),fields=()=>this.settings as unknown as Record<string,number|boolean>;
  const [reset,done]=Array.from(this.content.querySelectorAll<HTMLButtonElement>('footer button'));
  done.onclick=back;
  const notice=this.content.querySelector('p')!;
  const nav=this.content.querySelector('nav')!;
  const tabs=['Chung','Điều khiển','Hình ảnh','Âm thanh'].map((title,index)=>{
   const b=menuButton(title,()=>{
    tabs.forEach(btn=>btn.setAttribute('aria-pressed',String(btn===b)));
    this.content.querySelectorAll<HTMLElement>('[data-section]').forEach(row=>{
     // The first tab keeps the everyday rows; touch layout rows need touch buttons to act on.
     row.hidden=index?Number(row.dataset.section)!==index:'more' in row.dataset;
     if('touch' in row.dataset&&!document.body.classList.contains('jb-touch'))row.hidden=true;
    });
   });
   b.innerHTML=icon((['gear','game','screen','sound'] as const)[index])+title;nav.append(b);return b;
  });
  tabs[0].click();
  let current=profiles.current();
  this.settings={...current.profile.settings};
  const choice=<K extends 'showLanding'|'leftHanded'|'graphics'|'fps'>(at:number,key:K,options:[string,Settings[K]][])=>{
   const buttons=options.map(([label,value])=>menuButton(label,()=>{this.settings[key]=value;save();}));
   segments[at].append(...buttons);
   return ()=>buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(options[j][1]===this.settings[key])));
  };
  const segments=this.content.querySelectorAll('.jb-segment');
  const choices=[choice(0,'showLanding',[['Theo chế độ',null],['Hiện',true],['Ẩn',false]]),choice(1,'leftHanded',[['Trái',true],['Phải',false]]),
   choice(2,'graphics',[['Thấp','low'],['Vừa','medium'],['Cao','high']]),choice(3,'fps',[['30 FPS',30],['60 FPS',60]])];
  const refresh=()=>{
   const now=this.settings,body=document.body;
   body.classList.toggle('jb-left',now.leftHanded);
   body.style.setProperty('--pad-size',String(now.buttonSize));body.style.setProperty('--hit-x',String(now.hitX));body.style.setProperty('--hit-y',String(now.hitY));
   account(this.content.querySelector('.jb-account')!,current.profile.name,current.profile.appearance.avatar);
   notice.textContent=current.warning==='corrupt'?'Hồ sơ bị lỗi. Đang dùng cài đặt mặc định.':current.warning?'Chỉ lưu trong phiên này.':'';
   notice.hidden=!notice.textContent;
   for(const input of inputs){
    const value=fields()[input.dataset.key!];
    if(typeof value==='boolean'){input.checked=value;continue;}
    input.value=String(value);
    const pct=Math.round(100*(+input.value-Number(input.min))/(Number(input.max)-Number(input.min)))+'%';
    input.style.setProperty('--pct',pct);input.nextElementSibling!.textContent=pct;
   }
   for(const show of choices)show();
   config.camera.sensitivity=now.sensitivity;config.camera.invertY=now.invertY;config.training.assist=now.practiceAssist;
   config.graphics.preset=now.graphics;config.graphics.fps=now.fps;
   config.fx.trail=now.showTrail;config.fx.smash=now.showSmash;config.fx.celebration=now.showCelebration;onChange(now);
  };
  const save=()=>{current=profiles.settings({...this.settings});refresh();};
  for(const input of inputs)input.oninput=()=>{
   fields()[input.dataset.key!]=input.type==='checkbox'?input.checked:+input.value;save();
  };
  reset.onclick=()=>{Object.assign(this.settings,defaultSettings);save();};
  this.refreshProfile=()=>{
   current=profiles.current();Object.assign(this.settings,current.profile.settings);
   refresh();
  };
  this.refreshProfile();
 }
 reloadProfile():void{this.refreshProfile();}
 /** Hold the move assist switch while it must not be used, and say why; null frees it. */
 lockAssist(reason:string|null):void{
  const row=this.content.querySelector('.jb-assist-row')!;
  row.querySelector('input')!.disabled=reason!==null;
  row.querySelector('small')!.textContent=reason??'Tự chạy tới cầu. Bạn chỉ chọn bỏ nhỏ hoặc phông.';
 }
}

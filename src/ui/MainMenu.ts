import type {Difficulty,TrainingMode} from '../game/GameConfig';
import './style.css';
import { CourtPicker } from './CourtPicker';
import {COURT_VISUALS, type CourtVisualId } from '../court/CourtRegistry';
import { CHARACTERS, ROSTER, rosterCharacterId, type RosterPicks } from '../player/CharacterCatalog';
import type { CharacterId } from '../game/types';
import {FittingViewer} from './FittingViewer';
import {createFullscreenButton} from './Fullscreen';
import {motionStyles} from '../player/MotionStyle';
import {type Outfit} from '../wardrobe/WardrobeCatalog';
import type { Group } from 'three';
import { askService, serviceProblem, type Service } from '../online/service';
import { aboutQueue, problemText, type Queue } from '../online/texts';
import type { Social } from '../social';
import { LobbySocial, type LobbySocialActions } from './LobbySocial';
import { PartnerPicker } from './PartnerPicker';
import {visualChoices,drillIllustration,lessonCards,trainingTabs,choiceRow} from './VisualChoice';
import {controlsReference} from './ControlsReference';
import { RewardsPanel, type RewardsTab } from '../economy/RewardsPanel';
/** Build a button with a typed click callback. */
export function menuButton(label:string,action:()=>void):HTMLButtonElement{
 const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;
}
/** Standard menu panel with safe text-only content. */
export class MenuPanel{
 readonly el=document.createElement('section');
 protected readonly content=document.createElement('div');
 constructor(parent:HTMLElement,title:string){
  this.el.className='jb-menu';this.el.hidden=true;
  this.content.className='jb-card'; const h=document.createElement('h1');h.textContent=title;
  this.content.append(h);this.el.append(this.content);parent.append(this.el);
 }
 /** Show panel. */ show():void{this.el.hidden=false;}
 /** Hide panel. */ hide():void{
  // A hidden button keeps focus until the next frame, so a second Enter would press it again.
  const focused=document.activeElement;
  if(focused instanceof HTMLElement&&this.el.contains(focused))focused.blur();
  this.el.hidden=true;
 }
}
import {icon,sprite,coins,portrait} from './Visuals';
import './arena.css';
export interface MainActions extends Pick<LobbySocialActions,'joinRoom'|'roomFor'> {
 /** Look for strangers in this queue, or, without one, open the friends' rooms. */
 online(queue?:Queue):void;
 /** Open the hub with the online profile and everything around online matches, at the section open last or at this one of `hubSections`. */
 hub(sectionId?:string,params?:Record<string,string>):void;
 social:Social;
 match:(difficulty:Difficulty,points:21|11,court:CourtVisualId,roster:RosterPicks,doubles:boolean)=>void;
 training:(mode:TrainingMode,court:CourtVisualId,roster:RosterPicks)=>void;
 settings():void; controls():void; profiles():void; academy(lesson?:number):void;
 wardrobe(shop:boolean):void; account():{name:string;avatar:string;/** Null while a member's coins are not known. */balance:number|null;equipped:Outfit};
 template(model:string):Promise<Group>;
}
export class MainMenu extends MenuPanel{
 private readonly picker=new CourtPicker();
 private readonly local=document.createElement('select');
 private readonly bot=document.createElement('select');
 private readonly partners=new PartnerPicker();
 private readonly dialog=document.createElement('dialog');
 /** Jbam account, friends and messages. */
 readonly social:LobbySocial;
 /** Opened the hub last, and has the focus again after it. */
 hubButton:HTMLElement;
 private readonly rewards:RewardsPanel;
 private readonly hero=document.createElement('img');
 private readonly model=document.createElement('canvas');
 private viewer?:FittingViewer;
 private generation=0;
 private readonly events=new AbortController();
 private modelled?:CharacterId;
 dispose(){this.events.abort();this.rewards.dispose();this.social.dispose();this.generation++;this.viewer?.dispose();}
 private async preview(near:CharacterId){
  const generation=++this.generation;
  const {equipped}=this.a.account();
  if(near!==this.modelled){this.model.hidden=true;this.hero.hidden=false;this.el.classList.remove("jb-preview-live");}

  try{
   const template=await this.a.template(CHARACTERS[near].model);
   if(generation!==this.generation)return;
   const angle=document.createElement('input');
   angle.type='range';angle.min='-180';angle.max='180';angle.value='0';
   this.viewer??=new FittingViewer(this.model,angle,true);
   await this.viewer.load(template,motionStyles[near].hand);
   if(generation!==this.generation)return;
   this.modelled=near;this.viewer.setCourt(this.picker.value);this.model.hidden=false;this.hero.hidden=true;this.el.classList.add("jb-preview-live");
   this.viewer.fit(equipped);
  }catch{/* The roster portrait remains available when a model fails to load. */}
 }
 private readonly rival=document.createElement('img');
 private readonly character=document.createElement('button');
 private readonly court=document.createElement('button');
 setCharacterDefault(id:CharacterId):void{this.local.value=id;this.updatePortraits();}
 private picks():RosterPicks{return{near:rosterCharacterId(this.local.value,'kai'),far:rosterCharacterId(this.bot.value,'mai')};}
 private updatePortraits():void{
  const {near,far}=this.picks();
  this.hero.src=near==='kai'?import.meta.env.BASE_URL+'ui/kai.webp':CHARACTERS[near].avatar;
  this.hero.classList.toggle('portrait',near!=='kai');
  this.hero.alt=this.character.textContent=CHARACTERS[near].label;
  this.rival.src=CHARACTERS[far].avatar;
  this.partners.sync({near,far});
  if(!this.el.hidden)void this.preview(near);
 }
 setCourtDefault(id:CourtVisualId):void{
  this.picker.value=id;this.viewer?.setCourt(id);
  // Shown until the 3D court is ready. Courts without a picture of their own size use their small one.
  const art=id==='jerry-outdoor'?'ui/court.webp':id==='training-center'||id==='professional-arena'?'ui/'+id+'-lobby.webp':'courts/'+id+'.webp';
  this.el.style.setProperty('--jb-lobby-court', 'url(' + import.meta.env.BASE_URL + art + ')');
  this.court.innerHTML='<img src="'+import.meta.env.BASE_URL+'courts/'+id+'.webp" alt=""><span>Chọn map<small>'+COURT_VISUALS[id].name+'</small></span>';
 }
 override show(){
  const profile=this.a.account();
  this.content.querySelector('.jb-money')!.innerHTML=coins(profile.balance??'…');
  this.markRewards();
  super.show();
  this.social.show({name:profile.name,picture:portrait(profile.avatar)});
  void this.preview(this.picks().near);
 }
 /** `keepDrawer`: another menu takes over the open account or friends drawer. */
 override hide(keepDrawer=false){if(!keepDrawer)this.social.close();this.dialog.close();super.hide();}
 /** Character and court picked now. */
 choice():{character:CharacterId;court:CourtVisualId}{return{character:this.picks().near,court:this.picker.value};}
 private openRewards(tab:RewardsTab){this.open('Nhiệm vụ và sự kiện',this.rewards.el);this.rewards.open(tab);}
 /** Count what waits to be claimed on the buttons that lead to it. */
 private markRewards(){
  const {quests,mails}=this.a.social.economy.claimable;
  for(const [selector,name,count] of [['.jb-events','Sự kiện',quests],['.jb-mail','Hộp thư',mails]] as const){
   const button=this.content.querySelector(selector)!,badge=button.querySelector('b')!;
   badge.textContent=String(count);badge.hidden=!count;
   button.setAttribute('aria-label',count?name+', '+count+' phần thưởng chưa nhận':name);
  }
 }
 /** Tell the player something over the lobby. */
 notice(title:string,text:string){const p=document.createElement('p');p.textContent=text;this.open(title,p);}
 private open(title:string,...children:HTMLElement[]){
  const h=document.createElement('h2');h.textContent=title;
  const close=menuButton('Đóng',()=>this.dialog.close());
  this.dialog.replaceChildren(h,...children,close);
  this.dialog.showModal();
 }
 constructor(parent:HTMLElement,private readonly a:MainActions){
  super(parent,'Jerry Badminton');
  this.el.classList.add('jb-home');
  this.content.innerHTML=`<header class="jb-header">
    <h1 class="jb-brand">${icon('shuttle')}<span>JERRY<br>BADMINTON</span></h1>
    <button class="jb-profile" aria-label="Hồ sơ khách"><i class="jb-face"></i><span></span><b class="jb-count" hidden>!</b></button>
    <button class="jb-login">Đăng nhập Jbam</button>
    <div class="jb-tools"><button class="jb-money" aria-label="Xu trong cửa hàng"></button><button class="jb-mail jb-header-icon" title="Hộp thư">${icon('mail')}<b class="jb-count" hidden></b></button>
    <button class="jb-settings-link jb-header-icon" aria-label="Cài đặt" title="Cài đặt">${icon('gear')}</button></div>
   </header>
   <nav class="jb-dock"></nav>
   <div class="jb-hero"></div><div class="jb-switch"></div>
   <footer class="jb-social"><button class="jb-hub-open">${icon('trophy')}<span>Khu online</span></button><button class="jb-friends">${icon('users')}<span>Bạn bè</span><b class="jb-count" hidden></b></button><button class="jb-messages">${icon('chat')}<span>Tin nhắn</span><b class="jb-count" hidden></b></button></footer>
   <section class="jb-match">
    <div class="jb-team"><button type="button" aria-pressed="true">${icon('shuttle')} Đánh đơn</button><button type="button" aria-pressed="false">${icon('users')} Đánh đôi</button></div>
    <label class="jb-mode">${icon('screen')}<select aria-label="Chế độ"><option value="bot">Đấu máy</option><option value="room">Phòng bạn bè</option><option value="quick">Đấu thường</option><option value="ranked" disabled>Xếp hạng</option></select></label>
   </section>`;
  const find=(selector:string)=>this.content.querySelector<HTMLElement>(selector)!;
  find('.jb-settings-link').onclick=a.settings;
  if(matchMedia('(pointer: coarse)').matches){
   const full=createFullscreenButton(text=>this.notice('Toàn màn hình',text),this.events.signal);
   full.classList.add('jb-header-icon');find('.jb-tools').append(full);
  }
  find('.jb-money').onclick=()=>a.wardrobe(true);
  this.hubButton=find('.jb-hub-open');this.hubButton.onclick=()=>a.hub();
  find('.jb-mail').onclick=()=>this.openRewards('mails');
  this.rewards=new RewardsPanel(a.social.economy,()=>{this.dialog.close();this.social.openAccount();});
  this.dialog.addEventListener('close',()=>this.rewards.close());
  this.events.signal.addEventListener('abort',a.social.economy.subscribe(()=>this.markRewards()));
  this.social=new LobbySocial(this.content,a.social,{profile:find('.jb-profile'),login:find('.jb-login'),friends:find('.jb-friends'),messages:find('.jb-messages')},
   {profiles:a.profiles,joinRoom:a.joinRoom,roomFor:a.roomFor,failed:text=>this.notice('Jbam',text)});
  const panel=find('.jb-match');
  const [single,double]=find('.jb-team').querySelectorAll('button');
  const setDoubles=(on:boolean)=>{single.ariaPressed=String(!on);double.ariaPressed=String(on);follow();};
  single.onclick=()=>setDoubles(false);double.onclick=()=>setDoubles(true);
  const row=(name:string,art:string,s:HTMLSelectElement,items:string[][])=>{
   const label=document.createElement('label');label.innerHTML=art;
   s.setAttribute('aria-label',name);
   s.replaceChildren(...items.map(([id,text])=>new Option(text,id)));
   label.append(s);panel.append(label);return s;
  };
  const players=ROSTER.map(c=>[c.id,c.label+(motionStyles[c.id].hand===-1?' · Tay trái':' · Tay phải')]);
  row('Đối thủ máy','',this.bot,players).parentElement!.prepend(this.rival);
  panel.append(this.partners.el);
  this.bot.value='mai';this.bot.onchange=()=>this.updatePortraits();
  this.local.setAttribute('aria-label','Người chơi');
  this.local.replaceChildren(...players.map(([id,text])=>new Option(text,id)));
  this.local.onchange=()=>{this.updatePortraits();this.dialog.close();};
  const d=row('Độ khó',icon('bars'),document.createElement('select'),[['easy','Dễ'],['normal','Vừa'],['hard','Khó']]);d.value='normal';
  const points=row('Điểm thắng',icon('trophy'),document.createElement('select'),[['11','11 điểm'],['21','21 điểm']]);
  this.court.className='jb-court';this.court.setAttribute('aria-label','Chọn sân');
  this.court.onclick=()=>this.open('Sân thi đấu',this.picker.el);
  this.picker.el.onchange=()=>{this.setCourtDefault(this.picker.value);this.dialog.close();};
  this.setCourtDefault(this.picker.value);
  const mode=find('.jb-mode select') as HTMLSelectElement;
  const play=menuButton('Vào sân',()=>{this.dialog.close();
   const doubles=double.ariaPressed==='true';
   if(mode.value!=='bot'){a.online(queue());return;}
   const picks=this.picks();
   a.match(d.value as Difficulty,Number(points.value) as 11|21,this.picker.value,doubles?this.partners.lineup(picks):picks,doubles);});
  play.className='jb-primary';panel.append(play);panel.remove();
  const about=document.createElement('p');about.className='jb-online-about';about.setAttribute('role','status');panel.insertBefore(about,play);
  const replaceRow=(select:HTMLSelectElement,avatars=false)=>{
   const old=select.parentElement!,view=choiceRow(select,avatars?portrait:undefined);
   old.replaceWith(view.el);return view;
  };
  const modeView=replaceRow(mode);
  const localViews=[replaceRow(this.bot,true),replaceRow(d),replaceRow(points)];
  this.partners.setOpponent(localViews[0].el);const local=localViews.slice(1).map(view=>view.el);
  // Ranked play cannot be chosen before the match server has said that it is open.
  const ranked=mode.querySelector<HTMLOptionElement>('[value=ranked]')!;
  let service:Service=['ranked'],asked=0;
  const queue=():Queue|undefined=>mode.value==='room'?undefined:{format:double.ariaPressed==='true'?'doubles':'singles',ranked:mode.value==='ranked'};
  const follow=()=>{
   const online=mode.value!=='bot',room=mode.value==='room',problem=online&&serviceProblem(service,!room,mode.value==='ranked'),search=queue();
   ranked.disabled=serviceProblem(service,true,true)!==null;ranked.textContent=ranked.disabled?'Xếp hạng · chưa mở':'Xếp hạng';
   for(const row of local)row.hidden=online;modeView.refresh();localViews.forEach(view=>view.refresh());
   // The kind of a friends' room is chosen where it is made.
   for(const b of [single,double])b.disabled=room;
   double.title=online?'':'Bạn và một bot đấu hai bot';
   this.partners.setMode(double.ariaPressed==='true',online);
   about.hidden=!online;
   about.textContent=problem?problemText(problem):!search?'Tạo phòng riêng, mời bạn bè hoặc nhập mã phòng.'
    :aboutQueue(search)+(search.format==='doubles'?' Muốn đi cùng một người bạn, hãy chọn Phòng bạn bè, tạo phòng đôi rồi tìm đối thủ từ đó.':'');
   play.textContent=room?'Mở phòng':online?'Tìm trận':'Vào sân';play.disabled=mode.value==='ranked'&&ranked.disabled;
  };
  const ask=()=>{const turn=++asked;void askService().then(answer=>{if(turn===asked){service=answer;follow();}});};
  mode.onchange=()=>{follow();if(mode.value!=='bot')ask();};follow();
  this.hero.draggable=false;this.model.hidden=true;find('.jb-hero').append(this.hero,this.model);
  const demo=document.createElement('div');demo.className='jb-preview-controls';
  const hint=document.createElement('span');hint.textContent='WASD · Space · E/Q/F/R';demo.append(hint);
  const demoButton=(label:string,fn:()=>void)=>menuButton(label,()=>{fn();this.model.focus({preventScroll:true});});
  demo.append(demoButton('Jump',()=>this.viewer?.jump()),demoButton('Smash',()=>this.viewer?.action('halfSmash')),
   demoButton('Drive',()=>this.viewer?.action('drive')),demoButton('Lift',()=>this.viewer?.action('lift')),demoButton('Clear',()=>this.viewer?.action('clear')));
  this.content.append(demo);
  const cycle=(dir:number)=>{
   this.local.selectedIndex=(this.local.selectedIndex+dir+players.length)%players.length;this.updatePortraits();
  };
  const choose=()=>this.open('Chọn nhân vật',visualChoices(this.local,id=>{const img=document.createElement('img');img.src=portrait(id);img.alt='';return img;},'characters'));
  this.character.onclick=choose;
  find('.jb-switch').append(menuButton('❮',()=>cycle(-1)),this.character,menuButton('❯',()=>cycle(1)));
  this.updatePortraits();
  const drill=document.createElement('select');drill.setAttribute('aria-label','Bài tập');
  for(const [id,text] of [['smash','Đập cầu'],['defense','Phòng thủ'],['net','Bỏ nhỏ'],['serve','Giao cầu'],['free','Tự do']])drill.add(new Option(text,id));
  const academy=()=>{
   const play=menuButton('Tập luyện',()=>{this.dialog.close();a.training(drill.value as TrainingMode,this.picker.value,this.picks());});
   play.classList.add('jb-primary');
   this.open('Học viện',trainingTabs([
    ['Tập luyện',visualChoices(drill,drillIllustration,'drills'),play],
    ['Bài học và thử thách',lessonCards(id=>{this.dialog.close();a.academy(id);})],
    ['Điều khiển',controlsReference()],
   ]));
  };
  const actions=[academy,choose,()=>a.wardrobe(false),()=>a.wardrobe(true),()=>this.openRewards(a.social.economy.claimable.quests?'quests':'events')];
  ['Học viện','Nhân vật','Trang bị','Cửa hàng','Sự kiện'].forEach((label,i)=>{
   const btn=document.createElement('button');btn.innerHTML=sprite(i)+(i===0?'Tập luyện':label);
   if(actions[i])btn.onclick=actions[i];else btn.disabled=true;
   if(i>=2){btn.classList.add('jb-header-icon');btn.setAttribute('aria-label',label);btn.title=label;btn.innerHTML=sprite(i)+(i===4?'<b class="jb-count" hidden></b>':'');if(i===4)btn.classList.add('jb-events');find('.jb-tools').insertBefore(btn,find('.jb-settings-link'));}
   else find('.jb-dock').append(btn);
  });
  // The character and the court are picked behind this dialog, so repeat them next to the other choices.
  const summary=document.createElement('small');summary.className='jb-match-summary';
  const playEntry=menuButton('Chơi ngay',()=>{
   const {character,court}=this.choice();
   summary.textContent=CHARACTERS[character].label+' · '+COURT_VISUALS[court].name;
   ask();
   this.open('Chơi ngay',panel);
   this.dialog.querySelector('h2')!.append(summary);
  });
  playEntry.className='jb-primary jb-play-entry';playEntry.innerHTML=icon('shuttle')+' Chơi ngay';
  find('.jb-dock').prepend(playEntry);find('.jb-dock').append(this.court);
  this.el.append(this.dialog);
 }
}

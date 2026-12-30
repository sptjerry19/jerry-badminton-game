import './style.css';
import type {Difficulty,TrainingMode} from '../game/GameConfig';
import type {CharacterId} from '../game/types';
import {withPartners,type CourtPicks} from '../game/DoublesLineup';
import {COURT_VISUALS,type CourtVisualId} from '../court/CourtRegistry';
import {CHARACTERS,ROSTER,type RosterPicks} from '../player/CharacterCatalog';
import {defaultOutfit,type Outfit} from '../wardrobe/WardrobeCatalog';
import {askService,serviceProblem,type Service} from '../online/service';
import {aboutQueue,problemText,type Queue} from '../online/texts';
import type {RoomFormat} from '../net/LobbyProtocol';
import type {Social} from '../social';
import {LobbySocial,type LobbySocialActions} from './LobbySocial';
import {RewardsPanel,type RewardsTab} from '../economy/RewardsPanel';
import {coins,portrait} from './Visuals';
import {act,ask,bar,block,draw,foot,iconButton,nightIcon,OFF_ON,primary,row,seg,slideIn,tile} from './NightParts';
import type {NightShell,Place} from './NightShell';
import type {StageView} from './NightStage';
import './arena.css';
import './night.css';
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
export interface MainActions extends Pick<LobbySocialActions,'joinRoom'|'roomFor'> {
 /** Look for strangers in this queue, or, without one, open the friends' rooms. */
 /** Look for a match, or open the rooms to play one of this format. */
 online(to:Queue|RoomFormat):void;
 /** Open the hub with the online profile and everything around online matches, at the section open last or at this one of `hubSections`. */
 hub(sectionId?:string,params?:Record<string,string>):void;
 social:Social;
 match:(difficulty:Difficulty,points:21|11,court:CourtVisualId,roster:RosterPicks,doubles:boolean)=>void;
 training:(mode:TrainingMode,court:CourtVisualId,roster:RosterPicks)=>void;
 /** Load these athletes before they are needed, so that the match starts with one press. */
 prepare(picks:CourtPicks):void;
 profiles():void; academy():void;
 wardrobe(shop:boolean):void; account():{name:string;avatar:string;/** Null while a member's coins are not known. */balance:number|null;equipped:Outfit};
}
/** A page in the Night Arena look: a way back and the title on top, `side` at the right of them. */
export abstract class MenuPage extends MenuPanel{
 constructor(parent:HTMLElement,title:string,back:()=>void,...side:HTMLElement[]){
  super(parent,title);this.el.classList.add('jb-night');this.content.className='jb-page panel reveal';
  const head=bar(title,back);head.querySelector('.over')!.replaceWith(...side);
  this.content.replaceChildren(head);
 }
 protected set title(text:string){this.content.querySelector('.bar h2')!.textContent=text;}
}
type LobbyView='home'|'match'|'player'|'bot'|'mate'|'rival'|'venue'|'training'|'online'|'social'|'profile'|'rewards';
/** Seats a match is set up with. The last two are only for doubles; without a choice anybody free takes them. */
type Seat='player'|'bot'|'mate'|'rival';
const SEAT_TITLES:Readonly<Record<Seat,string>>={player:'Vận động viên',bot:'Chọn đối thủ',mate:'Chọn đồng đội',rival:'Chọn đối thủ 2'};
const FORMATS=[['Đánh đơn',false],['Đánh đôi',true]] as const;
const LEVELS=[['Dễ','easy'],['Vừa','normal'],['Khó','hard']] as const;
const POINTS=[['11 điểm',11],['21 điểm',21]] as const;
const DRILLS:readonly (readonly [string,TrainingMode])[]=[['Đập cầu','smash'],['Phòng thủ','defense'],['Bỏ nhỏ','net'],['Giao cầu','serve'],['Tự do','free']];
const TOPICS=[['friends','Bạn bè','Mời bạn vào sân hoặc xem ai đang chơi.','Mở bạn bè'],['messages','Tin nhắn','Xem tin nhắn và lời mời đấu.','Mở tin nhắn'],
 ['clubs','Câu lạc bộ','Tìm đội để tập luyện và thi đấu cùng nhau.','Mở câu lạc bộ'],['ranking','Bảng xếp hạng','So sánh thành tích đánh đơn và đôi theo mùa.','Xem xếp hạng'],
 ['tournaments','Giải đấu','Theo dõi lịch thi đấu và kết quả.','Xem giải đấu'],['me','Hồ sơ online','Xem thành tích, thứ hạng và lịch sử đấu của bạn.','Xem hồ sơ']] as const;
/** Leafing through the athletes loads only the one the player stays at. */
const PREPARE_MS=350;
const named=(list:readonly (readonly [string,unknown])[],value:unknown)=>list.find(([,v])=>v===value)![0];
const face=(id:CharacterId)=>'<img class="avatar" alt="" src="'+CHARACTERS[id].avatar+'">';
const courtArt=(id:CourtVisualId)=>import.meta.env.BASE_URL+'courts/'+id+'.webp';
const COURTS=Object.keys(COURT_VISUALS) as CourtVisualId[];

/** The lobby: home and the screens that open from it, with the markup of prototypes/night-arena/ui.js. */
export class MainMenu extends MenuPanel{
 private readonly dialog=document.createElement('dialog');
 /** Jbam account, friends and messages. */
 readonly social:LobbySocial;
 private readonly rewards:RewardsPanel;
 private readonly events=new AbortController();
 private view:LobbyView='home';
 private prepareTimer?:ReturnType<typeof setTimeout>;
 /** Where the way back leads: the screen, the button pressed on it and how far it was scrolled. */
 private stack:{view:LobbyView;key?:string;top:number}[]=[];
 private readonly seats:Partial<Record<Seat,CharacterId>>&{player:CharacterId;bot:CharacterId}={player:'kai',bot:'mai'};
 private court:CourtVisualId='jerry-outdoor';
 private doubles=false;
 private level:Difficulty='normal';
 private points:11|21=11;
 private drill=0;
 private topic=0;
 private room=false;
 private ranked=false;
 // Ranked play cannot be chosen before the match server has said that it is open.
 private service:Service=['ranked'];
 private asked=0;
 /** What the camera frames for each screen, and what draws it. */
 private readonly screens:Readonly<Record<LobbyView,readonly [StageView,()=>HTMLElement]>>={
  home:['home',()=>this.home()],match:['match',()=>this.match()],player:['player',()=>this.people('player')],bot:['player',()=>this.people('bot')],
  mate:['player',()=>this.people('mate')],rival:['player',()=>this.people('rival')],venue:['venue',()=>this.venue()],training:['training',()=>this.training()],
  online:['online',()=>this.online()],social:['social',()=>this.community()],profile:['profile',()=>this.profile()],rewards:['profile',()=>this.prizes()],
 };
 /** These keep their marks while the screens around them are drawn anew. */
 private readonly topics=TOPICS.map(([,label],i)=>act('tab/'+i,'<span>'+label+'</span><b class="jb-count" hidden></b>',()=>{this.topic=i;this.render(false,'.info');}));
 private readonly prizesMark=block('b','jb-count');
 private rewardsTab:RewardsTab='quests';
 private readonly login=act('login','Đăng nhập Jbam '+nightIcon('next'),()=>this.social.openAccount());

 constructor(parent:HTMLElement,private readonly shell:NightShell,private readonly a:MainActions){
  super(parent,'Jerry Badminton');
  this.el.classList.add('jb-night','jb-lobby');this.content.className='jb-screen';this.content.replaceChildren();
  this.el.append(this.dialog);
  shell.profile.append(this.prizesMark);this.mark();
  this.rewards=new RewardsPanel(a.social.economy,()=>this.social.openAccount());
  this.events.signal.addEventListener('abort',a.social.economy.subscribe(()=>{this.mark();if(!this.el.hidden&&this.view==='profile')this.render(false);}));
  this.social=new LobbySocial(this.el,a.social,{profile:shell.profile,login:this.login,friends:this.topics[0]!,messages:this.topics[1]!,community:shell.community},
   {profiles:a.profiles,joinRoom:a.joinRoom,roomFor:a.roomFor,failed:text=>this.notice('Jbam',text)});
  // What a screen says depends on who is signed in.
  this.events.signal.addEventListener('abort',a.social.session.subscribe(()=>{if(!this.el.hidden&&this.view!=='home')this.render(false);}));
 }
 dispose():void{clearTimeout(this.prepareTimer);this.events.abort();this.rewards.dispose();this.social.dispose();}
 setCharacterDefault(id:CharacterId):void{this.seat('player',id);this.follow();}
 setCourtDefault(id:CourtVisualId):void{this.court=id;this.follow();}
 /** What the camera frames on the screen shown now. */
 get stage():StageView{return this.screens[this.view][0];}
 /** Character and court picked now. */
 choice():{character:CharacterId;court:CourtVisualId}{return{character:this.seats.player,court:this.court};}
 override show():void{
  const {name,avatar}=this.a.account(),fresh=Boolean(this.el.hidden);
  super.show();
  this.social.show({name,picture:portrait(avatar)});
  if(fresh&&this.view==='rewards')this.rewards.open(this.rewardsTab);
  this.follow();this.render(fresh);
 }
 /** `keepDrawer`: another menu takes over the open account or friends drawer. */
 override hide(keepDrawer=false):void{if(!keepDrawer)this.social.close();this.dialog.close();this.rewards.close();super.hide();}
 /** Tell the player something over the lobby. */
 notice(title:string,text:string):void{this.dialog.close();ask(this.dialog,title,text,act('close','Đã hiểu',()=>this.dialog.close(),'primary'));}
 /** Go to a place of the header, whatever was open before. `here`: the lobby was already open, so that its face button leads there and back. */
 place(place:Exclude<Place,'settings'>,here:boolean):void{
  this.social.close();
  if(place==='profile'){if(here||this.view!=='profile')this.go('profile','go/profile');return;}
  this.stack=place==='home'?[]:[{view:'home',key:'go/'+place,top:0}];this.open(place);
 }
 /** Put the focus back on what opened the hub. */
 focusHub():void{this.content.querySelector<HTMLElement>('.info .primary')?.focus({preventScroll:true});}

 private go(view:LobbyView,key?:string):void{
  if(view===this.view){this.back();return;}
  this.stack.push({view:this.view,key,top:this.content.querySelector('.scroll')?.scrollTop??0});this.open(view);
 }
 private back():void{
  const last=this.stack.pop();this.open(last?.view??'home',false);
  const scroll=this.content.querySelector('.scroll');if(last&&scroll)scroll.scrollTop=last.top;
  if(last?.key)this.el.querySelector<HTMLElement>('[data-a="'+CSS.escape(last.key)+'"]')?.focus({preventScroll:true});
 }
 private open(view:LobbyView,forward=true):void{
  if(this.view==='rewards')this.rewards.close();
  this.view=view;
  if(view==='rewards')this.rewards.open(this.rewardsTab);
  if(view==='online'){const turn=++this.asked;void askService().then(answer=>{if(turn!==this.asked)return;this.service=answer;if(!this.el.hidden&&this.view==='online')this.render(false);});}
  this.follow();this.render(true);this.shell.slash();
  if(forward&&!this.shell.pointer)this.content.querySelector<HTMLElement>('.jb-return')?.focus({preventScroll:true});
 }
 private openRewards(tab:RewardsTab,key:string):void{this.rewardsTab=tab;this.go('rewards',key);}
 /** Rewards to claim show at the player's face, whatever screen is open. */
 private mark():void{const {quests,mails}=this.a.social.economy.claimable,n=quests+mails;this.prizesMark.textContent=String(n);this.prizesMark.hidden=!n;}
 /** Bring stage and header after a choice. */
 private follow():void{
  if(this.el.hidden)return;
  // Another seat shows who is to sit there, in the clothes that bots wear.
  const {view,seats}=this,other=view==='bot'||view==='mate'||view==='rival'?seats[view]:undefined;
  this.shell.dress(other??seats.player,other?defaultOutfit():this.a.account().equipped,this.court);
 }
 /** Draw the screen. `fresh`: it was just opened. `moved`: the part that slides in after a choice. */
 private render(fresh:boolean,moved=''):void{
  clearTimeout(this.prepareTimer);this.prepareTimer=setTimeout(()=>{if(!this.el.hidden)this.a.prepare(this.picks());},PREPARE_MS);
  const {view}=this,[stage,build]=this.screens[view],screen=build();
  if(view!=='home')screen.classList.add('panel');
  draw(this.content,screen,fresh);this.shell.look(stage,this.drill);
  if(moved)slideIn(this.content.querySelector(moved));
 }
 /** Give a seat to a character. False when somebody of the match sits there already. */
 private seat(seat:Seat,id:CharacterId|undefined):boolean{
  const {seats}=this,old=seats[seat];
  if(seat==='player'){
   if(id===seats.bot)seats.bot=old!;
  }else if(id&&(id===seats.player||seat!=='bot'&&id===seats.bot))return false;
  for(const other of ['mate','rival'] as const)if(other!==seat&&id&&seats[other]===id)seats[other]=undefined;
  // A swap may hand the opponent somebody who was already picked for doubles.
  for(const other of ['mate','rival'] as const)if(seats[other]===seats.bot&&other!==seat)seats[other]=undefined;
  if(id||seat==='mate'||seat==='rival')seats[seat]=id as CharacterId;
  return true;
 }
 private lineup():CourtPicks{const {player,bot,mate,rival}=this.seats;return withPartners({near:player,far:bot,partners:{near:mate,far:rival}});}
 private queue():Queue|undefined{return this.room?undefined:{format:this.doubles?'doubles':'singles',ranked:this.ranked};}
 /** Who plays now: two, or four with whoever is free. */
 private picks():CourtPicks{const {partners,...pair}=this.lineup();return this.doubles?{...pair,partners}:pair;}
 private readonly play=():void=>{
  this.leave();this.a.match(this.level,this.points,this.court,this.picks(),this.doubles);
 };
 /** The next visit starts at home again. */
 private leave():void{this.view='home';this.stack=[];}
 private choose<T>(name:string,options:readonly (readonly [string,NoInfer<T>])[],value:T,set:(value:T)=>void):HTMLElement{return seg(name,options,value,v=>{set(v);this.render(false);});}
 private formatRow():HTMLElement{return row('Thể thức',this.choose('Thể thức',FORMATS,this.doubles,v=>{this.doubles=v;}));}
 private step(by:number):void{
  const at=ROSTER.findIndex(c=>c.id===this.seats.player);
  this.seat('player',ROSTER[(at+by+ROSTER.length)%ROSTER.length]!.id);this.follow();this.shell.slash();this.render(false,'.name strong');
 }

 private home():HTMLElement{
  const {player,bot}=this.seats,open=(view:LobbyView,html:string,className='')=>act(view,html,()=>this.go(view,view),className);
  const meta=block('div','meta','<span>'+nightIcon('bars')+named(LEVELS,this.level)+'</span><span>'+nightIcon('score')+named(POINTS,this.points)+'</span><span>'+face(bot)+CHARACTERS[bot].label+'</span>');
  const drag=block('div','drag');drag.title='Kéo để xoay nhân vật';
  return block('main','hero','<div class="tag"><i class="stripes"></i>Đấu máy</div><h1>'+named(FORMATS,this.doubles)+'</h1>',meta,
   block('div','flex actions','',primary('play','Vào sân',this.play),open('match',nightIcon('tune')+'Tùy chỉnh','secondary')),
   open('online',nightIcon('globe')+' Chơi online '+nightIcon('next'),'online'),drag,
   block('div','deck','',open('venue','<img class="thumbnail" alt="" src="'+courtArt(this.court)+'"><div><small>Đổi sân</small>'+COURT_VISUALS[this.court].name+'</div>'+nightIcon('right'),'world'),
    block('div','flex name','',iconButton('prev','left','Nhân vật trước',()=>this.step(-1)),open('player','<small>Nhân vật</small><strong>'+CHARACTERS[player].label+'</strong>'),iconButton('next','right','Nhân vật sau',()=>this.step(1)))));
 }
 private match():HTMLElement{
  const {bot,mate,rival}=this.seats,who=(seat:Seat,id?:CharacterId)=>act(seat,(id?face(id)+CHARACTERS[id].label:'Tự động')+nightIcon('next'),()=>this.go(seat,seat));
  const summary=[named(FORMATS,this.doubles),named(LEVELS,this.level),named(POINTS,this.points)].join(' · ');
  return block('main','','',bar('Tùy chỉnh trận',()=>this.back(),'Đấu máy'),block('div','scroll config','',this.formatRow(),
   row('Độ khó',this.choose('Độ khó',LEVELS,this.level,v=>{this.level=v;})),row('Điểm thắng',this.choose('Điểm thắng',POINTS,this.points,v=>{this.points=v;})),
   row('Sân',act('venue',COURT_VISUALS[this.court].name+nightIcon('next'),()=>this.go('venue','venue'))),row(this.doubles?'Đối thủ chính':'Đối thủ',who('bot',bot)),
   ...(this.doubles?[row('Đối thủ 2',who('rival',rival)),row('Đồng đội',who('mate',mate))]:[])),foot(summary,primary('play','Vào sân',this.play)));
 }
 private people(seat:Seat):HTMLElement{
  const held=this.seats[seat],optional=seat==='mate'||seat==='rival',pick=(id?:CharacterId)=>{
   if(!this.seat(seat,id)){this.shell.toast('Hãy chọn đối thủ khác nhân vật của bạn.');return;}
   if(seat!=='player'){this.back();return;}
   this.follow();this.shell.slash();this.render(false);
  };
  const tiles=ROSTER.map((c,i)=>tile('pick/'+c.id,'<img alt="" src="'+c.avatar+'"><strong>'+c.label+'</strong>',i,held===c.id,()=>pick(c.id)));
  if(optional)tiles.unshift(tile('pick/auto','<strong>Tự động</strong>',0,!held,()=>pick()));
  return block('main','','',bar(SEAT_TITLES[seat],()=>this.back()),block('div','scroll','',block('div','tiles','',...tiles)),foot('Đang chọn · '+(held?CHARACTERS[held].label:'Tự động'),
   seat==='player'?act('kit',nightIcon('kit')+' Tủ đồ',()=>this.a.wardrobe(false),'secondary'):act('back','Xong',()=>this.back(),'secondary')));
 }
 private venue():HTMLElement{
  const tiles=COURTS.map((id,i)=>tile('pick/'+id,'<img alt="" src="'+courtArt(id)+'"><strong>'+COURT_VISUALS[id].name+'</strong>',i,id===this.court,()=>{this.court=id;this.follow();this.shell.slash();this.render(false,'footer');},'court'));
  return block('main','','',bar('Chọn sân',()=>this.back(),String(COURTS.length).padStart(2,'0')+' sân'),block('div','scroll','',...tiles),foot(COURT_VISUALS[this.court].name,act('back','Xong',()=>this.back(),'secondary')));
 }
 private training():HTMLElement{
  const tiles=DRILLS.map(([label],i)=>tile('pick/'+i,'<small>0'+(i+1)+'</small><b>'+label+'</b>',i,i===this.drill,()=>{this.drill=i;this.render(false);}));
  const academy=act('academy','<small>12 bài học</small><b>Học viện</b>',()=>this.a.academy(),'tile');academy.style.setProperty('--i','5');
  const [label,mode]=DRILLS[this.drill]!;
  return block('main','','',bar('Tập luyện',()=>this.back(),'Chọn bài'),block('div','scroll','',block('div','tiles','',...tiles,academy)),
   foot(label,primary('play','Vào sân',()=>{const {near,far}=this.lineup();this.leave();this.a.training(mode,this.court,{near,far});})));
 }
 private online():HTMLElement{
  const {service,room}=this,member=Boolean(this.a.social.session.user),closed=serviceProblem(service,true,true)!==null;
  if(closed)this.ranked=false;
  const problem=serviceProblem(service,!room),note=problem?problemText(problem):!member?'Cần tài khoản Jbam':room?'Tạo phòng riêng, mời bạn bè hoặc nhập mã phòng.':aboutQueue(this.queue()!);
  return block('main','','',bar('Chơi online',()=>this.back()),block('div','scroll','',this.formatRow(),
   row('Chế độ',this.choose('Chế độ',[['Đấu thường',false],['Phòng bạn bè',true]],room,v=>{this.room=v;})),
   row('Xếp hạng',closed||room?block('span','muted',closed?'Chưa mở':'Không áp dụng'):this.choose('Xếp hạng',OFF_ON,this.ranked,v=>{this.ranked=v;}))),
   foot(note,primary('find',room?'Vào phòng':'Tìm trận',()=>{if(member)this.a.online(this.queue()??(this.doubles?'doubles':'singles'));else this.social.openAccount();})));
 }
 private community():HTMLElement{
  const {session,player}=this.a.social,member=Boolean(session.user);
  // The last topic is about a member's own matches.
  if(!member&&this.topic===TOPICS.length-1)this.topic=0;
  const [id,label,about,open]=TOPICS[this.topic]!,over=member?(player.current??session.user!).name:'Khách';
  this.topics.forEach((b,i)=>{b.ariaCurrent=i===this.topic?'page':null;b.hidden=!member&&i===TOPICS.length-1;});
  return block('main','','',bar('Cộng đồng',()=>this.back(),over),block('div','layout','',block('aside','','',...this.topics),
   block('div','info scroll','<h3>'+label+'</h3><p class="muted">'+about+'</p>',member?primary('topic',open,()=>{if(id==='friends'||id==='messages')this.social.toggle(id);else this.a.hub(id);}):primary('login','Đăng nhập Jbam',()=>this.social.openAccount()))));
 }
 private profile():HTMLElement{
  const {session,economy}=this.a.social,{balance}=this.a.account(),{quests,mails}=economy.claimable,next=nightIcon('next'),count=(n:number)=>n?'<b class="jb-count" aria-label="'+n+' phần thưởng chưa nhận">'+n+'</b>':'';
  const who=this.seats.player,member=session.user,account=act('account','<span></span>'+next,()=>this.social.openAccount());
  account.firstElementChild!.textContent=member?.name??'Đang kiểm tra…';
  return block('main','','',bar(member?'Hồ sơ':'Hồ sơ khách',()=>this.back()),block('div','scroll','',
   row('Vận động viên',act('player',face(who)+CHARACTERS[who].label+next,()=>this.go('player','player'))),
   row('Tủ đồ',act('kit','Đổi trang phục '+next,()=>this.a.wardrobe(false))),
   row('Tài khoản',session.state.status==='signed-out'?this.login:account),
   row('Nhiệm vụ',act('reward',count(quests)+'Xem tiến độ '+next,()=>this.openRewards('quests','reward'))),
   row('Hộp thư',act('mail',count(mails)+'Xem thư '+next,()=>this.openRewards('mails','mail'))),
   row('Cửa hàng',act('shop',coins(balance??'…')+next,()=>this.a.wardrobe(true))),
   row('Hồ sơ trên máy',act('profiles','Tên, diện mạo, lịch sử đấu '+next,()=>this.a.profiles()))));
 }
 private prizes():HTMLElement{return block('main','','',bar('Nhiệm vụ',()=>this.back()),block('div','scroll','',this.rewards.el));}
}

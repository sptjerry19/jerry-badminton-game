import type {Group} from 'three';
import type {MenuSound} from '../core/AudioManager';
import type {CourtVisualId} from '../court/CourtRegistry';
import {config} from '../game/GameConfig';
import type {CharacterId} from '../game/types';
import type {Outfit} from '../wardrobe/WardrobeCatalog';
import {createFullscreenButton} from './Fullscreen';
import {act,ask,block,iconButton,nightIcon} from './NightParts';
import {NightStage,type StageView} from './NightStage';
import {pickNext} from './PadNavigator';

/** Where the buttons of the header lead. */
export type Place='home'|'training'|'social'|'settings'|'profile';
export interface NightShellActions{
 go(place:Place):void;
 sound(kind:MenuSound):void;
 /** Sound switched on or off from the header. */
 setSound(on:boolean):void;
 template(model:string):Promise<Group>;
}
const HOVER_MS=95,TOAST_MS=1550,FLASH_MS=650;
const PLACES=[['home','Sảnh'],['training','Tập luyện'],['social','Cộng đồng']] as const;
const WAYS:Readonly<Record<string,readonly ['left'|'right'|'up'|'down',number]>>={ArrowLeft:['left',-1],ArrowRight:['right',1],ArrowUp:['up',0],ArrowDown:['down',0]};

/** What all Night Arena menus share: the 3D arena behind them, their header, their sounds and effects and their keys. */
export class NightShell{
 /** Moves into whichever menu is open, under its drawers. */
 readonly header=block('header','jb-top is-new');
 readonly profile=act('go/profile','<i class="jb-face"></i><span></span>'+nightIcon('down')+'<b class="jb-count" hidden>!</b>',()=>this.actions.go('profile'),'user');
 /** Marked while friends or messages have something new. */
 readonly community:HTMLButtonElement;
 /** The last press came from a pointer, so the focus need not be shown. */
 pointer=false;
 private readonly stage?:NightStage;
 private readonly backdrop=block('div','night-stage');
 private readonly fx=block('div','night-fx');
 private readonly tip=block('div','night-tip');
 private readonly places:HTMLButtonElement[];
 private readonly soundButton=act('sound','',()=>{const on=this.soundButton.ariaPressed!=='true';this.actions.setSound(on);this.actions.sound('click');this.toast(on?'Đã bật âm thanh':'Đã tắt âm thanh');},'icon hide-xs');
 private readonly gear=iconButton('go/settings','gear','Cài đặt',()=>this.actions.go('settings'));
 private readonly dialog=block('dialog','');
 /** The button last pressed in a menu, to go on from there when the menu comes back. */
 private openers=new WeakMap<HTMLElement,string>();
 private readonly events=new AbortController();
 private menu:HTMLElement|null=null;
 private toastTimer?:ReturnType<typeof setTimeout>;
 private hovered=0;

 constructor(private readonly ui:HTMLElement,private readonly actions:NightShellActions){
  const {signal}=this.events,poster=block('img','');
  poster.alt='';poster.src=import.meta.env.BASE_URL+'ui/night-poster.jpg';this.backdrop.hidden=true;this.backdrop.ariaHidden='true';this.fx.ariaHidden='true';
  this.backdrop.append(poster);
  try{this.stage=new NightStage(actions.template,()=>{this.ui.classList.remove('jb-fallback');this.ui.classList.add('jb-lit');this.loaded();},()=>this.fallback());this.backdrop.append(this.stage.canvas);}
  catch(error){console.warn('Lobby stage',error);this.fallback();}
  this.backdrop.append(block('div','night-shade'));this.tip.setAttribute('role','status');
  const full=createFullscreenButton(text=>this.tell('Toàn màn hình',text),signal);full.classList.add('hide-xs');
  this.places=PLACES.map(([place,label])=>act('go/'+place,'<span>'+label+'</span>'+(place==='social'?'<b class="jb-count" hidden></b>':''),()=>actions.go(place)));
  this.community=this.places[2]!;
  const nav=block('nav','','',...this.places);nav.ariaLabel='Khu vực';
  this.header.append(block('div','brand',nightIcon('logo')+'<b>JERRY<small>BADMINTON</small></b>'),nav,block('div','flex','',this.soundButton,full,this.gear,this.profile));
  // It moves from menu to menu, which would start its entrance again.
  this.header.addEventListener('animationend',e=>{if(e.target===this.header)this.header.classList.remove('is-new');},{signal});
  ui.append(this.backdrop,this.fx,this.tip);
  ui.addEventListener('pointerover',e=>{
   const b=this.button(e);
   if(b&&e.pointerType==='mouse'&&!b.contains(e.relatedTarget as Node|null)&&performance.now()-this.hovered>HOVER_MS){actions.sound('hover');this.hovered=performance.now();}
  },{signal});
  ui.addEventListener('pointerdown',e=>{const b=this.button(e);if(b)this.ripple(b,e);},{signal});
  // Before the press takes effect, which may replace the button.
  ui.addEventListener('click',e=>{
   const b=this.button(e);if(!b)return;
   this.pointer=e.detail>0;
   if(this.menu?.contains(b)&&!b.closest('dialog')){if(b.matches('.jb-return,[data-a=back],[data-a=done]'))this.openers.delete(this.menu);else if(b.dataset.a)this.openers.set(this.menu,b.dataset.a);}
   if(!b.matches('[data-a=sound],[data-a=test]'))actions.sound(b.matches('.jb-return,[data-a=close]')?'back':b.dataset.a==='play'?'start':b.matches('[aria-pressed],[data-a^="tab/"]')?'click':'sweep');
  },{capture:true,signal});
  ui.addEventListener('change',e=>{if(e.target instanceof HTMLInputElement&&e.target.type==='range')actions.sound('click');},{signal});
  addEventListener('keydown',e=>this.key(e),{signal});
  // The online menus keep their keys from the game, so their arrows are taken on the way in.
  addEventListener('keydown',e=>{if(WAYS[e.key]&&e.target instanceof Element&&e.target.closest('.jb-online'))this.key(e);},{capture:true,signal});
 }
 /** Put arena and header behind and over `menu`; null while the court is on screen. `limited`: nothing in the header leads away from this menu. */
 show(menu:HTMLElement|null,view:StageView='home',limited=false):void{
  const moved=menu!==this.menu;
  this.menu=menu;this.backdrop.hidden=this.fx.hidden=!menu;
  if(moved)this.dialog.close();
  if(!menu){this.stage?.stop();this.tip.classList.remove('visible');this.header.remove();this.openers=new WeakMap();return;}
  if(this.header.parentElement!==menu)menu.prepend(this.header);
  this.ui.classList.toggle('jb-limited',limited);this.ui.classList.toggle('jb-dim',menu.querySelector('.jb-full')!==null);
  this.look(view);this.stage?.start();
  if(!moved)return;
  this.slash();
  if(this.pointer||document.activeElement!==document.body)return;
  const key=this.openers.get(menu),opener=key&&menu.querySelector<HTMLElement>('[data-a="'+CSS.escape(key)+'"]');
  (opener||menu.querySelector<HTMLElement>('.jb-return'))?.focus({preventScroll:true});
 }
 /** Follow a menu that shows several screens. `drill` is the stroke on the training screen. */
 look(view:StageView,drill?:number):void{
  this.stage?.look(view,drill);
  this.ui.classList.toggle('jb-subpage',view!=='home');this.ui.classList.toggle('jb-wide',view==='match'||view==='settings'||view==='online');
  this.places.forEach((b,i)=>{b.ariaCurrent=PLACES[i]![0]===view?'page':null;});this.gear.ariaCurrent=view==='settings'?'page':null;
 }
 /** Character, clothes and court on stage. */
 dress(id:CharacterId,outfit:Outfit,court:CourtVisualId):void{
  this.stage?.setCourt(court);void this.stage?.show(id,outfit);
  if(this.ui.classList.contains('jb-fallback'))this.loaded();
 }
 /** Take over sound and motion from the settings. */
 settings({sound,motion}:{sound:boolean;motion:boolean}):void{
  config.menu.motion=motion;this.ui.classList.toggle('jb-still',!motion);this.stage?.refresh();
  this.soundButton.innerHTML=nightIcon(sound?'sound':'muted');this.soundButton.ariaPressed=String(sound);
  this.soundButton.ariaLabel=this.soundButton.title=sound?'Tắt âm thanh':'Bật âm thanh';
 }
 /** Told in a dialog over the open menu: longer than a toast can say. */
 tell(title:string,text:string):void{
  if(!this.menu)return;
  this.dialog.close();this.menu.append(this.dialog);ask(this.dialog,title,text,act('close','Đã hiểu',()=>this.dialog.close(),'primary'));
 }
 toast(text:string):void{
  this.tip.textContent=text;this.tip.classList.add('visible');
  clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>this.tip.classList.remove('visible'),TOAST_MS);
 }
 /** The light that crosses the screen with every change. */
 slash():void{this.flash(block('i','slash'));}
 dispose():void{this.events.abort();clearTimeout(this.toastTimer);this.stage?.dispose();}

 private button(e:Event):HTMLButtonElement|null{return e.target instanceof Element?e.target.closest<HTMLButtonElement>('.jb-night button:enabled'):null;}
 private ripple(b:HTMLElement,e:PointerEvent):void{
  const mark=block('i','ripple'),box=b.getBoundingClientRect();
  mark.style.left=(e.clientX||box.left+box.width/2)+'px';mark.style.top=(e.clientY||box.top+box.height/2)+'px';this.flash(mark);
 }
 private flash(mark:HTMLElement):void{if(!config.menu.motion||!this.menu)return;this.fx.append(mark);setTimeout(()=>mark.remove(),FLASH_MS);}
 private fallback():void{this.ui.classList.remove('jb-lit');this.ui.classList.add('jb-fallback');this.loaded();}
 private loaded():void{requestAnimationFrame(()=>document.getElementById('boot-loading')?.remove());}
 private key(e:KeyboardEvent):void{
  const {menu}=this,{target}=e;
  if(!menu||menu.hidden||e.defaultPrevented||e.isComposing||document.querySelector('dialog[open],.jb-community-drawer:not([hidden])'))return;
  const home=menu.querySelector<HTMLElement>('.hero'),idle=target===document.body;
  if(e.key==='Escape'){
   const back=menu.querySelector<HTMLElement>('.jb-return');
   if(!e.repeat&&back?.checkVisibility()){e.preventDefault();back.click();}
   return;
  }
  if(e.key==='Enter'&&idle&&home){e.preventDefault();if(!e.repeat)home.querySelector<HTMLElement>('[data-a=play]')!.click();return;}
  const way=WAYS[e.key];
  if(!way||!(target instanceof Element)||target.matches('input,select,textarea'))return;
  if(idle&&home&&way[1]){e.preventDefault();home.querySelector<HTMLElement>(way[1]>0?'[data-a=next]':'[data-a=prev]')!.click();return;}
  const all=[...menu.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled,a[href]')].filter(b=>b!==target&&b.checkVisibility({visibilityProperty:true}));
  const next=idle?all.find(b=>b.closest('.panel'))??all[0]:all[pickNext(target.getBoundingClientRect(),all.map(b=>b.getBoundingClientRect()),way[0])];
  if(next){e.preventDefault();next.focus();this.actions.sound('hover');}
 }
}

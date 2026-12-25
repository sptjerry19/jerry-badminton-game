import * as THREE from 'three';
import {loadCharacterTemplate} from '../player/CharacterLoader';
import {defaultOutfit,effectSlots,forSale,wardrobeItem,wardrobeItems,wardrobeLabels,wardrobeSlots,wearable,type Outfit,type WardrobeItem,type WardrobeSlot} from '../wardrobe/WardrobeCatalog';
import {balanceFor,type Wardrobe,type WardrobeAccess} from '../wardrobe/WardrobeStore';
import {gameDown,gameErrorText} from '../online/gameApi';
import {JbamError} from '../social/JbamClient';
import {MenuPanel,menuButton} from './MainMenu';

import {icon,sprite,topbar,account,coins} from './Visuals';
const art:Record<string,number>={
 'racket-a':6,'racket-b':7,'racket-c':7,'racket-d':7,'shirt-a':8,'shirt-b':9,'shirt-preview':10,'shirt-c':11,
 'shoes-a':12,'shoes-b':13,'shoes-c':13,'pants-a':14,'pants-b':15,'pants-c':15,
};
import { FittingViewer } from './FittingViewer';
/** The device asks for less motion; then a match leaves the effects of items out. */
const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')??{matches:false};
const STILL='Thiết bị đang chọn giảm chuyển động nên hiệu ứng không hiện khi thi đấu.';
const BAD_NAME='Đặt tên bộ khác (tối đa 40 ký tự) và kiểm tra số bộ đã lưu.';
/** Refusals of the match server. */
const PROBLEMS:Record<string,string>={
 owned:'Bạn đã sở hữu món này.','not-enough-coins':'Không đủ xu để mua món này.','not-for-sale':'Món này đã ngừng bán.',
 'catalog-changed':'Cửa hàng vừa cập nhật. Hãy tải lại trang rồi mua.','ticket-used':'Lượt mua này không còn dùng được. Hãy mua lại.',
 'not-owned':'Bộ này có món bạn chưa sở hữu hoặc đã ngừng dùng.','presets-full':'Đã đủ số bộ được lưu.',
 'preset-name':BAD_NAME,
};
/** Allow the existing game to supply a cached canonical GLB and its guest selection. */
export interface WardrobeMenuActions{
 guest():string;
 name():string;
 avatar():string;
 back():void;
 applied?(value:WardrobeAccess):void;
 template?():Promise<THREE.Group>;
}

/** A real fitting room; only explicitly applied owned items reach the match. */
export class WardrobeMenu extends MenuPanel{
 shop=false;
 private featured=false;
 private selected:WardrobeItem=wardrobeItems.find(forSale)!;
 private readonly dialog=document.createElement('dialog');
 private readonly buyButton=menuButton('',()=>this.confirmPurchase());
 private readonly tryButton=menuButton('Thử đồ',()=>{this.trialFromShop=true;this.shop=false;this.slot=this.selected.slot;this.render();});
 private trialFromShop=false;
 back(){
  if(this.trialFromShop){
   this.trialFromShop=false;this.shop=true;this.select(this.selected);
  }else this.actions.back();
 }
 private owner='default';
 private access:WardrobeAccess;
 /** A change is on its way to the server. */
 private busy=false;
 /** Changes each time the menu opens, so an answer for an earlier visit is not shown. */
 private visit=0;
 /** What the status line was asked to say last. */
 private message='';
 private draft:Outfit=defaultOutfit();
 private slot:WardrobeSlot='racket';
 private viewer:FittingViewer|null=null;
 private loading=false;private ready=false;private disposed=false;
 private readonly canvas=document.createElement('canvas');
 private readonly angle=document.createElement('input');
 private readonly retry:HTMLButtonElement;
 private readonly tabs=document.createElement('div');
 private readonly choices=document.createElement('div');
 private readonly status=document.createElement('p');
 private readonly appliedButton:HTMLButtonElement;
 private readonly saveButton:HTMLButtonElement;
 private readonly preset=document.createElement('select');
 private readonly name=document.createElement('input');

 constructor(parent:HTMLElement,private readonly wardrobe:(owner:string)=>Wardrobe,private readonly actions:WardrobeMenuActions){
  super(parent,'Kho đồ · Kai');
  this.access=wardrobe('default').open('default');
  this.el.classList.add('jb-wardrobe');this.el.dataset.ready='false';
  this.content.innerHTML=topbar('Trang bị',sprite(2));
  this.content.querySelector<HTMLElement>('.jb-return')!.onclick=()=>this.back();
  const grid=document.createElement('div');grid.className='jb-fitting-grid';
  const stage=document.createElement('div');stage.className='jb-fitting';this.canvas.setAttribute('aria-label','Mẫu Kai 3D đang mặc thử');
  this.angle.type='range';this.angle.min='-180';this.angle.max='180';this.angle.value='0';this.angle.setAttribute('aria-label','Góc xoay mẫu Kai');
  const turn=document.createElement('label');turn.className='jb-fit-turn';turn.append('↶　KAI',this.angle,'↷');
  this.retry=menuButton('Thử tải lại mẫu',()=>{void this.startViewer();});this.retry.hidden=true;
  stage.append(this.canvas,turn,this.retry);
  this.tabs.className='jb-fit-tabs';this.choices.className='jb-fit-choices';
  this.status.className='jb-fit-status';this.status.setAttribute('role','status');
  const buttons=document.createElement('div');buttons.className='jb-fit-actions';
  this.appliedButton=menuButton('✓　Áp dụng',()=>this.applyDraft());this.appliedButton.dataset.action='apply';
  const cancel=menuButton('Hoàn tác',()=>{this.draft={...this.access.equipped};this.render('Đã trở về bộ đang trang bị.');});
  cancel.dataset.action='undo';
  buttons.append(this.appliedButton,cancel);
  const profiles=document.createElement('div');profiles.className='jb-fit-presets';
  this.preset.setAttribute('aria-label','Bộ đã lưu');this.preset.dataset.wardrobePresets='';
  const restore=menuButton('Mặc bộ',()=>this.restore());restore.dataset.action='restore';
  this.name.type='text';this.name.maxLength=40;this.name.placeholder='Tên bộ mới';this.name.setAttribute('aria-label','Tên bộ mới');
  this.saveButton=menuButton('Lưu bộ',()=>this.save());this.saveButton.dataset.action='save';
  profiles.append(this.preset,restore,this.name,this.saveButton);
  const fitting=document.createElement('div');
  this.appliedButton.className='jb-primary';
  fitting.className='jb-inventory';
  fitting.append(this.tabs,this.choices,profiles,buttons,this.status);
  const checkout=document.createElement('div');checkout.className='jb-checkout';
  this.buyButton.className='jb-primary';
  checkout.append(this.tryButton,this.buyButton);
  stage.append(checkout);
  grid.append(stage,fitting);
  this.content.append(grid,this.dialog);
 }

 /** Open from the currently selected guest, resetting any uncommitted fitting. */
 override show():void{
  // It was confirming for who was here before.
  this.dialog.close();
  this.owner=this.actions.guest();this.access=this.store.open(this.owner);this.visit++;this.busy=false;
  this.trialFromShop=false;this.featured=this.shop;
  this.selected=wardrobeItems.find(item=>forSale(item)&&!this.access.purchased.includes(item.id))??wardrobeItems.find(forSale)!;
  this.draft={...this.access.equipped};
  if(this.shop)this.draft={...this.draft,[this.selected.slot]:this.selected.id};
  this.slot='shirt';this.name.value='';
  super.show();this.render(this.notice());
  if(!this.ready)void this.startViewer();
 }

 override hide():void{
  // While the model loads, or without the server, the status line speaks of that instead.
  if(!this.el.hidden&&this.ready&&!this.access.warning&&this.access.repaired.length)this.store.told?.(this.owner);
  super.hide();
 }

 /** Show news about the open wardrobe. What is being tried on stays. */
 refresh():void{
  if(this.busy)return;
  const {equipped,warning}=this.access,trial=wardrobeSlots.some(slot=>this.draft[slot]!==equipped[slot]),was=this.notice();
  this.access=this.store.open(this.owner);
  if(!trial)this.draft={...this.access.equipped};
  this.render(this.message===was||warning!==this.access.warning?'':this.message);
 }
 private get store():Wardrobe{return this.wardrobe(this.owner);}
 /** Make a change. A guest's is done at once, a member's when the server agrees. */
 private async commit(work:()=>WardrobeAccess|Promise<WardrobeAccess>,done:(access:WardrobeAccess)=>void,problem='Không thực hiện được lúc này. Hãy thử lại.'):Promise<void>{
  if(this.busy)return;
  const visit=this.visit,held=document.activeElement;
  this.busy=true;
  try{
   const answer=work();
   if(answer instanceof Promise)this.render('Đang lưu…');
   const access=await answer;
   if(visit!==this.visit)return;
   this.busy=false;this.access=access;done(access);this.refocus(held);
  }catch(error){
   if(visit!==this.visit)return;
   this.busy=false;this.access=this.store.open(this.owner);
   this.render(gameDown(error)?'Chưa làm được lúc này vì không kết nối được máy chủ. Thử lại không bị trừ xu hai lần.':error instanceof JbamError?gameErrorText(error,PROBLEMS):problem);
   this.refocus(held);
  }
 }
 /** The pressed button was off for a moment and may stay so: keyboard focus goes back to it or on to one nearby. */
 private refocus(held:Element|null):void{
  if(!(held instanceof HTMLButtonElement)||!this.el.contains(held)||(document.activeElement!==held&&document.activeElement!==document.body))return;
  (held.disabled?this.shop?this.tryButton:this.tabs.querySelector<HTMLElement>('[aria-pressed=true]'):held)?.focus({preventScroll:true});
 }

 /** Release the fitting renderer independently of the match renderer. */
 dispose():void{this.disposed=true;this.viewer?.dispose();}

 private notice():string{
  if(this.access.warning==='offline')return 'Không kết nối được máy chủ. Đây là bộ đồ lưu gần nhất, chưa mua hay đổi được.';
  if(this.access.repaired.length)return (this.access.coins===undefined?'Đã dùng mặc định ở ô không còn trong danh mục: ':'Đồ mua bằng ví cũ hoặc ví khách, kể cả phụ kiện, không chuyển sang tài khoản. Đã về mặc định: ')+this.access.repaired.map(slot=>wardrobeLabels[slot]).join(', ')+'.';
  if(this.access.warning==='corrupt')return 'Bản lưu kho đồ lỗi. Đang hiển thị bộ mặc định.';
  if(this.access.warning==='session-only')return 'Không thể lưu vào trình duyệt. Bộ đồ chỉ giữ trong phiên này.';
  return '';
 }
 private async startViewer():Promise<void>{
  if(this.disposed||this.ready||this.loading)return;
  this.loading=true;this.retry.hidden=true;this.status.textContent='Đang tải mẫu Kai…';
  try{
   this.viewer??=new FittingViewer(this.canvas,this.angle);
   const template=await (this.actions.template?this.actions.template():loadCharacterTemplate(import.meta.env.BASE_URL+'models/athlete.glb'));
   if(this.disposed)return;
   await this.viewer.load(template);
   if(this.disposed)return;
   this.ready=true;this.el.dataset.ready='true';this.render(this.notice()||'Mẫu Kai đã sẵn sàng.');
  }catch{
   this.retry.hidden=false;this.status.textContent='Không tải được mẫu Kai. Hãy thử lại trước khi áp dụng.';
  }finally{this.loading=false;}
 }
 private render(message=''):void{
  this.message=message;
  // Rebuilding the lists drops the focused button, so give keyboard focus back to its replacement.
  const lists=[this.tabs,this.choices],held=lists.map(list=>[...list.children].indexOf(document.activeElement!));
  const worn=this.shop?this.selected.slot:this.slot,effect=effectSlots.find(slot=>slot===worn);
  this.viewer?.fit(this.draft,effect);
  this.el.classList.toggle('jb-shop',this.shop);
  this.content.querySelector('h1')!.innerHTML=this.shop?sprite(3)+'Cửa hàng':sprite(2)+'Trang bị';
  const balance=balanceFor(this.access);
  account(this.content.querySelector('.jb-account')!,this.actions.name(),this.actions.avatar(),this.shop?balance:undefined);
  const chosen=()=>this.tabs.querySelector('[aria-pressed=true]'),before=chosen()?.textContent,scrolled=this.tabs.scrollLeft;
  this.tabs.replaceChildren();
  if(this.shop){
   const featured=menuButton('★ Nổi bật',()=>{this.featured=true;this.render();});
   featured.setAttribute('aria-pressed',String(this.featured));this.tabs.append(featured);
  }
  for(const slot of ['shirt','pants','shoes','racket','wristband','headband','socks',...effectSlots] as const){
   const tab=menuButton('',()=>{
    this.slot=slot;this.featured=false;
    const item=wardrobeItems.find(item=>item.slot===slot&&forSale(item));
    if(this.shop&&item)this.select(item);else this.render();
   });
   tab.innerHTML=icon(slot)+wardrobeLabels[slot];tab.dataset.slot=slot;
   tab.setAttribute('aria-pressed',String((!this.shop||!this.featured)&&this.slot===slot));this.tabs.append(tab);
  }
  // One row that scrolls: a newly chosen tab comes into view, else it stays where the player left it.
  this.tabs.scrollLeft=scrolled;
  if(chosen()?.textContent!==before)chosen()?.scrollIntoView({block:'nearest',inline:'nearest'});
  const owned=(id:string)=>this.access.purchased.includes(id);
  const choices=wardrobeItems.filter(item=>(!item.retired||owned(item.id))&&(this.shop?item.price&&(this.featured||item.slot===this.slot):item.slot===this.slot));
  this.choices.replaceChildren(...choices.map(item=>{
    const button=menuButton('',()=>this.select(item));
    const wearing=this.access.equipped[item.slot]===item.id;
    const active=this.shop?this.selected.id===item.id:this.draft[item.slot]===item.id;
    button.dataset.item=item.id;button.setAttribute('aria-pressed',String(active));
    const price=item.price&&!owned(item.id);
    const info=this.shop?(price?coins(item.price!):'Đã sở hữu'):wearing?'Đang mặc':active?'Đang thử':price?icon('lock'):'';
    button.innerHTML=(item.id in art?sprite(art[item.id]):'<i aria-hidden="true" class="jb-tinted" style="color:'+item.swatch+'">'+icon(item.slot)+'</i>')+'<span>'+item.name.split(' · ').at(-1)+'</span><small>'+info+'</small>';
    return button;
  }));
  lists.forEach((list,i)=>(list.children[held[i]!] as HTMLElement|undefined)?.focus({preventScroll:true}));
  // While the balance is not known the server says whether it is enough.
  const price=this.selected.price!,short=balance!==null&&balance<price;
  this.buyButton.disabled=this.busy||owned(this.selected.id)||short;
  this.buyButton.innerHTML=owned(this.selected.id)?'Đã mua':short?'Thiếu xu':'Mua '+coins(price);
  const currentPreset=this.preset.value;
  this.preset.replaceChildren(...this.access.presets.map(p=>new Option(p.label,p.id)));
  if(this.access.presets.some(p=>p.id===currentPreset))this.preset.value=currentPreset;
  const forbidden=wardrobeSlots.some(slot=>!wearable(wardrobeItem(slot,this.draft[slot]),this.access.purchased));
  const pending=wardrobeSlots.some(slot=>this.draft[slot]!==this.access.equipped[slot]);
  this.appliedButton.disabled=this.busy||!this.ready||forbidden||!pending;
  this.saveButton.disabled=this.busy||!this.ready||pending;
  this.el.dataset.trial=String(pending);
  this.status.textContent=this.shop?(message||(effect&&still.matches?STILL:this.notice())):forbidden?'Món chưa sở hữu. Chỉ có thể mặc thử.':
   message||(!this.ready?'Đang tải mẫu Kai…':effect&&still.matches&&!pending?STILL:pending?'Đang mặc thử, chưa đổi trang bị.':this.notice());
 }
 private select(item:WardrobeItem):void{
  if(this.shop)this.selected=item;
  this.draft={...(this.shop?this.access.equipped:this.draft),[item.slot]:item.id};
  this.render();
 }
 private confirmPurchase(){
  // Whoever is signed in at the click, only this owner may pay.
  const {owner,store,selected:item}=this;
  const question=document.createElement('p');
  question.textContent='Mua '+item.name+' với '+item.price?.toLocaleString('vi-VN')+' xu trong game?';
  this.dialog.replaceChildren(question,menuButton('Hủy',()=>this.dialog.close()),menuButton('Xác nhận',()=>{
   this.dialog.close();
   void this.commit(()=>store.buy(owner,item.id),()=>this.render(this.notice()||'Đã mua. Chọn Thử đồ để trang bị.'));
  }));
  this.dialog.showModal();
 }
 private applyDraft():void{
  if(this.appliedButton.disabled)return;
  void this.commit(()=>this.store.apply(this.owner,this.draft),access=>{
   this.trialFromShop=false;this.actions.applied?.(access);
   this.render(this.notice()||(access.persisted?'Đã áp dụng và lưu bộ đang mặc.':'Đã áp dụng bộ đang mặc.'));
  });
 }
 private restore():void{
  if(!this.ready)return;
  void this.commit(()=>this.store.restore(this.owner,this.preset.value),access=>{
   this.draft={...access.equipped};
   this.actions.applied?.(access);this.render(this.notice()||'Đã mặc bộ đã lưu.');
  });
 }
 private save():void{
  if(this.saveButton.disabled)return;
  void this.commit(()=>this.store.savePreset(this.owner,this.name.value),access=>{
   this.name.value='';this.render(this.notice()||'Đã lưu bộ.');
   this.preset.value=access.presets.at(-1)?.id??this.preset.value;
  },BAD_NAME);
 }
}

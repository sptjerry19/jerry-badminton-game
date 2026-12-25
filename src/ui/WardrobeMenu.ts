import * as THREE from 'three';
import {loadCharacterTemplate} from '../player/CharacterLoader';
import {defaultOutfit,wardrobeItem,wardrobeItems,wardrobeLabels,type Outfit,type WardrobeItem,type WardrobeSlot} from '../wardrobe/WardrobeCatalog';
import {balanceFor,optionalSlot,outfitSlots,WardrobeStore,type WardrobeAccess} from '../wardrobe/WardrobeStore';
import {economyText,type Economy} from '../economy/Economy';
import {config} from '../game/GameConfig';
import {MenuPanel,menuButton} from './MainMenu';

import {icon,sprite,topbar,account,coins} from './Visuals';
const art:Record<string,number>={
 'racket-a':6,'racket-b':7,'racket-c':7,'racket-d':7,'shirt-a':8,'shirt-b':9,'shirt-preview':10,'shirt-c':11,
 'shoes-a':12,'shoes-b':13,'shoes-c':13,'pants-a':14,'pants-b':15,'pants-c':15,
};
/** Clothes in the order of the tabs; slots an outfit may leave empty come last. */
const tabSlots:readonly WardrobeSlot[]=['shirt','pants','shoes','racket',...outfitSlots.filter(optionalSlot)];
const picture=(item:WardrobeItem):string=>item.id in art?sprite(art[item.id]!):'<i class="jb-item-icon" style="color:'+item.swatch+'">'+icon(item.slot)+'</i>';
import { FittingViewer } from './FittingViewer';
/** Allow the existing game to supply a cached canonical GLB and its guest selection. */
export interface WardrobeMenuActions{
 /** Sells to members; guests buy from the purse on this device. */
 economy:Economy;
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
 private selected=wardrobeItems.find(item=>item.price)!;
 private readonly dialog=document.createElement('dialog');
 private readonly buyButton=menuButton('',()=>this.confirmPurchase());
 private trialFromShop=false;
 private buying=false;
 private message='';
 back(){
  if(this.trialFromShop){
   this.trialFromShop=false;this.shop=true;this.select(this.selected);
  }else this.actions.back();
 }
 private owner='default';
 private access:WardrobeAccess;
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

 constructor(parent:HTMLElement,private readonly store:WardrobeStore,private readonly actions:WardrobeMenuActions){
  super(parent,'Kho đồ · Kai');
  this.access=store.open('default');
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
  checkout.append(menuButton('Thử đồ',()=>{this.trialFromShop=true;this.shop=false;this.slot=this.selected.slot;this.render();}),this.buyButton);
  stage.append(checkout);
  grid.append(stage,fitting);
  this.content.append(grid,this.dialog);
 }

 /** Open from the currently selected guest, resetting any uncommitted fitting. */
 override show():void{
  this.owner=this.actions.guest();this.access=this.store.open(this.owner);
  this.trialFromShop=false;this.featured=this.shop;
  this.selected=wardrobeItems.find(item=>item.price&&!this.access.purchased.includes(item.id))??wardrobeItems.find(item=>item.price)!;
  this.draft={...this.access.equipped};
  if(this.shop)this.draft={...this.draft,[this.selected.slot]:this.selected.id};
  this.slot='shirt';this.name.value='';
  super.show();this.render(this.notice());
  if(!this.ready)void this.startViewer();
 }
 /** Take in what Jbam told of the member while the menu is open, keeping what is being tried on. */
 refresh():void{
  const {equipped}=this.access,access=this.store.open(this.owner);
  for(const slot of outfitSlots)if(this.draft[slot]===equipped[slot])this.draft=this.dressed(this.draft,slot,access.equipped[slot]);
  this.access=access;
  this.render(this.actions.economy.failed?'':this.message);
 }

 /** Release the fitting renderer independently of the match renderer. */
 dispose():void{this.disposed=true;this.viewer?.dispose();}

 private notice():string{
  if(this.access.repaired.length)return 'Đã dùng mặc định ở ô không còn trong danh mục: '+this.access.repaired.map(slot=>wardrobeLabels[slot]).join(', ')+'.';
  if(this.access.warning==='corrupt')return 'Bản lưu kho đồ lỗi. Đang hiển thị bộ mặc định.';
  if(this.access.warning==='session-only')return 'Không thể lưu vào trình duyệt. Bộ đồ chỉ giữ trong phiên này.';
  if(this.actions.economy.member&&this.actions.economy.failed)return 'Chưa kết nối được với Jbam. Bộ đồ lưu trên máy này và sẽ tự gửi sau.';
  return '';
 }
 private dressed(outfit:Outfit,slot:WardrobeSlot,id:string|undefined):Outfit{
  const {[slot]:_,...rest}=outfit;
  return (id===undefined?rest:{...rest,[slot]:id}) as Outfit;
 }
 /** Price today, or undefined when the item is not for sale. Jbam sets a member's prices. */
 private price(item:WardrobeItem):number|undefined{
  const {state}=this.actions.economy;
  return state&&item.price?state.catalogue.prices[item.id]:item.price;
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
  this.viewer?.fit(this.draft);
  this.el.classList.toggle('jb-shop',this.shop);
  this.content.querySelector('h1')!.innerHTML=this.shop?sprite(3)+'Cửa hàng':sprite(2)+'Trang bị';
  const balance=balanceFor(this.access);
  account(this.content.querySelector('.jb-account')!,this.actions.name(),this.actions.avatar(),this.shop?balance??'…':undefined);
  this.tabs.replaceChildren();
  if(this.shop){
   const featured=menuButton('',()=>{this.featured=true;this.render();});
   featured.innerHTML='★<span>Nổi bật</span>';featured.title='Nổi bật';featured.setAttribute('aria-label','Nổi bật');
   featured.setAttribute('aria-pressed',String(this.featured));this.tabs.append(featured);
  }
  for(const slot of tabSlots){
   const tab=menuButton('',()=>{
    this.slot=slot;this.featured=false;
    if(this.shop)this.select(wardrobeItems.find(item=>item.slot===slot&&item.price)!);
    else this.render();
   });
   tab.innerHTML=icon(slot)+'<span>'+wardrobeLabels[slot]+'</span>';tab.dataset.slot=slot;
   tab.title=wardrobeLabels[slot];tab.setAttribute('aria-label',wardrobeLabels[slot]);
   tab.setAttribute('aria-pressed',String((!this.shop||!this.featured)&&this.slot===slot));this.tabs.append(tab);
  }
  const owned=(id:string)=>this.access.purchased.includes(id);
  const choices=wardrobeItems.filter(item=>this.shop?item.price&&(this.featured||item.slot===this.slot)&&(owned(item.id)||this.price(item)):item.slot===this.slot);
  this.choices.replaceChildren(...(this.shop||!optionalSlot(this.slot)?[]:[this.emptyChoice()]),...choices.map(item=>{
    const button=menuButton('',()=>this.select(item));
    const wearing=this.access.equipped[item.slot]===item.id;
    const active=this.shop?this.selected.id===item.id:this.draft[item.slot]===item.id;
    button.dataset.item=item.id;button.setAttribute('aria-pressed',String(active));
    const price=item.price&&!owned(item.id);
    const info=this.shop?(price?coins(this.price(item)!):'Đã sở hữu'):wearing?'Đang mặc':active?'Đang thử':price?icon('lock'):'';
    button.innerHTML=picture(item)+'<span>'+item.name.split(' · ').at(-1)+'</span><small>'+info+'</small>';
    return button;
  }));
  lists.forEach((list,i)=>(list.children[held[i]!] as HTMLElement|undefined)?.focus({preventScroll:true}));
  const price=this.price(this.selected),missing=price===undefined||balance===null;
  this.buyButton.disabled=this.buying||owned(this.selected.id)||missing||balance<price;
  this.buyButton.innerHTML=owned(this.selected.id)?'Đã mua':this.buying?'Đang mua…':missing?'Chưa mua được':balance<price?'Thiếu xu':'Mua '+coins(price);
  const currentPreset=this.preset.value;
  this.preset.replaceChildren(...this.access.presets.map(p=>new Option(p.label,p.id)));
  if(this.access.presets.some(p=>p.id===currentPreset))this.preset.value=currentPreset;
  const forbidden=outfitSlots.some(slot=>{const id=this.draft[slot];return id!==undefined&&!wardrobeItem(slot,id)?.owned&&!owned(id);});
  const pending=outfitSlots.some(slot=>this.draft[slot]!==this.access.equipped[slot]);
  this.appliedButton.disabled=!this.ready||forbidden||!pending;
  this.saveButton.disabled=!this.ready||pending;
  this.el.dataset.trial=String(pending);
  // The player switched shuttle trails off, so trying one on shows nothing.
  const hidden=this.draft['trail' as WardrobeSlot]!==undefined&&(this.shop?this.selected.slot:this.slot)==='trail' as WardrobeSlot&&(config.fx as {trail?:boolean}).trail===false;
  if(!message&&hidden)message='Vệt cầu đang tắt trong Cài đặt nên không hiện ở đây.';
  this.status.textContent=this.shop?(message||this.notice()):forbidden&&!hidden?'Món chưa sở hữu. Chỉ có thể mặc thử.':
   message||(!this.ready?'Đang tải mẫu Kai…':pending?'Đang mặc thử, chưa đổi trang bị.':this.notice());
 }
 /** Wear nothing in this slot. */
 private emptyChoice():HTMLButtonElement{
  const button=menuButton('',()=>{this.draft=this.dressed(this.draft,this.slot,undefined);this.render();});
  const active=this.draft[this.slot]===undefined;
  button.dataset.item='';button.setAttribute('aria-pressed',String(active));
  button.innerHTML='<i class="jb-item-icon">'+icon(this.slot)+'</i><span>Không dùng</span><small>'+(this.access.equipped[this.slot]===undefined?'Đang chọn':active?'Đang thử':'')+'</small>';
  return button;
 }
 private select(item:typeof this.selected):void{
  if(this.shop)this.selected=item;
  this.draft={...(this.shop?this.access.equipped:this.draft),[item.slot]:item.id};
  this.render();
 }
 private confirmPurchase(){
  const item=this.selected,price=this.price(item)!;
  const question=document.createElement('p');
  question.textContent='Mua '+item.name+' với '+price.toLocaleString('vi-VN')+' xu trong game?';
  this.dialog.replaceChildren(question,menuButton('Hủy',()=>this.dialog.close()),menuButton('Xác nhận',()=>{
   this.dialog.close();void this.purchase(item,price);
  }));
  this.dialog.showModal();
 }
 private async purchase(item:WardrobeItem,price:number):Promise<void>{
  const {owner}=this,{economy}=this.actions;
  let result='Đã mua. Chọn Thử đồ để trang bị.';
  this.buying=true;this.render();
  try{if(economy.member)await economy.buy(item.id,price);else this.store.buy(owner,item.id);}
  catch(error){result=economyText(error);}
  this.buying=false;
  // The member may have signed out meanwhile.
  if(owner!==this.owner)return;
  this.access=this.store.open(owner);this.render((economy.failed?'':this.notice())||result);
 }
 private applyDraft():void{
  if(this.appliedButton.disabled)return;
  this.access=this.store.apply(this.owner,this.draft);this.trialFromShop=false;this.actions.applied?.(this.access);
  this.render(this.notice()||(this.access.persisted?'Đã áp dụng và lưu bộ đang mặc.':'Đã áp dụng bộ đang mặc.'));
 }
 private restore():void{
  if(!this.ready)return;
  this.access=this.store.restore(this.owner,this.preset.value);this.draft={...this.access.equipped};
  this.actions.applied?.(this.access);this.render(this.notice()||'Đã mặc bộ đã lưu.');
 }
 private save():void{
  if(this.saveButton.disabled)return;
  try{
   this.access=this.store.savePreset(this.owner,this.name.value);
   this.name.value='';this.render(this.notice()||'Đã lưu bộ.');
   this.preset.value=this.access.presets.at(-1)?.id??this.preset.value;
  }catch{this.status.textContent='Đặt tên bộ khác (tối đa 40 ký tự) và kiểm tra số bộ đã lưu.';}
 }
}

import './screens.css';
import {defaultOutfit,wardrobeItems,wardrobeLabels,type Outfit,type WardrobeItem,type WardrobeSlot} from '../wardrobe/WardrobeCatalog';
import {balanceFor,optionalSlot,outfitSlots,WardrobeStore,type WardrobeAccess} from '../wardrobe/WardrobeStore';
import {economyText,type Economy} from '../economy/Economy';
import {config} from '../game/GameConfig';
import {MenuPage} from './MainMenu';
import {act,ask,block,draw,foot,nightIcon,primary,row,tabs,tile} from './NightParts';
import {icon,coins} from './Visuals';
/** Clothes in the order of the tabs; slots an outfit may leave empty come last. */
const SLOTS:readonly WardrobeSlot[]=['shirt','pants','shoes','racket',...outfitSlots.filter(optionalSlot)];
const swatch=(slot:WardrobeSlot,colour='#24405f')=>'<div class="swatch" style="background:'+colour+'">'+(slot==='shirt'?nightIcon('kit'):icon(slot))+'</div>';
const TRAIL='trail' as WardrobeSlot;
export interface WardrobeMenuActions{
 /** Sells to members; guests buy from the purse on this device. */
 economy:Economy;
 guest():string;
 name():string;
 back():void;
 applied?(value:WardrobeAccess):void;
 /** Dress the athlete on stage. */
 wear(outfit:Outfit):void;
}

/** Wardrobe and shop. What the player owns is put on at once; the rest is only tried on until it is bought. */
export class WardrobeMenu extends MenuPage{
 shop=false;
 private readonly host=block('div','jb-screen');
 private readonly dialog=document.createElement('dialog');
 private readonly over:HTMLElement;
 /** Stays while the screen around it is drawn anew, so that screen readers read what it says. */
 private readonly status=block('span','muted');
 private owner='default';
 private access:WardrobeAccess;
 private draft:Outfit=defaultOutfit();
 /** Open tab. In the wardrobe the last one holds the saved outfits, in the shop the first one everything on sale. */
 private tab=0;
 private selected:WardrobeItem|null=null;
 private buying=false;
 private message='';
 private presetName='';

 constructor(parent:HTMLElement,private readonly store:WardrobeStore,private readonly actions:WardrobeMenuActions){
  const over=block('span','over');
  super(parent,'Tủ đồ',()=>this.back(),over);this.over=over;
  this.access=store.open('default');
  this.el.classList.add('jb-wardrobe');this.status.role='status';this.content.append(this.host);this.el.append(this.dialog);
 }
 back():void{this.actions.back();}
 /** Open for the current profile, with nothing tried on. */
 override show():void{
  this.owner=this.actions.guest();this.access=this.store.open(this.owner);
  this.tab=0;this.selected=null;this.presetName='';this.message=this.notice();
  super.show();this.undo(true);
 }
 override hide():void{
  // What was only tried on stays in the shop.
  if(!this.el.hidden)this.actions.wear(this.access.equipped);
  this.dialog.close();super.hide();
 }
 /** Take in what Jbam told of the member while the menu is open, keeping what is being tried on. */
 refresh():void{
  const {equipped}=this.access,access=this.store.open(this.owner);
  for(const slot of outfitSlots)if(this.draft[slot]===equipped[slot])this.draft=this.dressed(this.draft,slot,access.equipped[slot]);
  this.access=access;
  if(this.el.hidden)return;
  this.actions.wear(this.draft);this.render(this.actions.economy.failed?this.notice():this.message);
 }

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
 private owned(item:WardrobeItem):boolean{return item.owned||this.access.purchased.includes(item.id);}
 /** Price today, or undefined when the item is not for sale. Jbam sets a member's prices. */
 private price(item:WardrobeItem):number|undefined{
  const {state}=this.actions.economy;
  return state&&item.price?state.catalogue.prices[item.id]:item.price;
 }
 private get slot():WardrobeSlot|undefined{return SLOTS[this.shop?this.tab-1:this.tab];}
 private undo(fresh=false):void{this.draft={...this.access.equipped};this.selected=null;this.actions.wear(this.draft);this.render(this.message,fresh);}
 /** Put this on. Nothing the player does not own is kept. */
 private pick(slot:WardrobeSlot,item?:WardrobeItem):void{
  this.draft=this.dressed(this.access.equipped,slot,item?.id);this.selected=item??null;
  this.actions.wear(this.draft);
  if(!item||this.owned(item))this.apply();
  else this.render(slot===TRAIL&&!config.fx.trail?'Vệt cầu đang tắt trong Cài đặt nên không hiện ở đây.':'');
 }
 private apply(message=''):void{
  this.access=this.store.apply(this.owner,this.draft);this.draft={...this.access.equipped};
  this.actions.applied?.(this.access);this.render(this.notice()||message);
 }
 private render(message='',fresh=false):void{
  this.message=message;
  const {shop,slot}=this,balance=balanceFor(this.access),trial=this.selected&&!this.owned(this.selected)?this.selected:null;
  this.title=shop?'Cửa hàng':'Tủ đồ';this.over.innerHTML=shop?coins(balance??'…'):slot==='shirt'?'Áo thi đấu':slot?wardrobeLabels[slot]:'Bộ đã lưu';
  const names=SLOTS.map(s=>wardrobeLabels[s]),screen=block('main','jb-part','',
   tabs(shop?['Tất cả',...names]:[...names,'Bộ đã lưu'],this.tab,i=>{this.tab=i;this.message='';this.undo();}),
   block('div','scroll','',...(shop||slot?[this.tiles(slot)]:this.presets())));
  screen.dataset.tab=String(this.tab);
  const note=message||(trial?(trial.description+' · đang mặc thử'):this.actions.name());
  const buttons=trial?[act('undo','Bỏ thử',()=>this.undo(),'secondary'),this.buyButton(trial,balance)]:[act('back','Xong',()=>this.back(),'secondary')];
  screen.append(foot(this.status,...buttons));
  draw(this.host,screen,fresh);
  if(this.status.textContent!==note)this.status.textContent=note;
 }
 private tiles(slot?:WardrobeSlot):HTMLElement{
  const items=wardrobeItems.filter(item=>(!slot||item.slot===slot)&&(!this.shop||item.price&&(this.owned(item)||this.price(item)))),grid=block('div','tiles');
  if(!this.shop&&slot&&optionalSlot(slot))grid.append(tile('item/',swatch(slot)+'<b>Không dùng</b>',0,this.draft[slot]===undefined,()=>this.pick(slot)));
  for(const item of items){
   const info=this.owned(item)?this.shop?'Đã sở hữu':'':coins(this.price(item)??'…'),name=item.name.split(' · ').at(-1);
   const b=tile('item/'+item.id,swatch(item.slot,item.swatch)+'<div><b>'+name+'</b>'+(info&&'<small>'+info+'</small>')+'</div>',grid.childElementCount,this.draft[item.slot]===item.id,()=>this.pick(item.slot,item));
   b.dataset.item=item.id;grid.append(b);
  }
  return grid;
 }
 private presets():HTMLElement[]{
  const input=block('input','');Object.assign(input,{type:'text',maxLength:40,placeholder:'Tên bộ mới',ariaLabel:'Tên bộ mới',value:this.presetName});
  input.dataset.a='preset-name';input.oninput=()=>{this.presetName=input.value;};
  return [...this.access.presets.map(p=>row(p.label,act('preset/'+p.id,'Mặc bộ '+nightIcon('next'),()=>{
   this.access=this.store.restore(this.owner,p.id);this.actions.applied?.(this.access);this.message=this.notice()||'Đã mặc bộ đã lưu.';this.undo();}))),
   row('Lưu bộ đang mặc',block('div','flex jb-preset','',input,act('save','Lưu bộ',()=>this.save(),'outline')))];
 }
 private save():void{
  try{this.access=this.store.savePreset(this.owner,this.presetName);this.presetName='';this.render(this.notice()||'Đã lưu bộ.');}
  catch{this.render('Đặt tên bộ khác (tối đa 40 ký tự) và kiểm tra số bộ đã lưu.');}
 }
 private buyButton(item:WardrobeItem,balance:number|null):HTMLButtonElement{
  const price=this.price(item),missing=price===undefined||balance===null,short=!missing&&balance<price;
  // A controller never lands on the last step of a purchase by itself.
  const b=primary('buy',this.buying?'Đang mua…':missing?'Chưa mua được':short?'Thiếu xu':'<span>Mua '+coins(price)+'</span>',()=>this.confirm(item,price!),'jb-buy');
  b.disabled=this.buying||missing||short;return b;
 }
 private confirm(item:WardrobeItem,price:number):void{
  this.dialog.className='jb-checkout';
  ask(this.dialog,'Xác nhận mua','Mua '+item.name+' với '+price.toLocaleString('vi-VN')+' xu trong game? Còn lại '+(balanceFor(this.access)!-price).toLocaleString('vi-VN')+' xu.',
   act('close','Hủy',()=>this.dialog.close(),'outline'),act('yes','Xác nhận',()=>{this.dialog.close();void this.purchase(item,price);},'primary'));
 }
 private async purchase(item:WardrobeItem,price:number):Promise<void>{
  const {owner}=this,{economy}=this.actions;
  let problem='';
  this.buying=true;this.render();
  try{if(economy.member)await economy.buy(item.id,price);else this.store.buy(owner,item.id);}
  catch(error){problem=economyText(error);}
  this.buying=false;
  // The member may have signed out meanwhile.
  if(owner!==this.owner)return;
  this.access=this.store.open(owner);
  // Still wearing it: it is theirs now, so it stays on.
  if(!problem&&!this.el.hidden&&this.selected===item&&this.owned(item))this.apply('Đã mua và mặc '+item.name+'.');
  else this.render((economy.failed?'':this.notice())||problem||'Đã mua '+item.name+'.');
 }
}

import {defaultOutfit,repairOutfit,wardrobeItems,wardrobeItem,wardrobeSlots,type Outfit,type WardrobeSlot} from './WardrobeCatalog';
import {isAccountProfile} from '../profile/GuestProfileStore';

type StoragePort=Pick<Storage,'getItem'|'setItem'>;
type Warning='corrupt'|'session-only';
export interface SavedOutfit {readonly id:string;readonly label:string;readonly outfit:Outfit}
export interface WardrobeAccess {
 readonly purchased:readonly string[];
 readonly equipped:Outfit;
 readonly presets:readonly SavedOutfit[];
 /** Members only: the coins Jbam last told of, null before it has. Guests have a purse on this device; see `balanceFor`. */
 readonly coins?:number|null;
 readonly repaired:readonly WardrobeSlot[];
 readonly persisted:boolean;
 readonly warning?:Warning;
}
const PREFIX='badminton.wardrobe.';
const BASIC='starter-a';
const MAX_PRESETS=8;
const key=(id:string)=>{if(!/^[a-zA-Z0-9_-]{1,48}$/.test(id))throw new Error('Invalid guest ID');return PREFIX+id;};
const starter=():SavedOutfit=>({id:BASIC,label:'Bộ A · Mặc định',outfit:defaultOutfit()});
const state=(id:string):WardrobeAccess=>({purchased:[],equipped:defaultOutfit(),presets:[starter()],repaired:[],persisted:false,...(isAccountProfile(id)&&{coins:null})});
/** Every slot of the catalogue. An outfit may leave out those that are not in `wardrobeSlots`. */
export const outfitSlots:readonly WardrobeSlot[]=[...new Set([...wardrobeSlots,...wardrobeItems.map(item=>item.slot)])];
/** Whether an outfit may leave this slot empty. */
export const optionalSlot=(slot:WardrobeSlot):boolean=>!(wardrobeSlots as readonly string[]).includes(slot);
const clone=(r:WardrobeAccess):WardrobeAccess=>({...r,purchased:[...r.purchased],equipped:{...r.equipped},presets:r.presets.map(p=>({...p,outfit:{...p.outfit}})),repaired:[...r.repaired]});
const object=(v:unknown):Record<string,unknown>=>{
 if(v===null||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid wardrobe record');
 return v as Record<string,unknown>;
};
/** Coins left; null while a member's are not known. A guest's purse starts full and only shrinks by purchases on this device. */
export function balanceFor(access:WardrobeAccess):number|null{
 if(access.coins!==undefined)return access.coins;
 return Math.max(0,2450-wardrobeItems.reduce((sum,item)=>sum+(access.purchased.includes(item.id)?item.price??0:0),0));
}
const pricedItems=(ids:readonly unknown[])=>wardrobeItems.filter(item=>item.price&&ids.includes(item.id)).map(item=>item.id);
function parse(raw:string,member:boolean):WardrobeAccess{
 const p=object(JSON.parse(raw));
 if(p.version!==1||!Array.isArray(p.presets)||p.presets.length>MAX_PRESETS)throw new Error('Invalid wardrobe version');
 const purchased=pricedItems(Array.isArray(p.purchased)?p.purchased:[]);
 const {outfit:equipped,repaired}=repairOutfit(p.equipped,purchased),ids=new Set<string>([BASIC]);
 const presets:SavedOutfit[]=[starter()];
 for(const row of p.presets){
  const {id,label,outfit}=object(row);
  if(typeof id!=='string'||!/^preset-[0-9]{1,6}$/.test(id)||ids.has(id)||
   typeof label!=='string'||!label.trim()||label.length>40)throw new Error('Invalid outfit preset');
  ids.add(id);presets.push({id,label,outfit:repairOutfit(outfit,purchased).outfit});
 }
 return {purchased,equipped,presets,repaired,persisted:true,...(member&&{coins:Number.isInteger(p.coins)?p.coins as number:null})};
}

/** Owns per-guest cosmetic persistence without changing the guest account schema. A member's record repeats what Jbam said last. */
export class WardrobeStore {
 private readonly cache=new Map<string,WardrobeAccess>();
 /** `saved` hears of outfits chosen and of a guest's purchases on this device, not of adopted ones. */
 constructor(private readonly storage:()=>StoragePort=()=>globalThis.localStorage,private readonly saved:(guest:string)=>void=()=>{}){}

 /** Open a wardrobe, reading a saved one again because another tab may have changed it. */
 open(guest:string):WardrobeAccess{
  const cached=this.cache.get(guest);
  if(cached?.warning)return clone(cached);
  const stored=this.load(guest);
  return cached&&stored.warning?this.remember(guest,cached):stored;
 }

 /** Unknown inventory items fall back independently. */
 private load(guest:string):WardrobeAccess{
  const storageKey=key(guest);
  let raw:string|null;
  try{raw=this.storage().getItem(storageKey);}
  catch{return this.remember(guest,{...state(guest),warning:'session-only'});}
  try{return this.remember(guest,raw===null?state(guest):parse(raw,isAccountProfile(guest)));}
  catch{return this.remember(guest,{...state(guest),warning:'corrupt'});}
 }

 /** Buy from a guest's purse. Members buy through Jbam. */
 buy(guest:string,id:string):WardrobeAccess{
  const current=this.open(guest),item=wardrobeItems.find(entry=>entry.id===id);
  if(current.coins!==undefined||!item?.price||current.purchased.includes(id)||item.price>balanceFor(current)!)throw new Error('Invalid purchase');
  return this.report(guest,this.commit(guest,{...current,purchased:[...current.purchased,id]}));
 }

 /** Commit a valid, entirely owned fitting. Unowned trials never mutate the saved wardrobe. */
 apply(guest:string,outfit:Outfit):WardrobeAccess{
  const current=this.open(guest);
  for(const slot of outfitSlots){
   if(outfit[slot]===undefined&&optionalSlot(slot))continue;
   const item=wardrobeItem(slot,outfit[slot]);
   if(!item||(!item.owned&&!current.purchased.includes(item.id)))throw new Error('Outfit includes an unowned item');
  }
  return this.report(guest,this.commit(guest,{...this.open(guest),equipped:{...outfit},repaired:[]}));
 }

 /** Take items, outfit and coins from the account. A null outfit keeps the current one; presets stay. */
 adopt(guest:string,purchased:readonly string[],equipped:Outfit|null,coins:number):WardrobeAccess{
  const current=this.open(guest),owned=pricedItems(purchased);
  return this.commit(guest,{...current,purchased:owned,coins,equipped:repairOutfit(equipped??current.equipped,owned).outfit,repaired:[]});
 }

 /** Store the equipped outfit under a new name, never a transient fitting. */
 savePreset(guest:string,name:string):WardrobeAccess{
  const current=this.open(guest),label=name.trim();
  if(!label||label.length>40)throw new Error('Invalid outfit name');
  if(current.presets.length>MAX_PRESETS)throw new Error('Wardrobe is full');
  if(current.presets.some(p=>p.label.toLowerCase()===label.toLowerCase()))throw new Error('Duplicate outfit name');
  let n=1;
  while(current.presets.some(p=>p.id==='preset-'+n))n++;
  const preset={id:'preset-'+n,label,outfit:{...current.equipped}};
  return this.commit(guest,{...current,presets:[...current.presets,preset],repaired:[]});
 }

 /** Restore a saved outfit, including the immutable canonical default. */
 restore(guest:string,id:string):WardrobeAccess{
  const preset=this.open(guest).presets.find(p=>p.id===id);
  if(!preset)throw new Error('Unknown outfit preset');
  return this.apply(guest,preset.outfit);
 }

 private report(guest:string,access:WardrobeAccess):WardrobeAccess{this.saved(guest);return access;}
 private commit(guest:string,value:WardrobeAccess):WardrobeAccess{
  const sk=key(guest);
  try{
   this.storage().setItem(sk,JSON.stringify({version:1,purchased:value.purchased,equipped:value.equipped,coins:value.coins,presets:value.presets.filter(p=>p.id!==BASIC)}));
   return this.remember(guest,{...value,persisted:true,warning:undefined});
  }catch{return this.remember(guest,{...value,persisted:false,warning:'session-only'});}
 }
 private remember(guest:string,r:WardrobeAccess):WardrobeAccess{this.cache.set(guest,clone(r));return clone(r);}
}

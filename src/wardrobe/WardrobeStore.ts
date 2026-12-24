import {defaultOutfit,repairOutfit,wardrobeItems,wardrobeItem,wardrobeSlots,type Outfit,type WardrobeSlot} from './WardrobeCatalog';

type StoragePort=Pick<Storage,'getItem'|'setItem'>;
type Warning='corrupt'|'session-only';
export interface SavedOutfit {readonly id:string;readonly label:string;readonly outfit:Outfit}
export interface WardrobeAccess {
 readonly purchased:readonly string[];
 readonly equipped:Outfit;
 readonly presets:readonly SavedOutfit[];
 readonly repaired:readonly WardrobeSlot[];
 readonly persisted:boolean;
 readonly warning?:Warning;
}
const PREFIX='badminton.wardrobe.';
const BASIC='starter-a';
const MAX_PRESETS=8;
const key=(id:string)=>{if(!/^[a-zA-Z0-9_-]{1,48}$/.test(id))throw new Error('Invalid guest ID');return PREFIX+id;};
const starter=():SavedOutfit=>({id:BASIC,label:'Bộ A · Mặc định',outfit:defaultOutfit()});
const state=():WardrobeAccess=>({purchased:[],equipped:defaultOutfit(),presets:[starter()],repaired:[],persisted:false});
const clone=(r:WardrobeAccess):WardrobeAccess=>({...r,purchased:[...r.purchased],equipped:{...r.equipped},presets:r.presets.map(p=>({...p,outfit:{...p.outfit}})),repaired:[...r.repaired]});
const object=(v:unknown):Record<string,unknown>=>{
 if(v===null||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid wardrobe record');
 return v as Record<string,unknown>;
};
/** Coins left, never below 0: two devices may each have spent the full purse before their purchases were merged. */
export function balanceFor(access:WardrobeAccess):number{
 return Math.max(0,2450-wardrobeItems.reduce((sum,item)=>sum+(access.purchased.includes(item.id)?item.price??0:0),0));
}
const pricedItems=(ids:readonly unknown[])=>wardrobeItems.filter(item=>item.price&&ids.includes(item.id)).map(item=>item.id);
function parse(raw:string):WardrobeAccess{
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
 return {purchased,equipped,presets,repaired,persisted:true};
}

/** Owns per-guest cosmetic persistence without changing the guest account schema. */
export class WardrobeStore {
 private readonly cache=new Map<string,WardrobeAccess>();
 /** `saved` hears of purchases and outfits chosen on this device, not of adopted ones. */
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
  catch{return this.remember(guest,{...state(),warning:'session-only'});}
  try{return this.remember(guest,raw===null?state():parse(raw));}
  catch{return this.remember(guest,{...state(),warning:'corrupt'});}
 }

 buy(guest:string,id:string):WardrobeAccess{
  const current=this.open(guest),item=wardrobeItems.find(entry=>entry.id===id);
  if(!item?.price||current.purchased.includes(id)||item.price>balanceFor(current))throw new Error('Invalid purchase');
  return this.report(guest,this.commit(guest,{...current,purchased:[...current.purchased,id]}));
 }

 /** Commit a valid, entirely owned fitting. Unowned trials never mutate the saved wardrobe. */
 apply(guest:string,outfit:Outfit):WardrobeAccess{
  const current=this.open(guest);
  for(const slot of wardrobeSlots){
   const item=wardrobeItem(slot,outfit[slot]);
   if(!item||(!item.owned&&!current.purchased.includes(item.id)))throw new Error('Outfit includes an unowned item');
  }
  return this.report(guest,this.commit(guest,{...this.open(guest),equipped:{...outfit},repaired:[]}));
 }

 /** Take purchases and outfit from the account, without spending coins. A null outfit keeps the current one; presets stay. */
 adopt(guest:string,purchased:readonly string[],equipped:Outfit|null):WardrobeAccess{
  const current=this.open(guest),owned=pricedItems(purchased);
  return this.commit(guest,{...current,purchased:owned,equipped:repairOutfit(equipped??current.equipped,owned).outfit,repaired:[]});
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
   this.storage().setItem(sk,JSON.stringify({version:1,purchased:value.purchased,equipped:value.equipped,presets:value.presets.filter(p=>p.id!==BASIC)}));
   return this.remember(guest,{...value,persisted:true,warning:undefined});
  }catch{return this.remember(guest,{...value,persisted:false,warning:'session-only'});}
 }
 private remember(guest:string,r:WardrobeAccess):WardrobeAccess{this.cache.set(guest,clone(r));return clone(r);}
}

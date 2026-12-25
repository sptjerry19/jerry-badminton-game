import {defaultOutfit,forSale,presetLimits,repairOutfit,wearable,wardrobeItems,wardrobeItem,wardrobeSlots,type Outfit,type WardrobeSlot} from './WardrobeCatalog';

type StoragePort=Pick<Storage,'getItem'|'setItem'>;
type Warning='corrupt'|'session-only'|'offline';
export interface SavedOutfit {readonly id:string;readonly label:string;readonly outfit:Outfit}
export interface WardrobeAccess {
 readonly purchased:readonly string[];
 readonly equipped:Outfit;
 readonly presets:readonly SavedOutfit[];
 readonly repaired:readonly WardrobeSlot[];
 readonly persisted:boolean;
 readonly warning?:Warning;
 /** Balance of a member by the match server, null until it was heard once. Absent for guests, whose purse is worked out here. */
 readonly coins?:number|null;
}
/** A wardrobe as the game uses it: a guest's on this device, or a member's on the match server. Failed changes throw or reject. */
export interface Wardrobe{
 open(id:string):WardrobeAccess;
 buy(id:string,item:string):WardrobeAccess|Promise<WardrobeAccess>;
 apply(id:string,outfit:Outfit):WardrobeAccess|Promise<WardrobeAccess>;
 savePreset(id:string,name:string):WardrobeAccess|Promise<WardrobeAccess>;
 restore(id:string,preset:string):WardrobeAccess|Promise<WardrobeAccess>;
 /** The player has seen what `repaired` says. A guest's repairs are told until the outfit is saved. */
 told?(id:string):void;
}
const PREFIX='badminton.wardrobe.';
const BASIC='starter-a';
const key=(id:string)=>{if(!/^[a-zA-Z0-9_-]{1,48}$/.test(id))throw new Error('Invalid guest ID');return PREFIX+id;};
/** The built-in outfit that heads every list of saved ones. */
export const starter=():SavedOutfit=>({id:BASIC,label:'Bộ A · Mặc định',outfit:defaultOutfit()});
const state=():WardrobeAccess=>({purchased:[],equipped:defaultOutfit(),presets:[starter()],repaired:[],persisted:false});
const clone=(r:WardrobeAccess):WardrobeAccess=>({...r,purchased:[...r.purchased],equipped:{...r.equipped},presets:r.presets.map(p=>({...p,outfit:{...p.outfit}})),repaired:[...r.repaired]});
const object=(v:unknown):Record<string,unknown>=>{
 if(v===null||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid wardrobe record');
 return v as Record<string,unknown>;
};
/** Coins left, never below 0; null while a member's balance is not known. */
export function balanceFor(access:WardrobeAccess):number|null{
 return access.coins!==undefined?access.coins:Math.max(0,2450-wardrobeItems.reduce((sum,item)=>sum+(access.purchased.includes(item.id)?item.price??0:0),0));
}
const pricedItems=(ids:readonly unknown[])=>wardrobeItems.filter(item=>item.price&&ids.includes(item.id)).map(item=>item.id);
function parse(raw:string):WardrobeAccess{
 const p=object(JSON.parse(raw));
 if(p.version!==1||!Array.isArray(p.presets)||p.presets.length>presetLimits.count)throw new Error('Invalid wardrobe version');
 const purchased=pricedItems(Array.isArray(p.purchased)?p.purchased:[]);
 const {outfit:equipped,repaired}=repairOutfit(p.equipped,purchased),ids=new Set<string>([BASIC]);
 const presets:SavedOutfit[]=[starter()];
 for(const row of p.presets){
  const {id,label,outfit}=object(row);
  if(typeof id!=='string'||!/^preset-[0-9]{1,6}$/.test(id)||ids.has(id)||
   typeof label!=='string'||!label.trim()||label.length>presetLimits.label)throw new Error('Invalid outfit preset');
  ids.add(id);presets.push({id,label,outfit:repairOutfit(outfit,purchased).outfit});
 }
 return {purchased,equipped,presets,repaired,persisted:true};
}

/** Owns per-guest cosmetic persistence without changing the guest account schema. A member's record here is from before the match server kept it, and is only read. */
export class WardrobeStore implements Wardrobe {
 private readonly cache=new Map<string,WardrobeAccess>();
 constructor(private readonly storage:()=>StoragePort=()=>globalThis.localStorage){}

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
  if(!forSale(item)||current.purchased.includes(id)||item.price>balanceFor(current)!)throw new Error('Invalid purchase');
  return this.commit(guest,{...current,purchased:[...current.purchased,id]});
 }

 /** Commit a valid, entirely owned fitting. Unowned trials never mutate the saved wardrobe. */
 apply(guest:string,outfit:Outfit):WardrobeAccess{
  const current=this.open(guest);
  for(const slot of wardrobeSlots){
   if(!wearable(wardrobeItem(slot,outfit[slot]),current.purchased))throw new Error('Outfit includes an unowned item');
  }
  return this.commit(guest,{...this.open(guest),equipped:{...outfit},repaired:[]});
 }

 /** Store the equipped outfit under a new name, never a transient fitting. */
 savePreset(guest:string,name:string):WardrobeAccess{
  const current=this.open(guest),label=name.trim();
  if(!label||label.length>presetLimits.label)throw new Error('Invalid outfit name');
  if(current.presets.length>presetLimits.count)throw new Error('Wardrobe is full');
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

 private commit(guest:string,value:WardrobeAccess):WardrobeAccess{
  const sk=key(guest);
  try{
   this.storage().setItem(sk,JSON.stringify({version:1,purchased:value.purchased,equipped:value.equipped,presets:value.presets.filter(p=>p.id!==BASIC)}));
   return this.remember(guest,{...value,persisted:true,warning:undefined});
  }catch{return this.remember(guest,{...value,persisted:false,warning:'session-only'});}
 }
 private remember(guest:string,r:WardrobeAccess):WardrobeAccess{this.cache.set(guest,clone(r));return clone(r);}
}

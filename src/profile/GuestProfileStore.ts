/** Minimal browser storage boundary; the supplier may throw (blocked storage). */
type StoragePort=Pick<Storage,'getItem'|'setItem'|'key'|'length'>;
export interface GuestProfile {
 readonly version:1;
 readonly id:string;
 readonly name:string;
 readonly appearance:{avatar:string;character:string;outfit:string;court:string};
 readonly settings:{sensitivity:number;invertY:boolean;volume:number;showLanding:boolean|null};
 readonly academy:Readonly<Record<string,number>>;
 readonly recent:readonly {id:string;for:number;against:number}[];
}
type Warning='corrupt'|'storage-unavailable'|'session-only';
export interface ProfileAccess {profile:GuestProfile;persisted:boolean;warning?:Warning}
const PREFIX='badminton.profile.';
const LEGACY='badminton.settings';
const DEFAULT='default';
const MAX_RECENT=20;
const token=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(v);
const within=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const whole=(v:unknown,min:number,max:number)=>within(v,min,max)&&Number.isInteger(v);
function object(v:unknown):Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid profile object');
 return v as Record<string,unknown>;
}
function defaults(id:string):GuestProfile{
 return {version:1,id,name:'Khách',appearance:{avatar:'kai',character:'kai',outfit:'default',court:'default'},
  settings:{sensitivity:.0022,invertY:false,volume:.7,showLanding:null},academy:{},recent:[]};
}
function decode(v:unknown,id:string):GuestProfile{
 const p=object(v),a=object(p.appearance),s=object(p.settings),academy=object(p.academy);
 if(p.version!==1||p.id!==id||typeof p.name!=='string'||!p.name.trim()||p.name.length>48||
  !token(a.avatar)||!token(a.character)||!token(a.outfit)||!token(a.court)||
  !within(s.sensitivity,.0005,.008)||typeof s.invertY!=='boolean'||!within(s.volume,0,1)||
  (s.showLanding!==null&&typeof s.showLanding!=='boolean')||
  Object.entries(academy).some(([lesson,stars])=>!whole(Number(lesson),1,12)||String(Number(lesson))!==lesson||!whole(stars,0,3))||
  !Array.isArray(p.recent)||p.recent.length>MAX_RECENT)throw new Error('Invalid profile fields');
 const ids=new Set<string>();
 const recent=p.recent.map(v=>{
  const r=object(v);
  if(!token(r.id)||ids.has(r.id)||!whole(r.for,0,30)||!whole(r.against,0,30))throw new Error('Invalid recent match');
  ids.add(r.id);return {id:r.id,for:r.for as number,against:r.against as number};
 });
 return {version:1,id,name:p.name,appearance:{avatar:a.avatar,character:a.character,outfit:a.outfit,court:a.court},
  settings:{sensitivity:s.sensitivity,invertY:s.invertY,volume:s.volume,showLanding:s.showLanding},
  academy:academy as Record<string,number>,recent};
}

/** Independent versioned records. A failed browser operation never discards session values. */
export class GuestProfileStore {
 private readonly cache=new Map<string,ProfileAccess>();
 private readable=true;
 constructor(private readonly access:()=>StoragePort=()=>globalThis.localStorage){}

 /** Return known guest IDs without inspecting unrelated record bodies. */
 list():{ids:string[];warning?:Warning}{
  const ids=new Set(this.cache.keys());
  try {
   const storage=this.access();
   for(let i=0,n=storage.length;i<n;i++){
    const k=storage.key(i);
    if(k?.startsWith(PREFIX)&&token(k.slice(PREFIX.length)))ids.add(k.slice(PREFIX.length));
   }
  }catch{this.readable=false;return {ids:[...ids],warning:'storage-unavailable'};}
  return {ids:[...ids]};
 }

 /** Load or start a guest. Only the default guest can inherit the old settings. */
 open(id:string):ProfileAccess{
  if(!token(id))throw new Error('Invalid profile ID');
  const cached=this.cache.get(id);
  if(cached)return this.snapshot(cached);
  const initial=defaults(id);
  let raw:string|null,legacy:string|null=null;
  try{
   const storage=this.access();raw=storage.getItem(PREFIX+id);
   if(raw===null&&id===DEFAULT)legacy=storage.getItem(LEGACY);
  }catch{this.readable=false;return this.remember({profile:initial,persisted:false,warning:'storage-unavailable'});}
  try{
   if(raw!==null)return this.remember({profile:decode(JSON.parse(raw),id),persisted:true});
   if(legacy!==null){
    const s=object(JSON.parse(legacy)),settings={...initial.settings};
    if(typeof s.sensitivity==='number'&&Number.isFinite(s.sensitivity))settings.sensitivity=Math.max(.0005,Math.min(.008,s.sensitivity));
    if(typeof s.volume==='number'&&Number.isFinite(s.volume))settings.volume=Math.max(0,Math.min(1,s.volume));
    if(typeof s.invertY==='boolean')settings.invertY=s.invertY;
    if(typeof s.showLanding==='boolean')settings.showLanding=s.showLanding;
    return this.save({...initial,settings});
   }
  }catch{return this.remember({profile:initial,persisted:false,warning:'corrupt'});}
  return this.remember({profile:initial,persisted:false});
 }

 /** Commit a validated update or retain it for this session on storage failure. */
 save(profile:GuestProfile):ProfileAccess{
  if(!token(profile.id))throw new Error('Invalid profile ID');
  const p=decode(profile,profile.id);
  try{
   if(!this.readable)throw new Error('Storage was not readable');
   this.access().setItem(PREFIX+p.id,JSON.stringify(p));
  }catch{return this.remember({profile:p,persisted:false,warning:'session-only'});}
  return this.remember({profile:p,persisted:true});
 }

 private remember(r:ProfileAccess):ProfileAccess{this.cache.set(r.profile.id,this.snapshot(r));return this.snapshot(r);}
 private snapshot(r:ProfileAccess):ProfileAccess{return {...r,profile:JSON.parse(JSON.stringify(r.profile)) as GuestProfile};}
}

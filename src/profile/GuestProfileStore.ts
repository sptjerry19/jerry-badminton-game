import type {GraphicsPreset} from '../game/GameConfig';
/** Minimal browser storage boundary; the supplier may throw (blocked storage). */
type StoragePort=Pick<Storage,'getItem'|'setItem'|'key'|'length'>;
export type CameraView='high'|'low';
export interface GuestProfile {
 readonly version:1;
 readonly id:string;
 readonly name:string;
 readonly appearance:{avatar:string;character:string;outfit:string;court:string};
 readonly settings:{sensitivity:number;invertY:boolean;volume:number;showLanding:boolean|null;
  /** Touch layout: scale of the buttons, and how far (0–1) the stroke cluster moves inward and up. */
  leftHanded:boolean;buttonSize:number;hitX:number;hitY:number;
  /** Move assist (C09): the character runs by itself. */
  moveAssist:boolean;
  /** Where the match is seen from: high behind the baseline with the whole court, or close behind the player. */
  cameraView:CameraView;
  practiceAssist:boolean;graphics:GraphicsPreset;fps:30|60;showPerf:boolean;
  /** Effects drawn on court and in the lobby. */
  showTrail:boolean;showSmash:boolean;showCelebration:boolean;
  /** Sound at all, apart from its volume; music in the menus; and whether the lobby moves. */
  sound:boolean;music:boolean;motion:boolean};
 readonly academy:Readonly<Record<string,number>>;
 /** Best finished run by lesson; absent in profiles saved before records were kept. */
 readonly academyBest?:Readonly<Record<string,LessonBest>>;
 readonly recent:readonly {id:string;for:number;against:number}[];
}
/** Lifetime records of one lesson, apart from the result of the current session. */
export interface LessonBest {readonly correct:number;readonly smashKmh:number}
type Warning='corrupt'|'storage-unavailable'|'session-only';
export interface ProfileAccess {profile:GuestProfile;persisted:boolean;warning?:Warning}
const PREFIX='badminton.profile.';
const LEGACY='badminton.settings';
/** Handedness lived outside the profile before the touch layout settings. */
const LEGACY_HAND='badminton.hand.';
const DEFAULT='default';
/** Profiles of Jbam members; see `accountProfileId`. */
const ACCOUNT_PREFIX='jbam-';
/** Whether a local profile belongs to a Jbam member, not to a guest. */
export const isAccountProfile=(id:string):boolean=>id.startsWith(ACCOUNT_PREFIX);
/** Longest profile name. */
export const NAME_MAX=48;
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
  settings:{...defaultSettings},academy:{},recent:[]};
}
/** Settings of a new guest, also used by "Đặt lại". */
export const defaultSettings:GuestProfile['settings']={sensitivity:.0022,invertY:false,volume:.7,showLanding:null,
 leftHanded:false,buttonSize:1,hitX:0,hitY:0,moveAssist:false,cameraView:'high',practiceAssist:true,graphics:'high',fps:60,showPerf:false,
 showTrail:true,showSmash:true,showCelebration:true,
 sound:true,music:true,motion:!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches};
/** Fields added after the first release: a missing or bad value falls back alone and keeps the rest of the profile. */
function addedSettings(s:Record<string,unknown>){
 const d=defaultSettings,number=(v:unknown,min:number,max:number,otherwise:number)=>within(v,min,max)?v:otherwise;
 const flag=(v:unknown,otherwise:boolean)=>typeof v==='boolean'?v:otherwise;
 return {leftHanded:flag(s.leftHanded,d.leftHanded),buttonSize:number(s.buttonSize,.8,1.4,d.buttonSize),
  hitX:number(s.hitX,0,1,d.hitX),hitY:number(s.hitY,0,1,d.hitY),moveAssist:flag(s.moveAssist,d.moveAssist),cameraView:s.cameraView==='low'||s.cameraView==='high'?s.cameraView:d.cameraView,practiceAssist:flag(s.practiceAssist,d.practiceAssist),
  graphics:s.graphics==='low'||s.graphics==='medium'||s.graphics==='high'?s.graphics:d.graphics,
  fps:s.fps===30||s.fps===60?s.fps:d.fps,showPerf:flag(s.showPerf,d.showPerf),
  showTrail:flag(s.showTrail,d.showTrail),showSmash:flag(s.showSmash,d.showSmash),showCelebration:flag(s.showCelebration,d.showCelebration),
  sound:flag(s.sound,d.sound),music:flag(s.music,d.music),motion:flag(s.motion,d.motion)};
}
const lessonKey=(k:string)=>whole(Number(k),1,12)&&String(Number(k))===k;
function decode(v:unknown,id:string):GuestProfile{
 const p=object(v),a=object(p.appearance),s=object(p.settings),academy=object(p.academy);
 if(p.version!==1||p.id!==id||typeof p.name!=='string'||!p.name.trim()||p.name.length>NAME_MAX||
  !token(a.avatar)||!token(a.character)||!token(a.outfit)||!token(a.court)||
  !within(s.sensitivity,.0005,.008)||typeof s.invertY!=='boolean'||!within(s.volume,0,1)||
  (s.showLanding!==null&&typeof s.showLanding!=='boolean')||
  Object.entries(academy).some(([lesson,stars])=>!lessonKey(lesson)||!whole(stars,0,3))||
  !Array.isArray(p.recent)||p.recent.length>MAX_RECENT)throw new Error('Invalid profile fields');
 const best=p.academyBest===undefined?undefined:Object.fromEntries(Object.entries(object(p.academyBest)).map(([lesson,v])=>{
  const {correct,smashKmh}=object(v);
  if(!lessonKey(lesson)||!whole(correct,0,10)||!whole(smashKmh,0,400))throw new Error('Invalid lesson record');
  return [lesson,{correct,smashKmh}];
 })) as Record<string,LessonBest>|undefined;
 const ids=new Set<string>();
 const recent=p.recent.map(v=>{
  const r=object(v);
  if(!token(r.id)||ids.has(r.id)||!whole(r.for,0,30)||!whole(r.against,0,30))throw new Error('Invalid recent match');
  ids.add(r.id);return {id:r.id,for:r.for as number,against:r.against as number};
 });
 return {version:1,id,name:p.name,appearance:{avatar:a.avatar,character:a.character,outfit:a.outfit,court:a.court},
  settings:{sensitivity:s.sensitivity,invertY:s.invertY,volume:s.volume,showLanding:s.showLanding,...addedSettings(s)},
  academy:academy as Record<string,number>,...best&&{academyBest:best},recent};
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

 /** Load or start a guest. A saved record is read again each time, because another tab may have changed it. */
 open(id:string):ProfileAccess{
  if(!token(id))throw new Error('Invalid profile ID');
  const cached=this.cache.get(id);
  if(cached?.warning)return this.snapshot(cached);
  const stored=this.load(id);
  return cached?.persisted&&!stored.persisted?this.remember(cached):stored;
 }

 /** Only the default guest can inherit the old settings. */
 private load(id:string):ProfileAccess{
  const initial=defaults(id);
  let raw:string|null,legacy:string|null=null,left=false;
  try{
   const storage=this.access();raw=storage.getItem(PREFIX+id);left=storage.getItem(LEGACY_HAND+id)==='true';
   if(raw===null&&id===DEFAULT)legacy=storage.getItem(LEGACY);
  }catch{this.readable=false;return this.remember({profile:initial,persisted:false,warning:'storage-unavailable'});}
  try{
   if(raw!==null){
    const saved=object(JSON.parse(raw));
    return this.remember({profile:decode({...saved,settings:{leftHanded:left,...object(saved.settings)}},id),persisted:true});
   }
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

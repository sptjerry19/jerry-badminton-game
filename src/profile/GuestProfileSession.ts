import {GuestProfileStore,isAccountProfile,NAME_MAX,type GuestProfile,type ProfileAccess} from './GuestProfileStore';
import {minCorrect} from '../training/Lessons';
import { createLocalRecordId } from '../core/localRecordId';

/** What a lesson run reports once it is over; `stars` stays null until then. */
export interface FinishedRun {snapshot():{stars:number|null;correct:number;topSmashKmh?:number}}
/** Owns the selected guest or signed-in member for the lifetime of one game instance. */
export class GuestProfileSession{
 private selected='default';
 private guest='default';
 private account:string|null=null;
 constructor(private readonly store=new GuestProfileStore()){}
 current():ProfileAccess{return this.store.open(this.selected);}
 /** The guest in use, or the one to return to after signing out. */
 get guestId():string{return this.guest;}
 /** A member's profile is selected. */
 get onAccount():boolean{return isAccountProfile(this.selected);}
 /** Every guest on this device. Members' profiles are left out: on a shared computer they belong to someone else. */
 guests():{profiles:GuestProfile[];unavailable:boolean}{
  const list=this.store.list();
  return {profiles:[...new Set(['default',...list.ids.filter(id=>!isAccountProfile(id))])].map(id=>this.store.open(id).profile),unavailable:Boolean(list.warning)};
 }
 select(id:string):ProfileAccess{
  if(this.onAccount||!this.guests().profiles.some(p=>p.id===id))throw new Error('Unknown guest profile');
  this.selected=this.guest=id;return this.current();
 }
 /**
  * Note who is signed in, or null, and save the member's profile. A first visit copies the guest's settings and look, never its progress.
  * `avatar` is the picture chosen for the account, when known. The selection changes at `settle()`, so a match in progress keeps its owner.
  */
 setAccount(account:{id:string;name:string;avatar?:string}|null):void{
  this.account=account?.id??null;
  if(!account)return;
  const {profile,persisted,warning}=this.store.open(account.id),name=account.name.trim().slice(0,NAME_MAX).trim()||profile.name;
  // A damaged record stays as it is, for the player to rescue.
  if(warning||(persisted&&profile.name===name&&(account.avatar??profile.appearance.avatar)===profile.appearance.avatar))return;
  const {settings,appearance}=persisted?profile:this.store.open(this.guest).profile;
  this.store.save({...profile,name,settings,appearance:{...appearance,avatar:account.avatar??appearance.avatar}});
 }
 /** Select the profile of the noted member, or the earlier guest. True when the selection changed. */
 settle():boolean{
  const next=this.account??this.guest;
  if(next===this.selected)return false;
  this.selected=next;return true;
 }
 create(name:string):ProfileAccess{
  if(this.onAccount||!name.trim()||name.trim().length>NAME_MAX)throw new Error('Invalid guest name');
  const id=createLocalRecordId(),p=this.store.open(id).profile;
  const result=this.store.save({...p,name:name.trim()});this.selected=this.guest=id;return result;
 }
 rename(name:string):ProfileAccess{
  return this.store.save({...this.current().profile,name:name.trim()});
 }
 /** Save the selected guest's appearance preferences together. */
 appearance(appearance:GuestProfile['appearance']):ProfileAccess{
  return this.store.save({...this.current().profile,appearance:{...appearance}});
 }
 settings(settings:GuestProfile['settings']):ProfileAccess{
  return this.store.save({...this.current().profile,settings});
 }
 /** Save a lesson only from a completed graded run; stars, count and smash speed never drop, and repeats change nothing. */
 recordLesson(profileId:string,lesson:number,run:FinishedRun):ProfileAccess{
  const result=this.store.open(profileId),profile=result.profile;
  const {stars,correct,topSmashKmh=0}=run.snapshot(),prior=profile.academy[lesson],best=profile.academyBest?.[lesson];
  if(stars===null)return result;
  const kept={correct:Math.max(correct,best?.correct??0,minCorrect(prior)),smashKmh:Math.max(topSmashKmh,best?.smashKmh??0)};
  if(stars<=(prior??-1)&&best&&kept.correct===best.correct&&kept.smashKmh===best.smashKmh)return result;
  return this.store.save({...profile,academy:{...profile.academy,[lesson]:Math.max(stars,prior??0)},
   academyBest:{...profile.academyBest,[lesson]:kept}});
 }
 /** The owner and id are captured when the match starts, independent of current selection. */
 recordMatch(profileId:string,match:GuestProfile['recent'][number]):ProfileAccess{
  const result=this.store.open(profileId),profile=result.profile;
  if(profile.recent.some(r=>r.id===match.id))return result;
  return this.store.save({...profile,recent:[match,...profile.recent].slice(0,20)});
 }
}

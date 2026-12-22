import {GuestProfileStore,type GuestProfile,type ProfileAccess} from './GuestProfileStore';
import {minCorrect} from '../training/Lessons';
import { createLocalRecordId } from '../core/localRecordId';

/** What a lesson run reports once it is over; `stars` stays null until then. */
export interface FinishedRun {snapshot():{stars:number|null;correct:number;topSmashKmh?:number}}
/** Owns the selected guest for the lifetime of one game instance. */
export class GuestProfileSession{
 private selected='default';
 constructor(private readonly store=new GuestProfileStore()){}
 current():ProfileAccess{return this.store.open(this.selected);}
 guests():{profiles:GuestProfile[];unavailable:boolean}{
  const list=this.store.list();
  return {profiles:[...new Set(['default',...list.ids])].map(id=>this.store.open(id).profile),unavailable:Boolean(list.warning)};
 }
 select(id:string):ProfileAccess{
  if(!this.guests().profiles.some(p=>p.id===id))throw new Error('Unknown guest profile');
  this.selected=id;return this.current();
 }
 create(name:string):ProfileAccess{
  if(!name.trim()||name.trim().length>48)throw new Error('Invalid guest name');
  const id=createLocalRecordId(),p=this.store.open(id).profile;
  const result=this.store.save({...p,name:name.trim()});this.selected=id;return result;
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

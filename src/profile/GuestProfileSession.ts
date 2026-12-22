import {GuestProfileStore,type GuestProfile,type ProfileAccess} from './GuestProfileStore';
import type {MovementLesson} from '../training/MovementLesson';
import { createLocalRecordId } from '../core/localRecordId';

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
 /** Save lesson 01 only from a completed graded run, without lowering prior progress. */
 recordMovementLesson(profileId:string,lesson:MovementLesson):ProfileAccess{
  const result=this.store.open(profileId),profile=result.profile;
  const stars=lesson.snapshot().stars;
  if(stars===null||stars<=(profile.academy['1']??-1))return result;
  return this.store.save({...profile,academy:{...profile.academy,1:stars}});
 }
 /** The owner and id are captured when the match starts, independent of current selection. */
 recordMatch(profileId:string,match:GuestProfile['recent'][number]):ProfileAccess{
  const result=this.store.open(profileId),profile=result.profile;
  if(profile.recent.some(r=>r.id===match.id))return result;
  return this.store.save({...profile,recent:[match,...profile.recent].slice(0,20)});
 }
}

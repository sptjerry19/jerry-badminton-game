import {GuestProfileSession} from '../profile/GuestProfileSession';
import {MenuPanel,menuButton} from './MainMenu';
import {lessonLabel} from './AcademyPanel';
import {LESSONS} from '../training/Lessons';
import type {GuestProfile} from '../profile/GuestProfileStore';
import {choiceRow,lessonIllustration,trainingTabs} from './VisualChoice';
import {portrait} from './Visuals';
import './profile-menu.css';
type Appearance=GuestProfile['appearance'];
export type ProfileInventory=Readonly<Record<keyof Appearance,readonly {id:string;label:string}[]>>;
const APPEARANCE_FIELDS={avatar:'Ảnh đại diện',character:'Nhân vật',outfit:'Trang phục',court:'Sân mặc định'} as const;
const fields=Object.keys(APPEARANCE_FIELDS) as (keyof Appearance)[];
/** Local guest management, appearance and completed-match history; for a signed-in member, whose name comes from Jbam, only the last two. */
export class GuestProfileMenu extends MenuPanel{
 private readonly list=document.createElement('select');
 private readonly name=document.createElement('input');
 private readonly status=document.createElement('p');
 private readonly history=document.createElement('ul');
 private readonly academy=document.createElement('div');
 private readonly profilesList=document.createElement('div');
 private readonly summaryName=document.createElement('strong');
 private readonly summaryPortrait=document.createElement('img');
 private readonly summaryCaption=document.createElement('small');
 private readonly guestControls:HTMLElement[];
 private readonly appearanceControls:Partial<Record<keyof Appearance,HTMLSelectElement>>={};
 private readonly appearanceRows:Partial<Record<keyof Appearance,ReturnType<typeof choiceRow>>>={};
 constructor(parent:HTMLElement,private readonly profiles:GuestProfileSession,private readonly changed:()=>void,back:()=>void,startMovement:()=>void,private readonly inventory:ProfileInventory,openAcademy?:()=>void,openWardrobe?:()=>void){
  super(parent,'Hồ sơ khách');this.content.classList.add('jb-guest-profile');
  const summary=document.createElement('div');summary.className='jb-guest-summary';this.summaryPortrait.alt='';
  const info=document.createElement('div');info.append(this.summaryName,this.summaryCaption);summary.append(this.summaryPortrait,info);
  this.list.setAttribute('aria-label','Hồ sơ');
  const nameLabel=document.createElement('label');nameLabel.textContent='Tên khách ';nameLabel.append(this.name);
  this.name.required=true;this.name.maxLength=48;this.name.type='text';
  for(const node of [this.list,this.name])for(const event of ['keydown','keyup'])node.addEventListener(event,e=>e.stopPropagation());
  this.status.setAttribute('role','status');this.status.className='jb-profile-status';
  const historyTitle=document.createElement('h2');historyTitle.textContent='Trận gần đây';this.history.className='jb-profile-history';
  const choose=()=>{this.profiles.select(this.list.value);this.changed();this.refresh();};
  const actions=document.createElement('div');actions.className='jb-profile-actions';
  actions.append(menuButton('Tạo khách',()=>this.save(true)),menuButton('Đổi tên',()=>this.save(false)));
  const selectProfile=menuButton('Chọn hồ sơ',choose);
  this.guestControls=[this.profilesList,selectProfile,nameLabel,actions];
  const appearancePanel=document.createElement('div');appearancePanel.className='jb-profile-appearance';
  for(const field of fields){
   const choices=this.inventory[field];if(!choices.length)continue;
   const select=document.createElement('select');select.setAttribute('aria-label',APPEARANCE_FIELDS[field]);
   select.replaceChildren(...choices.map(choice=>new Option(choice.label,choice.id)));
   for(const event of ['keydown','keyup'])select.addEventListener(event,e=>e.stopPropagation());
   this.appearanceControls[field]=select;
   const art=field==='avatar'||field==='character'?portrait:field==='court'?(id:string)=>import.meta.env.BASE_URL+'courts/'+id+'.webp':undefined;
   const row=choiceRow(select,art);row.el.classList.add('jb-profile-choice','jb-profile-'+field);this.appearanceRows[field]=row;appearancePanel.append(row.el);
  }
  const save=menuButton('Lưu diện mạo và sân',()=>this.saveAppearance());save.classList.add('jb-primary');
  const appearanceActions=[save,...(openWardrobe?[menuButton('Kho đồ · Kai',openWardrobe)]:[])];
  this.academy.className='jb-profile-lessons';
  const academyActions=[menuButton('Bài 01 · Di chuyển và ngắm',startMovement),...(openAcademy?[menuButton('Học viện',openAcademy)]:[])];
  const tabs=trainingTabs([
   ['Hồ sơ',...this.guestControls],
   ['Diện mạo',appearancePanel,...appearanceActions],
   ['Học viện',this.academy,...academyActions],
   ['Lịch sử đấu',historyTitle,this.history],
  ],'guest-profile');tabs.classList.add('jb-profile-tabs');
  this.content.append(summary,tabs,this.status,menuButton('Quay lại',back));
 }
 override show():void{this.refresh();super.show();}
 private save(create:boolean):void{
  if(!this.name.value.trim()){this.status.hidden=false;this.status.textContent='Hãy nhập tên khách.';return;}
  if(create)this.profiles.create(this.name.value);else this.profiles.rename(this.name.value);
  this.changed();this.refresh();
 }
 private saveAppearance():void{
  const appearance={...this.profiles.current().profile.appearance};
  for(const field of fields){
   const select=this.appearanceControls[field];if(!select)continue;
   // A member's avatar belongs to the account, not the guest appearance editor.
   if(field==='avatar'&&this.profiles.onAccount)continue;
   if(!this.inventory[field].some(choice=>choice.id===select.value)){
    this.status.hidden=false;this.status.textContent='Lựa chọn này chưa có sẵn.';return;
   }
   appearance[field]=select.value;
  }
  this.profiles.appearance(appearance);this.changed();this.refresh();
 }
 private refresh():void{
  const current=this.profiles.current(),list=this.profiles.guests(),profile=current.profile,member=this.profiles.onAccount;
  this.content.querySelector('h1')!.textContent=member?'Hồ sơ · '+profile.name:'Hồ sơ khách';
  this.summaryPortrait.src=portrait(profile.appearance.avatar);this.summaryName.textContent=profile.name;this.summaryCaption.textContent=member?'Tài khoản JBAM':'Hồ sơ khách · trên thiết bị này';
  for(const node of this.guestControls)node.hidden=member;
  if(this.appearanceRows.avatar)this.appearanceRows.avatar.el.hidden=member;
  this.list.replaceChildren(...list.profiles.map(p=>new Option(p.name,p.id)));
  this.list.value=profile.id;this.name.value=profile.name;
  const guestRow=choiceRow(this.list,id=>portrait(list.profiles.find(p=>p.id===id)?.appearance.avatar??'kai'));
  guestRow.el.classList.add('jb-profile-choice','jb-profile-guests');this.profilesList.replaceChildren(guestRow.el);
  for(const field of fields){
   const select=this.appearanceControls[field];if(!select)continue;
   const choices=this.inventory[field];select.value=choices.some(choice=>choice.id===profile.appearance[field])?profile.appearance[field]:choices[0].id;
   this.appearanceRows[field]?.refresh();
  }
  this.status.textContent=current.warning==='corrupt'?'Hồ sơ này bị hỏng. Đang dùng giá trị mặc định.':
   current.warning||list.unavailable?'Không thể lưu lâu dài. Thay đổi chỉ dùng trong phiên này.':'';
  this.status.hidden=!this.status.textContent;
  this.academy.replaceChildren(...LESSONS.map(l=>{
   const card=document.createElement('article'),label=document.createElement('strong');label.textContent=lessonLabel(l.id,profile.academy);card.append(lessonIllustration(l.id),label);return card;
  }));
  this.history.replaceChildren(...(profile.recent.length?profile.recent.map(r=>{
   const item=document.createElement('li'),score=document.createElement('strong'),badge=document.createElement('span');
   score.textContent=r.for+'–'+r.against;badge.textContent=r.for>r.against?'Thắng':r.for<r.against?'Thua':'Hòa';
   badge.className=r.for>r.against?'jb-history-win':'jb-history-loss';item.append(badge,score);return item;
  }):[Object.assign(document.createElement('li'),{textContent:'Chưa có trận đã hoàn thành.'})]));
 }
}
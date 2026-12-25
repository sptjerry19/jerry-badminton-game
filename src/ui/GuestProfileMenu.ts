import {GuestProfileSession} from '../profile/GuestProfileSession';
import {MenuPanel,menuButton} from './MainMenu';
import {lessonLabel} from './AcademyPanel';
import {LESSONS} from '../training/Lessons';
import type {GuestProfile} from '../profile/GuestProfileStore';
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
 private readonly academy=document.createElement('p');
 private readonly guestControls:HTMLElement[];
 private readonly appearanceControls:Partial<Record<keyof Appearance,HTMLSelectElement>>={};
 constructor(parent:HTMLElement,private readonly profiles:GuestProfileSession,private readonly changed:()=>void,back:()=>void,startMovement:()=>void,private readonly inventory:ProfileInventory,openAcademy?:()=>void,openWardrobe?:()=>void){
  super(parent,'Hồ sơ khách');
  const selectLabel=document.createElement('label');selectLabel.textContent='Hồ sơ ';selectLabel.append(this.list);
  const nameLabel=document.createElement('label');nameLabel.textContent='Tên khách ';nameLabel.append(this.name);
  this.name.required=true;this.name.maxLength=48;this.name.type='text';
  for(const node of [this.list,this.name])for(const event of ['keydown','keyup'])node.addEventListener(event,e=>e.stopPropagation());
  this.status.setAttribute('role','status');
  const historyTitle=document.createElement('h2');historyTitle.textContent='Trận gần đây';
  const choose=()=>{this.profiles.select(this.list.value);this.changed();this.refresh();};
  if(openAcademy)this.content.append(menuButton('Học viện',openAcademy));
  if(openWardrobe)this.content.append(menuButton('Kho đồ · Kai',openWardrobe));
  const appearancePanel=document.createElement('fieldset');
  const legend=document.createElement('legend');legend.textContent='Diện mạo và sân mặc định';appearancePanel.append(legend);
  for(const field of fields){
   const choices=this.inventory[field];if(!choices.length)continue;
   const label=document.createElement('label');label.textContent=APPEARANCE_FIELDS[field]+' ';
   const select=document.createElement('select');
   select.replaceChildren(...choices.map(choice=>new Option(choice.label,choice.id)));
   for(const event of ['keydown','keyup'])select.addEventListener(event,e=>e.stopPropagation());
   this.appearanceControls[field]=select;label.append(select);appearancePanel.append(label);
  }
  appearancePanel.append(menuButton('Lưu diện mạo và sân',()=>this.saveAppearance()));
  this.guestControls=[selectLabel,menuButton('Chọn hồ sơ',choose),nameLabel,
   menuButton('Tạo khách',()=>this.save(true)),menuButton('Đổi tên',()=>this.save(false))];
  this.content.append(...this.guestControls,
   appearancePanel,this.status,menuButton('Bài 01 · Di chuyển và ngắm',startMovement),this.academy,historyTitle,this.history,menuButton('Quay lại',back));
 }
 override show():void{this.refresh();super.show();}
 private save(create:boolean):void{
  if(!this.name.value.trim()){this.status.textContent='Hãy nhập tên khách.';return;}
  if(create)this.profiles.create(this.name.value);else this.profiles.rename(this.name.value);
  this.changed();this.refresh();
 }
 private saveAppearance():void{
  const appearance={...this.profiles.current().profile.appearance};
  for(const field of fields){
   const select=this.appearanceControls[field];if(!select)continue;
   if(!this.inventory[field].some(choice=>choice.id===select.value)){
    this.status.textContent='Lựa chọn này chưa có sẵn.';return;
   }
   appearance[field]=select.value;
  }
  this.profiles.appearance(appearance);this.changed();this.refresh();
 }
 private refresh():void{
  const current=this.profiles.current(),list=this.profiles.guests(),profile=current.profile,member=this.profiles.onAccount;
  this.content.querySelector('h1')!.textContent=member?'Hồ sơ · '+profile.name:'Hồ sơ khách';
  for(const node of this.guestControls)node.hidden=member;
  // A member's picture belongs to the account and is chosen in its drawer.
  if(this.appearanceControls.avatar)this.appearanceControls.avatar.parentElement!.hidden=member;
  this.list.replaceChildren(...list.profiles.map(p=>new Option(p.name,p.id)));
  this.list.value=profile.id;this.name.value=profile.name;
  for(const field of fields){
   const select=this.appearanceControls[field];if(!select)continue;
   const choices=this.inventory[field];
   select.value=choices.some(choice=>choice.id===profile.appearance[field])?profile.appearance[field]:choices[0].id;
  }
  this.status.textContent=current.warning==='corrupt'?'Hồ sơ này bị hỏng. Đang dùng giá trị mặc định.':
   current.warning||list.unavailable?'Không thể lưu lâu dài. Thay đổi chỉ dùng trong phiên này.':'';
  this.academy.textContent=LESSONS.map(l=>lessonLabel(l.id,profile.academy)).join(' | ');
  const lines=profile.recent.map(r=>r.for+'–'+r.against);
  this.history.replaceChildren(...(lines.length?lines:['Chưa có trận đã hoàn thành.']).map(line=>{
   const item=document.createElement('li');item.textContent=line;return item;
  }));
 }
}

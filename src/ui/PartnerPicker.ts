import {withPartners,type CourtPicks} from '../game/DoublesLineup';
import type {Side} from '../game/types';
import {CHARACTERS,ROSTER,type RosterPicks} from '../player/CharacterCatalog';
import './doubles.css';
import {choiceRow} from './VisualChoice';

const SEATS=[['near','Đồng đội'],['far','Đối thủ 2']] as const;
/** Lobby row for the two other doubles players. Kept for the visit, like the opponent and the difficulty. */
export class PartnerPicker{
 readonly el=document.createElement('div');
 private readonly own=document.createElement('section');
 private readonly enemies=document.createElement('section');
 private readonly enemyTitle=document.createElement('strong');
 private readonly selfPortrait=document.createElement('img');
 private readonly selfName=document.createElement('span');
 private readonly partnerPortrait=document.createElement('img');
 private readonly partnerName=document.createElement('span');
 private second!:HTMLElement;
 private opponent?:HTMLElement;
 private firstSelect?:HTMLSelectElement;
 private enemySlot=0;
 private enemyPicker?:ReturnType<typeof choiceRow>;
 private readonly enemySelect=document.createElement('select');
 private readonly slots=document.createElement('div');
 private readonly slotButtons:HTMLButtonElement[]=[];
 private readonly selects={} as Record<Side,HTMLSelectElement>;
 private readonly refreshers={} as Record<Side,()=>void>;
 private picks:RosterPicks={near:'kai',far:'mai'};
 constructor(){
  this.el.className='jb-partners jb-lineup';this.el.hidden=true;
  this.own.className='jb-lineup-side jb-lineup-own';this.enemies.className='jb-lineup-side jb-lineup-enemies';
  const ownTitle=document.createElement('strong');ownTitle.className='jb-lineup-heading';ownTitle.textContent='ĐỘI BẠN';
  this.enemyTitle.className='jb-lineup-heading';this.enemyTitle.textContent='ĐỐI THỦ';
  const self=document.createElement('div');self.className='jb-lineup-self';this.selfPortrait.alt='';
  self.append(this.selfPortrait,this.selfName);
  const teammate=document.createElement('div');teammate.className='jb-lineup-self jb-lineup-teammate';this.partnerPortrait.alt='';
  teammate.append(this.partnerPortrait,this.partnerName);
  const ownSlots=document.createElement('div');ownSlots.className='jb-enemy-slots jb-own-slots';ownSlots.append(self,teammate);
  this.own.append(ownTitle,ownSlots);this.enemies.append(this.enemyTitle);
  this.el.append(this.own,this.enemies);
  for(const [side,name] of SEATS){
   const select=document.createElement('select');
   select.setAttribute('aria-label',name);
   // The empty value leaves the choice to the game.
   select.replaceChildren(new Option('Tự động',''),...ROSTER.map(c=>new Option(c.label,c.id)));
   select.onchange=()=>this.sync(this.picks);
   this.selects[side]=select;const view=choiceRow(select,id=>ROSTER.find(c=>c.id===id)?.avatar??'');this.refreshers[side]=view.refresh;
   if(side==='near')this.own.append(view.el);else{this.second=view.el;this.enemies.append(view.el);}
  }
 }
 /** Place the first opponent alongside the second without creating another selector. */
 setOpponent(row:HTMLElement):void{
  this.opponent=row;this.firstSelect=row.querySelector('select')!;this.enemies.insertBefore(row,this.second);
  this.slots.className='jb-enemy-slots';
  for(let i=0;i<2;i++){
   const btn=document.createElement('button');btn.type='button';btn.className='jb-enemy-slot';
   const img=document.createElement('img');img.alt='';
   const name=document.createElement('span');btn.append(img,name);
   btn.onclick=()=>{this.enemySlot=i;this.refreshEnemies();};
   this.slotButtons.push(btn);this.slots.append(btn);
  }
  this.enemySelect.setAttribute('aria-label','Chọn nhân vật đối thủ');
  this.enemySelect.replaceChildren(new Option('Tự động',''),...ROSTER.map(c=>new Option(c.label,c.id)));
  this.enemyPicker=choiceRow(this.enemySelect,id=>ROSTER.find(c=>c.id===id)?.avatar??'');
  this.enemyPicker.el.classList.add('jb-shared-enemy-picker');
  this.enemySelect.onchange=()=>{
   const target=this.enemySlot===0?this.firstSelect!:this.selects.far;
   if(this.enemySelect.value===''&&this.enemySlot===0)return;
   target.value=this.enemySelect.value;target.dispatchEvent(new Event('change',{bubbles:true}));this.refreshEnemies();
  };
  this.enemies.append(this.slots,this.enemyPicker.el);this.refreshEnemies();
 }
 /** Show the active opponent slot and update the one shared roster. */
 private refreshEnemies():void{
  if(!this.firstSelect||!this.enemyPicker)return;
  const {far,partners}=this.lineup(this.picks);
  const selected=[far,partners!.far];
  this.slotButtons.forEach((btn,i)=>{
   const person=CHARACTERS[selected[i]];
   const name='Đối thủ '+(i+1)+' · '+person.label+(i===1&&!this.selects.far.value?' (tự động)':'');
   btn.querySelector('img')!.src=person.avatar;btn.querySelector('span')!.textContent=name;
   btn.setAttribute('aria-label',name);btn.setAttribute('aria-pressed',String(this.enemySlot===i));
  });
  this.enemySelect.options[0]!.disabled=this.enemySlot===0;
  this.enemySelect.value=(this.enemySlot===0?this.firstSelect:this.selects.far).value;
  this.enemyPicker.el.querySelector('.jb-choice-title')!.textContent='Chọn cho đối thủ '+(this.enemySlot+1);
  this.enemyPicker.refresh();
 }
 /** Hide teammate and second rival for singles; hide the whole lineup for online queues. */
 setMode(doubles:boolean,online:boolean):void{
  this.el.hidden=online;this.el.classList.toggle('jb-lineup-doubles',doubles);
  this.own.hidden=!doubles;this.second.hidden=true;this.enemyTitle.hidden=!doubles;
  if(this.opponent)this.opponent.hidden=doubles;
  this.slots.hidden=!doubles;if(this.enemyPicker)this.enemyPicker.el.hidden=!doubles;
  this.refreshEnemies();
  const title=this.opponent?.querySelector('.jb-choice-title');if(title)title.textContent=doubles?'Đối thủ 1':'Đối thủ máy';
 }
 /** Follow the player's and the opponent's characters, and show whom an automatic choice gives. */
 sync(picks:RosterPicks):void{
  this.picks=picks;this.selfPortrait.src=CHARACTERS[picks.near].avatar;this.selfName.textContent=CHARACTERS[picks.near].label+' · Bạn';
  const {partners}=this.lineup(picks);const teammate=CHARACTERS[partners!.near];this.partnerPortrait.src=teammate.avatar;this.partnerName.textContent='Đồng đội · '+teammate.label+(!this.selects.near.value?' (tự động)':'');
  for(const [side] of SEATS){
   const {label}=CHARACTERS[partners![side]];

   this.selects[side].options[0]!.text=this.selects[side].value?'Tự động':label+' (tự động)';this.refreshers[side]();
  }
  this.refreshEnemies();
 }
 /** The full doubles lineup for these two characters. */
 lineup(picks:RosterPicks):CourtPicks{
  const chosen=(side:Side)=>ROSTER.find(c=>c.id===this.selects[side].value)?.id;
  return withPartners({...picks,partners:{near:chosen('near'),far:chosen('far')}});
 }
}

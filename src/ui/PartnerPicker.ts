import {withPartners,type CourtPicks} from '../game/DoublesLineup';
import type {Side} from '../game/types';
import {CHARACTERS,ROSTER,type RosterPicks} from '../player/CharacterCatalog';
import './doubles.css';

const SEATS=[['near','Đồng đội'],['far','Đối thủ 2']] as const;
/** Lobby row for the two other doubles players. Kept for the visit, like the opponent and the difficulty. */
export class PartnerPicker{
 readonly el=document.createElement('div');
 private readonly selects={} as Record<Side,HTMLSelectElement>;
 private readonly portraits={} as Record<Side,HTMLImageElement>;
 private picks:RosterPicks={near:'kai',far:'mai'};
 constructor(){
  this.el.className='jb-partners';this.el.hidden=true;
  for(const [side,name] of SEATS){
   const label=document.createElement('label'),caption=document.createElement('small'),select=document.createElement('select'),portrait=document.createElement('img');
   caption.textContent=name;select.setAttribute('aria-label',name);portrait.alt='';
   // The empty value leaves the choice to the game.
   select.replaceChildren(new Option('Tự động',''),...ROSTER.map(c=>new Option(c.label,c.id)));
   select.onchange=()=>this.sync(this.picks);
   this.selects[side]=select;this.portraits[side]=portrait;
   label.append(portrait,caption,select);this.el.append(label);
  }
 }
 /** Follow the player's and the opponent's characters, and show whom an automatic choice gives. */
 sync(picks:RosterPicks):void{
  this.picks=picks;
  const {partners}=this.lineup(picks);
  for(const [side] of SEATS){
   const {label,avatar}=CHARACTERS[partners![side]];
   this.portraits[side].src=avatar;
   this.selects[side].options[0]!.text=this.selects[side].value?'Tự động':label+' (tự động)';
  }
 }
 /** The full doubles lineup for these two characters. */
 lineup(picks:RosterPicks):CourtPicks{
  const chosen=(side:Side)=>ROSTER.find(c=>c.id===this.selects[side].value)?.id;
  return withPartners({...picks,partners:{near:chosen('near'),far:chosen('far')}});
 }
}

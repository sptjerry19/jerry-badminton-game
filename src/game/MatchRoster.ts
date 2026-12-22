import type { CharacterId, InputSource, SeatId, Side, TeamId } from './types';

/** One stable place in a lineup. Display identity and model are independent. */
export interface MatchSeat {
 readonly id:SeatId;
 readonly teamId:TeamId;
 readonly side:Side;
 readonly characterId:CharacterId;
 readonly displayName:string;
 readonly inputSource:InputSource;
 readonly accountId?:string;
}

/** A nullable local controller allows spectating without transferring input. */
export interface MatchRosterConfig {
 readonly seats:readonly MatchSeat[];
 readonly localControllerSeatId:SeatId|null;
 readonly viewerSeatId:SeatId|null;
}

/** Validated, immutable two- or four-seat lineup; does not start a simulation. */
export class MatchRoster {
 readonly seats:readonly MatchSeat[];
 readonly localControllerSeatId:SeatId|null;
 readonly viewerSeatId:SeatId|null;

 constructor(data:MatchRosterConfig){
  if(data.seats.length!==2&&data.seats.length!==4)throw new Error('A roster requires two or four seats');
  const count=data.seats.length/2,seen=new Set<SeatId>();
  for(const seat of data.seats){
   if(!/^s[1-4]$/.test(seat.id)||seen.has(seat.id))throw new Error('Invalid or duplicate seat ID');
   seen.add(seat.id);
  }
  const a=data.seats.filter(seat=>seat.teamId==='A'),b=data.seats.filter(seat=>seat.teamId==='B');
  if(a.length!==count||b.length!==count)throw new Error('Both teams require an equal number of seats');
  const aSide=a[0].side,bSide=b[0].side;
  if((aSide!=='near'&&aSide!=='far')||(bSide!=='near'&&bSide!=='far')||aSide===bSide||
   a.some(seat=>seat.side!==aSide)||b.some(seat=>seat.side!==bSide))throw new Error('Teams require opposing court sides');
  const controller=data.seats.find(seat=>seat.id===data.localControllerSeatId);
  if(data.localControllerSeatId!==null&&controller?.inputSource!=='keyboard')throw new Error('Local control requires a keyboard seat');
  if(data.viewerSeatId!==null&&!seen.has(data.viewerSeatId))throw new Error('Unknown viewer seat');
  this.seats=Object.freeze(data.seats.map(seat=>Object.freeze({...seat})));
  this.localControllerSeatId=data.localControllerSeatId;
  this.viewerSeatId=data.viewerSeatId;
 }

 /** Find a seat without assuming where it stands or who views it. */
 seat(id:SeatId):MatchSeat|undefined{return this.seats.find(seat=>seat.id===id);}

 /** All seats sharing this geometric half of the court. */
 seatsOnSide(side:Side):readonly MatchSeat[]{return this.seats.filter(seat=>seat.side===side);}

 /** Change a character without changing who owns, controls, or views the seat. */
 withCharacter(id:SeatId,characterId:CharacterId):MatchRoster{
  if(!this.seat(id))throw new Error('Unknown character selection seat');
  return new MatchRoster({...this,seats:this.seats.map(seat=>seat.id===id?{...seat,characterId}:seat)});
 }
}

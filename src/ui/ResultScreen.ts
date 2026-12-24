import type {Side} from '../game/types';
import {MenuPanel,menuButton} from './MainMenu';
export interface ResultData{score:Record<Side,number>;labels?:Readonly<Record<Side,string>>;fastestSmashKmh:number;winners:number;unforcedErrors:number;avgTimingMs:number;}
/** Displays the finished score and basic match statistics. */
export class ResultScreen extends MenuPanel{
 private readonly stats=document.createElement('p');
 private readonly note=document.createElement('p');
 private readonly replay:HTMLButtonElement;
 constructor(parent:HTMLElement,a:{rematch:()=>void;menu:()=>void;replay:()=>void}){super(parent,'Kết quả');this.replay=menuButton('Xem lại',a.replay);this.note.setAttribute('role','status');
  this.content.append(this.stats,this.note,menuButton('Đấu lại',a.rematch),this.replay,menuButton('Về menu',a.menu));}
 /** Why the match cannot be watched again; empty when it can. */
 say(text:string):void{this.note.textContent=text;this.note.hidden=!text;}
 /** Populate the results before showing the panel. `replay`: the match was recorded. */
 update(d:ResultData,replay=false):void{this.say('');this.replay.hidden=!replay;this.stats.textContent=`${d.labels?.near??'KAI'} ${d.score.near} : ${d.score.far} ${d.labels?.far??'MAI'} · Đập nhanh nhất: ${d.fastestSmashKmh} km/h · Thắng trực tiếp: ${d.winners} · Tự đánh hỏng: ${d.unforcedErrors} · Lệch trung bình: ${Math.round(d.avgTimingMs)}ms`;}
}

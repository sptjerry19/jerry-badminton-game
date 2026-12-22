import type {Side} from '../game/types';
import {MenuPanel,menuButton} from './MainMenu';
export interface ResultData{score:Record<Side,number>;labels?:Readonly<Record<Side,string>>;fastestSmashKmh:number;winners:number;unforcedErrors:number;avgTimingMs:number;}
/** Displays the finished score and basic match statistics. */
export class ResultScreen extends MenuPanel{
 private readonly stats=document.createElement('p');
 constructor(parent:HTMLElement,a:{rematch:()=>void;menu:()=>void}){super(parent,'Kết quả');this.content.append(this.stats,menuButton('Đấu lại',a.rematch),menuButton('Về menu',a.menu));}
 /** Populate the results before showing the panel. */
 update(d:ResultData):void{this.stats.textContent=`${d.labels?.near??'KAI'} ${d.score.near} : ${d.score.far} ${d.labels?.far??'MAI'} · Đập nhanh nhất: ${d.fastestSmashKmh} km/h · Thắng trực tiếp: ${d.winners} · Tự đánh hỏng: ${d.unforcedErrors} · Lệch trung bình: ${Math.round(d.avgTimingMs)}ms`;}
}

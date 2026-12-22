import {MenuPanel,menuButton} from './MainMenu';
import type {AcademySession} from '../training/AcademySession';
export interface AcademyActions{
 tutorial():void;sample():void;practice():void;official():void;next():void;match():void;back():void;
}
const FEEDBACK={early:'Sớm',late:'Muộn','on-time':'Đúng nhịp','out-of-reach':'Ngoài tầm',
 abandoned:'Bỏ cầu / hết giờ','wrong-shot':'Sai loại cú','off-target':'Ngoài vùng đích'} as const;
/** Academy entry, instructions, previews and the separate official counter. */
export class AcademyPanel extends MenuPanel{
 private readonly status=document.createElement('p');
 private readonly next:HTMLButtonElement;
 constructor(parent:HTMLElement,actions:AcademyActions){
  super(parent,'Học viện');
  this.status.setAttribute('role','status');this.next=menuButton('Lượt chính thức tiếp theo',actions.next);
  this.content.append(this.status,menuButton('Hướng dẫn tân thủ',actions.tutorial),menuButton('Xem mẫu đường cầu',actions.sample),
   menuButton('Thử / thử lại',actions.practice),menuButton('Bắt đầu bài chính thức',actions.official),this.next,
   menuButton('Vào trận đầu',actions.match),menuButton('Bỏ qua / về hồ sơ',actions.back));
 }
 /** Render measured outcomes; sample and practice never increase the official counter. */
 update(state:ReturnType<AcademySession['snapshot']>,note:string):void{
  const last=state.latest;
  const feedback=last?(last.success?'Đạt · ':'Chưa đạt · ')+FEEDBACK[last.feedback]:'';
  this.status.textContent=[note,feedback,'Chính thức: '+state.results.length+'/10',
   state.meanAbsoluteMs===null?'':'Lệch TB: '+Math.round(state.meanAbsoluteMs)+' ms',
   state.finished?'Kết quả: '+state.correct+'/10 · '+state.stars+' sao':''].filter(Boolean).join(' · ');
  this.next.disabled=state.finished||!state.results.length;
 }
}

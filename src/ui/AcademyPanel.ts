import './academy.css';
import {MenuPanel,menuButton} from './MainMenu';
import type {AcademyFeedback} from '../training/AcademySession';
import type {LessonDirector} from '../training/LessonDirector';
import type {GuestProfile} from '../profile/GuestProfileStore';
import {LESSONS,lessonName,lessonUnlocked,minCorrect} from '../training/Lessons';
import {config} from '../game/GameConfig';
import {lessonCards,updateLessonCards} from './VisualChoice';
export interface AcademyActions{
 tutorial():void;select(lesson:number):void;sample():void;practice():void;official():void;next():void;fix():void;match():void;back():void;
}
const FEEDBACK:Record<AcademyFeedback,string>={early:'Sớm',late:'Muộn','on-time':'Đúng nhịp','out-of-reach':'Ngoài tầm',
 abandoned:'Bỏ cầu / hết giờ','wrong-shot':'Sai loại cú','off-target':'Ngoài vùng đích',
 net:'Cầu không qua lưới',out:'Ngoài sân','wrong-box':'Sai ô chéo','wrong-depth':'Sai độ sâu','wrong-direction':'Sai hướng','wrong-half':'Sai nửa sân',
 landed:'Chạm cầu khi đã tiếp đất','no-save':'Thiếu động tác cứu cầu','wrong-order':'Sai thứ tự kỹ thuật','not-pulled':'Chưa kéo đối thủ tới lưới',
 'rally-over':'Pha cầu kết thúc trước khi xong mục tiêu','no-centre':'Chưa về giữa',timeout:'Hết giờ'};
const reason=(r:{feedback:AcademyFeedback;missSide:'left'|'right'|null;technique:string}):string=>FEEDBACK[r.feedback]+
 (r.missSide?r.missSide==='left'?' bên trái':' bên phải':'')+(r.feedback==='wrong-shot'||r.feedback==='wrong-order'?' · cần '+r.technique:'');
/** Lesson title with the best saved result of a profile. */
export function lessonLabel(id:number,stars:Readonly<Record<string,number>>):string{
 const best=stars[id];
 return lessonName(id)+' · '+LESSONS[id-1].title+' · '+(best!==undefined?best+' sao':lessonUnlocked(stars,id)?'Đã mở':'Đang khóa');
}
/** Academy entry, instructions, previews and the separate official counter. */
export class AcademyPanel extends MenuPanel{
 private readonly status=document.createElement('p');
 private readonly lesson=document.createElement('select');
 private readonly cards:HTMLElement;
 private readonly official:HTMLButtonElement;
 private readonly next:HTMLButtonElement;
 private readonly fix:HTMLButtonElement;
 private readonly faults=document.createElement('ul');
 constructor(parent:HTMLElement,actions:AcademyActions){
  super(parent,'Học viện');this.content.classList.add('jb-academy');
  this.status.setAttribute('role','status');this.next=menuButton('Lượt chính thức tiếp theo',actions.next);
  this.official=menuButton('Bắt đầu bài chính thức',actions.official);
  this.fix=menuButton('Tập lại lỗi',actions.fix);
  const label=document.createElement('label');label.textContent='Bài học ';label.append(this.lesson);label.hidden=true;
  this.cards=lessonCards(id=>{this.lesson.value=String(id);this.lesson.dispatchEvent(new Event('change',{bubbles:true}));});
  for(const event of ['keydown','keyup'])this.lesson.addEventListener(event,e=>e.stopPropagation());
  this.lesson.onchange=()=>actions.select(Number(this.lesson.value));
  this.content.append(label,this.cards,this.status,this.faults,this.fix,menuButton('Hướng dẫn tân thủ',actions.tutorial),menuButton('Xem mẫu đường cầu',actions.sample),
   menuButton('Thử / thử lại',actions.practice),this.official,this.next,
   menuButton('Vào trận đầu',actions.match),menuButton('Bỏ qua / về hồ sơ',actions.back));
 }
 /** Render measured outcomes; sample and practice never increase the official counter. */
 update(state:ReturnType<LessonDirector['snapshot']>,note:string,lesson:number,profile:GuestProfile):void{
  const stars=profile.academy,best=profile.academyBest?.[lesson];
  this.lesson.replaceChildren(...LESSONS.map(l=>new Option(lessonLabel(l.id,stars),String(l.id))));this.lesson.value=String(lesson);updateLessonCards(this.cards,lesson,stars);
  const last=state.latest;
  const feedback=last?(last.success?'Đạt · ':'Chưa đạt · ')+reason(last):'';
  // A clearly mistimed contact explains a miss better than the landing alone.
  const error=last&&!last.success&&last.contact?last.contact.errorMs:0,open=lessonUnlocked(stars,lesson);
  this.status.textContent=[open?'':'Cần 1 sao ở '+lessonName(lesson-1).toLowerCase()+' để làm chính thức',note,feedback,
   Math.abs(error)>config.swing.goodMs?(error<0?'Đánh sớm ':'Đánh muộn ')+Math.round(Math.abs(error))+' ms':'',
   lesson===1?'':'Chính thức: '+state.results.length+'/10',
   state.meanAbsoluteMs===null?'':'Lệch TB: '+Math.round(state.meanAbsoluteMs)+' ms',
   state.finished?'Kết quả: '+state.correct+'/10 · '+state.stars+' sao'+(state.topSmashKmh?' · đập nhanh nhất '+state.topSmashKmh+' km/h':''):'',
   stars[lesson]===undefined?'':'Kỷ lục: '+(best?.correct??minCorrect(stars[lesson]))+'/10 · '+stars[lesson]+' sao'+(best?.smashKmh?' · '+best.smashKmh+' km/h':''),
   'Tổng: '+Object.values(stars).reduce((sum,n)=>sum+n,0)+'/'+LESSONS.length*3+' sao'].filter(Boolean).join(' · ');
  this.faults.replaceChildren(...state.faults.map(({index,result,advice},i)=>{
   const item=document.createElement('li'),again=state.fixed[i];
   item.textContent='Lượt '+(index+1)+' · '+reason(result)+'. '+advice+(again?' → Tập lại: '+(again.success?'đạt':reason(again)):'');return item;
  }));
  this.faults.hidden=this.fix.hidden=!state.faults.length;
  this.fix.textContent=state.fixed.length>0&&state.fixed.length<state.faults.length?'Tập lỗi tiếp theo':'Tập lại lỗi';
  this.official.disabled=!open;this.next.disabled=!open||state.finished||!state.results.length;
 }
}

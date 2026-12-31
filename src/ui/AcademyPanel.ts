import './academy.css';
import {MenuPage,menuButton} from './MainMenu';
import type {AcademyFeedback} from '../training/AcademySession';
import type {LessonDirector} from '../training/LessonDirector';
import type {GuestProfile} from '../profile/GuestProfileStore';
import {LESSONS,lessonName,lessonUnlocked,minCorrect} from '../training/Lessons';
import {config} from '../game/GameConfig';
import {lessonCards,lessonIllustration,updateLessonCards} from './VisualChoice';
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
export class AcademyPanel extends MenuPage{
 private readonly status=document.createElement('p');
 private readonly total:HTMLElement;
 private readonly number=document.createElement('p');
 private readonly name=document.createElement('h2');
 private readonly facts=document.createElement('div');
 private readonly art=document.createElement('div');
 private readonly lesson=document.createElement('select');
 private readonly cards:HTMLElement;
 private readonly official:HTMLButtonElement;
 private readonly next:HTMLButtonElement;
 private readonly fix:HTMLButtonElement;
 private readonly faults=document.createElement('ul');
 constructor(parent:HTMLElement,actions:AcademyActions){
  const total=document.createElement('span');super(parent,'Học viện',actions.back,total);this.total=total;this.content.classList.add('jb-full','jb-academy');
  this.total.className='jb-academy-total';this.number.className='jb-tag';this.facts.className='jb-facts';
  this.status.setAttribute('role','status');this.next=menuButton('Lượt chính thức tiếp theo',actions.next);
  this.official=menuButton('Bắt đầu bài chính thức',actions.official);this.official.className='jb-primary';
  this.fix=menuButton('Tập lại lỗi',actions.fix);
  const label=document.createElement('label');label.textContent='Bài học ';label.append(this.lesson);label.hidden=true;
  this.cards=lessonCards(id=>{this.lesson.value=String(id);this.lesson.dispatchEvent(new Event('change',{bubbles:true}));});
  for(const event of ['keydown','keyup'])this.lesson.addEventListener(event,e=>e.stopPropagation());
  this.lesson.onchange=()=>actions.select(Number(this.lesson.value));
  const detail=document.createElement('section'),about=document.createElement('div'),buttons=document.createElement('div');
  detail.className='jb-academy-detail';about.className='jb-academy-about';buttons.className='jb-academy-actions';
  const rule=document.createElement('p');rule.className='jb-academy-rule';rule.textContent='Đạt '+[1,2,3].map(minCorrect).join(', ')+' trên 10 lần để được 1, 2, 3 sao.';
  about.append(this.art,this.number,this.name,this.status,this.facts,rule,this.faults);
  buttons.append(this.official,this.next,this.fix,menuButton('Xem mẫu đường cầu',actions.sample),menuButton('Thử / thử lại',actions.practice),
   menuButton('Hướng dẫn tân thủ',actions.tutorial),menuButton('Vào trận đầu',actions.match));
  detail.append(about,buttons);this.content.append(label,this.cards,detail);
 }
 override show():void{super.show();this.cards.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'});}
 /** Render measured outcomes; sample and practice never increase the official counter. */
 update(state:ReturnType<LessonDirector['snapshot']>,note:string,lesson:number,profile:GuestProfile):void{
  const stars=profile.academy,best=profile.academyBest?.[lesson];
  this.lesson.replaceChildren(...LESSONS.map(l=>new Option(lessonLabel(l.id,stars),String(l.id))));this.lesson.value=String(lesson);updateLessonCards(this.cards,lesson,stars);
  const last=state.latest;
  const feedback=last?(last.success?'Đạt · ':'Chưa đạt · ')+reason(last):'';
  // A clearly mistimed contact explains a miss better than the landing alone.
  const error=last&&!last.success&&last.contact?last.contact.errorMs:0,open=lessonUnlocked(stars,lesson);
  this.number.textContent=lessonName(lesson);this.name.textContent=LESSONS[lesson-1].title;this.art.replaceChildren(lessonIllustration(lesson));
  this.total.textContent='★ '+Object.values(stars).reduce((sum,n)=>sum+n,0)+'/'+LESSONS.length*3;this.total.setAttribute('aria-label','Tổng: '+this.total.textContent.slice(2)+' sao');
  this.status.textContent=[open?'':'Cần 1 sao ở '+lessonName(lesson-1).toLowerCase()+' để làm chính thức',note,feedback,
   Math.abs(error)>config.swing.goodMs?(error<0?'Đánh sớm ':'Đánh muộn ')+Math.round(Math.abs(error))+' ms':'',
   state.finished?'Kết quả: '+state.correct+'/10 · '+state.stars+' sao'+(state.topSmashKmh?' · đập nhanh nhất '+state.topSmashKmh+' km/h':''):''].filter(Boolean).join(' · ');
  this.facts.replaceChildren(...[lesson===1?'':'Chính thức: '+state.results.length+'/10',
   state.meanAbsoluteMs===null?'':'Lệch TB: '+Math.round(state.meanAbsoluteMs)+' ms',
   stars[lesson]===undefined?'':'Kỷ lục: '+(best?.correct??minCorrect(stars[lesson]))+'/10 · '+stars[lesson]+' sao'+(best?.smashKmh?' · '+best.smashKmh+' km/h':'')]
   .filter(Boolean).map(text=>{const span=document.createElement('span');span.textContent=text;return span;}));
  this.faults.replaceChildren(...state.faults.map(({index,result,advice},i)=>{
   const item=document.createElement('li'),again=state.fixed[i];
   item.textContent='Lượt '+(index+1)+' · '+reason(result)+'. '+advice+(again?' → Tập lại: '+(again.success?'đạt':reason(again)):'');return item;
  }));
  this.faults.hidden=this.fix.hidden=!state.faults.length;
  this.fix.textContent=state.fixed.length>0&&state.fixed.length<state.faults.length?'Tập lỗi tiếp theo':'Tập lại lỗi';
  // Mid-way through an official run the next attempt is the main way on; the other button starts over.
  const running=open&&!state.finished&&state.results.length>0;
  this.next.classList.toggle('jb-primary',running);this.official.classList.toggle('jb-primary',!running);this.next.hidden=!running;
  this.official.disabled=!open;this.next.disabled=!open||state.finished||!state.results.length;
 }
}

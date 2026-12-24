import {COURT,inSingles,serviceBox,type Box} from '../court/CourtGeometry';
import {config} from '../game/GameConfig';
import type {ShotType} from '../game/types';
import type {AttemptResult} from './AcademySession';
import {FEEDER_POS,type FeedKind} from './Feeder';

export const ALPHA_ATTEMPTS=10;
export type LandingFault='net'|'out'|'off-target'|'wrong-box'|'wrong-depth'|'wrong-direction'|'wrong-half'|'rally-over';
type Spot={readonly x:number;readonly z:number};
export type Circle=Spot&{readonly radius:number};
/** What one attempt asks for, and how its landing is judged. */
export interface Goal {
 /** Vietnamese name of the requested stroke, reused in the feedback. */
 readonly technique:string;
 /** Strokes that count; without a list any legal return does. */
 readonly shots?:readonly ShotType[];
 /** Both feet must be on the floor at contact. */
 readonly grounded?:boolean;
 /** The feet must still be off the floor at contact. */
 readonly airborne?:boolean;
 /** The contact must come out of a dive or lunge. */
 readonly save?:boolean;
 /** The live opponent must stand no farther than this from the net when the shuttle is struck. */
 readonly pullDepth?:number;
 /** First corner, centre, second corner: walked in this order, without a shuttle. */
 readonly route?:readonly [Circle,Circle,Circle];
 /** Further shuttles of the same attempt, each with its own target. */
 readonly chain?:readonly Goal[];
 readonly zone:Box;
 /** Reason when a legal landing misses the zone sideways, or in depth. */
 readonly missX:LandingFault;
 readonly missZ:LandingFault;
 /** Service court of the learner; the shuttle must then cross to the diagonal box. */
 readonly service?:'right'|'left';
}
interface Stroke {readonly button:'power'|'soft'|'smash'|'save';readonly back?:boolean;readonly jump?:boolean}
/** One scripted attempt. */
export interface LessonStep extends Goal {
 /** Suggested standing point and aim, also followed by the sample. */
 readonly stand:Spot;
 readonly aim:Spot;
 /** Launcher script; a lesson without one starts from the learner's own serve. */
 readonly feed?:Spot&{readonly kind:FeedKind;readonly from:Spot&{readonly y:number}};
 readonly stroke:Stroke;
 readonly pc:string;
 readonly touch:string;
 readonly chain?:readonly LessonStep[];
 /** Starting point of a live opponent, and how to finish once that opponent has answered. */
 readonly rival?:Spot;
 readonly finish?:{readonly aim:Spot;readonly stroke:Stroke;readonly pc:string;readonly touch:string};
}
/** Lessons 1–12 of the Academy syllabus (docs/jerry-roadmap.md, section 4). */
export const LESSONS=[
 {id:1,title:'Di chuyển và ngắm'},{id:2,title:'Giao ngắn và dài'},{id:3,title:'Phông và nâng'},
 {id:4,title:'Bỏ nhỏ và gài lưới'},{id:5,title:'Tạt và phản tạt'},{id:6,title:'Đập đứng'},
 {id:7,title:'Nhảy đập'},{id:8,title:'Phòng thủ'},{id:9,title:'Cứu cầu'},
 {id:10,title:'Di chuyển sáu góc'},{id:11,title:'Liên hoàn ba cú'},{id:12,title:'Chiến thuật với bot'},
] as const;
/** Two-digit lesson name used in every list and message. */
export const lessonName=(id:number):string=>'Bài '+String(id).padStart(2,'0');
/** The next lesson opens from one star; the first is always open and nothing follows the last. */
export const lessonUnlocked=(stars:Readonly<Record<string,number>>,id:number):boolean=>id===1||id<=LESSONS.length&&(stars[id-1]??0)>=1;
/** Stars for a finished run: 6/8/10 correct attempts. */
export const starsFor=(correct:number):number=>correct>=10?3:correct>=8?2:correct>=6?1:0;
/** Fewest correct attempts behind a star count, for profiles saved before records were kept. */
export const minCorrect=(stars:number):number=>[0,6,8,10][stars]??0;

const FAR=FEEDER_POS;
const W=COURT.singlesHalfWidth,BACK=-COURT.halfLength;
/** Middle of the receiving box, between its short service line and the back line. */
export const SERVE_MID=-(COURT.shortService+COURT.halfLength)/2;
const REAR:Box={minX:-W,maxX:W,minZ:BACK,maxZ:-4.6};
const FRONT_RIGHT:Box={minX:0,maxX:W,minZ:-2.8,maxZ:0};
const COURT_FAR:Box={minX:-W,maxX:W,minZ:BACK,maxZ:0};
const RIGHT_HALF:Box={minX:0,maxX:W,minZ:BACK,maxZ:0};

function serve(index:number):LessonStep{
 const short=index%2===0,service=(['right','left','left','right'] as const)[index%4];
 const box=serviceBox('far',service),x=(box.minX+box.maxX)/2;
 return {technique:short?'giao ngắn':'giao dài',shots:[short?'serveShort':'serveLong'],service,
  zone:short?{...box,minZ:SERVE_MID}:{...box,maxZ:SERVE_MID},missX:'wrong-box',missZ:'wrong-depth',
  stand:{x:-x,z:-SERVE_MID},aim:{x,z:short?-2.7:-5.6},stroke:{button:'power'},
  pc:short?'Giao ngắn: ngắm trong 1 m đầu ô sáng rồi bấm chuột trái.':'Giao dài: ngắm sâu vào ô sáng rồi bấm chuột trái.',
  touch:short?'Giao ngắn: vuốt nửa phải màn hình để ngắm 1 m đầu ô sáng rồi chạm Giao cầu.':'Giao dài: vuốt nửa phải màn hình để ngắm sâu vào ô sáng rồi chạm Giao cầu.'};
}
function clearOrLift(index:number):LessonStep{
 const x=index%4<2?.8:-.8,goal={zone:REAR,missX:'off-target',missZ:'off-target',aim:{x:0,z:-5.7}} as const;
 return index%2===0?{...goal,technique:'phông',shots:['clear','attackClear'],
  stand:{x,z:4},feed:{kind:'lift',x:x+.35,z:3.55,from:FAR},stroke:{button:'power',back:true},
  pc:'Phông cầu cao: ngắm cuối sân, giữ S khi nhả chuột trái.',touch:'Phông cầu cao: kéo nút Đánh lên tới khi vòng ngắm vào vùng sáng rồi thả.'}
 :{...goal,technique:'nâng',shots:['lift'],
  // Fast and flat: the shuttle is already below net height when it comes into reach.
  stand:{x,z:3.95},feed:{kind:'smash',x:x+.25,z:3,from:{x,y:2.6,z:-5}},stroke:{button:'soft',back:true},
  pc:'Nâng cầu thấp: ngắm cuối sân, bấm chuột phải.',touch:'Nâng cầu thấp: kéo nút Đánh lên tới khi vòng ngắm vào vùng sáng rồi thả.'};
}
function dropOrNet(index:number):LessonStep{
 const x=index%4<2?.8:-.8,goal={zone:FRONT_RIGHT,missX:'off-target',missZ:'off-target',stroke:{button:'power'}} as const;
 return index%2===0?{...goal,technique:'bỏ nhỏ',shots:['drop','fastDrop'],aim:{x:1.3,z:-1.8},
  stand:{x,z:5},feed:{kind:'lift',x:x+.35,z:4.55,from:FAR},
  pc:'Bỏ nhỏ: lùi cuối sân, ngắm sát lưới bên phải rồi bấm chuột trái.',touch:'Bỏ nhỏ: lùi về vòng vàng, kéo nút Đánh xuống bên phải tới khi vòng ngắm vào vùng sáng rồi thả.'}
 // The single touch stroke button names every shallow stroke a drop, so both names count beside the net.
 :{...goal,technique:'gài lưới',shots:['netShot','drop'],aim:{x:1.3,z:-1.3},
  stand:{x,z:1.9},feed:{kind:'short',x:x+.4,z:1.1,from:FAR},
  pc:'Gài lưới: lên sát lưới, ngắm gần lưới bên phải rồi bấm chuột trái.',touch:'Gài lưới: lên vòng vàng, kéo nút Đánh xuống bên phải tới khi vòng ngắm vào vùng sáng rồi thả.'};
}
function drive(index:number):LessonStep{
 const right=index%2===0,side=right?1:-1;
 return {technique:right?'tạt':'phản tạt',shots:['drive'],
  zone:right?{minX:-W,maxX:0,minZ:BACK,maxZ:0}:RIGHT_HALF,missX:'wrong-direction',missZ:'out',
  stand:{x:side*.8,z:4.4},aim:{x:-side*1.4,z:-4.6},feed:{kind:'drive',x:side*1.3,z:4,from:{x:side*1.3,y:1.7,z:-3.5}},
  stroke:{button:right?'power':'soft'},
  pc:right?'Tạt chéo sang trái: bấm chuột trái khi cầu ngang người.':'Phản tạt chéo sang phải: bấm chuột phải khi cầu ngang người bên trái.',
  touch:right?'Tạt chéo sang trái: kéo nút Đánh sang trái rồi thả.':'Phản tạt chéo sang phải: kéo nút Đánh sang phải rồi thả.'};
}
const SMASH:LessonStep={technique:'đập đứng',shots:['halfSmash'],grounded:true,zone:RIGHT_HALF,missX:'wrong-half',missZ:'out',
 stand:{x:0,z:3},aim:{x:1.3,z:-4.5},feed:{kind:'lift',x:.35,z:2.55,from:FAR},stroke:{button:'smash'},
 pc:'Đập đứng: vào vòng đón, ngắm nửa phải rồi bấm E, không nhảy.',touch:'Đập đứng: vào vòng vàng, kéo nút Đập sang phải để ngắm nửa phải rồi thả, không chạm Nhảy.'};
const JUMP_SMASH:LessonStep={technique:'nhảy đập',shots:['jumpSmash'],airborne:true,zone:COURT_FAR,missX:'out',missZ:'out',
 stand:{x:0,z:4.2},aim:{x:1,z:-4.8},feed:{kind:'lift',x:.35,z:3.75,from:FAR},stroke:{button:'smash',jump:true},
 pc:'Nhảy đập: vào vòng đón, bấm Space cùng E khi cầu bắt đầu rơi.',touch:'Nhảy đập: vào vòng vàng. Cầu rơi được nửa đường tới đầu thì chạm Nhảy rồi chạm Đập ngay.'};
function defend(index:number):LessonStep{
 const straight=index%2===0,side=index%4<2?1:-1;
 return {technique:straight?'đỡ đập dọc':'đỡ tạt chéo',zone:COURT_FAR,missX:'out',missZ:'out',aim:{x:0,z:-4.8},
  ...straight?{stand:{x:side*.8,z:3.95},feed:{kind:'smash',x:side*.8+.25,z:3,from:{x:side*.8,y:2.6,z:-5}},stroke:{button:'soft',back:true}} as const
   :{stand:{x:side*.8,z:4.4},feed:{kind:'drive',x:side*1.3,z:4,from:{x:-side*1.3,y:1.7,z:-3.5}},stroke:{button:'soft'}} as const,
  pc:straight?'Đỡ đập dọc: đứng thấp trong vòng vàng, bấm chuột phải trả sâu.':'Đỡ tạt chéo: sang vòng vàng, bấm chuột phải khi cầu ngang người.',
  touch:straight?'Đỡ đập dọc: đứng trong vòng vàng, kéo nút Đánh lên trả sâu rồi thả.':'Đỡ tạt chéo: sang vòng vàng, kéo nút Đánh lên trả sâu rồi thả.'};
}
function save(index:number):LessonStep{
 const side=index%2===0?1:-1;
 return {technique:'nhoài cứu cầu',save:true,zone:COURT_FAR,missX:'out',missZ:'out',stand:{x:-side*.5,z:3.4},aim:{x:0,z:-4.5},
  feed:{kind:'drive',x:side*1.6,z:2,from:{x:side*.6,y:2.6,z:-5}},stroke:{button:'save'},
  pc:'Cứu cầu: chờ trong vòng vàng, bấm Q ngay khi cầu qua lưới, ngắm sâu.',touch:'Cứu cầu: chờ trong vòng vàng, chạm Cứu cầu ngay khi cầu qua lưới.'};
}
const CORNERS=[['trước trái',-1,1.2],['trước phải',1,1.2],['giữa trái',-1,3.35],['giữa phải',1,3.35],['sau trái',-1,5.6],['sau phải',1,5.6]] as const;
/** Ten ordered corner pairs (front, middle, back) that visit all six corners. */
const PAIRS=[[0,5],[1,4],[2,3],[4,1],[5,0],[3,2],[0,4],[5,1],[2,5],[3,0]] as const;
function sixCorners(index:number):LessonStep{
 const {cornerX,cornerRadius,centreRadius}=config.academy,[from,to]=PAIRS[index%PAIRS.length].map(i=>CORNERS[i]);
 const corner=([,side,z]:typeof CORNERS[number]):Circle=>({x:side*cornerX,z,radius:cornerRadius});
 const order='góc '+from[0]+' → giữa → góc '+to[0],centre={x:0,z:3.35,radius:centreRadius};
 return {technique:order,route:[corner(from),centre,corner(to)],zone:COURT_FAR,missX:'out',missZ:'out',stand:centre,aim:{x:0,z:-3},
  stroke:{button:'power'},pc:'Sáu góc · '+order+': dùng W/A/S/D, giữ Shift để chạy.',touch:'Sáu góc · '+order+': kéo cần di chuyển theo vòng vàng.'};
}
function combo(index:number):LessonStep{
 const side=index%2===0?1:-1,front:Box=side>0?FRONT_RIGHT:{minX:-W,maxX:0,minZ:-2.8,maxZ:0},where=side>0?'phải':'trái';
 return {...clearOrLift(0),
  pc:'Cú 1/3 · Phông: ngắm cuối sân, giữ S khi nhả chuột trái.',touch:'Cú 1/3 · Phông: kéo nút Đánh lên tới khi vòng ngắm vào vùng sáng rồi thả.',
  chain:[{...dropOrNet(0),zone:front,aim:{x:side*1.3,z:-1.8},
   pc:'Cú 2/3 · Bỏ nhỏ: ngắm sát lưới bên '+where+' rồi bấm chuột trái.',touch:'Cú 2/3 · Bỏ nhỏ: kéo nút Đánh xuống bên '+where+' tới khi vòng ngắm vào vùng sáng rồi thả.'},
  {...SMASH,technique:'đập',shots:['halfSmash','jumpSmash'],grounded:false,
   zone:side>0?RIGHT_HALF:{minX:-W,maxX:0,minZ:BACK,maxZ:0},aim:{x:side*1.3,z:-4.5},
   pc:'Cú 3/3 · Đập: ngắm nửa '+where+' rồi bấm E.',touch:'Cú 3/3 · Đập: kéo nút Đập lên để ngắm nửa '+where+' rồi thả.'}]};
}
function tactics(index:number):LessonStep{
 const side=index%2===0?1:-1,where=side>0?'phải':'trái';
 return {technique:'kéo lên lưới rồi đánh cuối sân',zone:REAR,missX:'rally-over',missZ:'rally-over',pullDepth:config.academy.frontDepth,
  stand:{x:side*.8,z:5},aim:{x:side*.9,z:-1.8},feed:{kind:'lift',x:side*.8+.35,z:4.55,from:FAR},stroke:{button:'power'},rival:{x:0,z:-3.4},
  pc:'Kéo bot lên: bỏ nhỏ sát lưới bên '+where+' bằng chuột trái.',touch:'Kéo bot lên: kéo nút Đánh xuống bên '+where+' tới khi vòng ngắm vào vòng xanh rồi thả.',
  finish:{aim:{x:-side*1.2,z:-5.7},stroke:{button:'power',back:true},
   pc:'Bot còn ở gần lưới: phông ngay xuống vùng cuối sáng, giữ S khi nhả chuột trái.',
   touch:'Bot còn ở gần lưới: kéo nút Đánh lên tới khi vòng ngắm vào vùng sáng cuối sân rồi thả.'}};
}

/** Attempt `index` of lessons 2–12; the script repeats beyond ten practice tries. */
export function lessonStep(lesson:number,index:number):LessonStep{
 switch(lesson){
  case 2:return serve(index);
  case 3:return clearOrLift(index);
  case 4:return dropOrNet(index);
  case 5:return drive(index);
  case 6:return SMASH;
  case 7:return JUMP_SMASH;
  case 8:return defend(index);
  case 9:return save(index);
  case 10:return sixCorners(index);
  case 11:return combo(index);
  case 12:return tactics(index);
  default:throw new RangeError('Lesson '+lesson+' has no shuttle script');
 }
}

/** A touch hint for the player's button layout: the left-handed one swipes on the other half of the screen. */
export const forHand=(hint:string,left:boolean):string=>left?hint.replace('nửa phải màn hình','nửa trái màn hình'):hint;

/** Where to stand and where to send the shuttle when a failed situation is replayed. */
export function correction(step:LessonStep,{feedback,missSide,technique}:AttemptResult):string{
 if(step.route)return feedback==='no-centre'?'Chạm vòng giữa trước khi sang góc thứ hai.':'Đi đúng thứ tự: '+technique+'.';
 const {aim}=[step,...step.chain??[]].find(s=>s.technique===technique)??step;
 const stand=feedback==='out-of-reach'&&missSide&&!step.save?'dịch sang '+(missSide==='left'?'trái':'phải')+' sớm hơn để cầu nằm trong tầm vợt':
  step.save?'chờ trong vòng vàng rồi mới nhoài'+(missSide?missSide==='left'?' sang trái':' sang phải':''):'đứng trong vòng vàng trước khi cầu tới';
 const angle=(feedback==='net'?'đưa cầu cao qua lưới, ':feedback==='out'?'ngắm lùi vào trong biên, ':'')+
  (Math.abs(aim.z)>=4?'trả sâu ':'thả gần lưới ')+(Math.abs(aim.x)<.4?'giữa sân':aim.x>0?'bên phải':'bên trái');
 return 'Vị trí: '+stand+'. Góc trả: '+angle+'.';
}
/** Reason a landing fails its goal, or null inside the zone. Court lines are in; target edges are exact. */
export function landingFault(goal:Goal,p:Spot):LandingFault|null{
 const r=config.shuttle.corkRadius,z=goal.zone;
 if(p.z>=0)return 'net';
 if(!inSingles(p.x,p.z,'far',r))return 'out';
 const line:Box=goal.service?serviceBox('far',goal.service):{minX:-W,maxX:W,minZ:BACK,maxZ:0};
 const snap=(v:number,min:number,max:number)=>v<min&&v>=min-r?min:v>max&&v<=max+r?max:v;
 const x=snap(p.x,line.minX,line.maxX),depth=snap(p.z,line.minZ,line.maxZ);
 if(x<z.minX||x>z.maxX)return goal.missX;
 return depth<z.minZ||depth>z.maxZ?goal.missZ:null;
}

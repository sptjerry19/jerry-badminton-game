/** A visual presentation of a native select. The select remains the sole value source. */
export function visualChoices(select:HTMLSelectElement,art:(id:string)=>HTMLElement,kind:'characters'|'drills'):HTMLElement{
 const grid=document.createElement('div');
 grid.className='jb-visual-choices jb-visual-'+kind;
 grid.setAttribute('role','group');
 grid.setAttribute('aria-label',select.getAttribute('aria-label')??'');
 select.hidden=true;
 grid.append(select);
 const buttons=new Map<string,HTMLButtonElement>();
 const sync=()=>{for(const [value,button] of buttons)button.setAttribute('aria-pressed',String(select.value===value));};
 for(const option of select.options){
  const button=document.createElement('button');
  button.type='button';button.disabled=option.disabled;
  const label=document.createElement('span');label.textContent=option.text;
  button.append(art(option.value),label);
  buttons.set(option.value,button);
  button.onclick=()=>{
   select.value=option.value;sync();
   select.dispatchEvent(new Event('change',{bubbles:true}));
  };
  grid.append(button);
 }
 sync();
 return grid;
}

/** Stylized side-on shuttle trajectory, entirely original vector artwork. */
export function drillIllustration(id:string):HTMLElement{
 const frame=document.createElement('div');frame.className='jb-drill-art';frame.setAttribute('aria-hidden','true');
 const strokes:Record<string,{path:string;color:string;start:string;finish:string}>={
  smash:{path:'M52 24 Q103 18 172 99',color:'#ffd34d',start:'52,24',finish:'172,99'},
  defense:{path:'M40 68 Q92 20 164 45',color:'#72f5c6',start:'40,68',finish:'164,45'},
  net:{path:'M70 45 Q104 12 132 92',color:'#f6aae7',start:'70,45',finish:'132,92'},
  serve:{path:'M40 80 Q101 18 174 96',color:'#65dbff',start:'40,80',finish:'174,96'},
  free:{path:'M35 72 Q100 -8 183 75 M183 91 Q106 44 35 98',color:'#aab4ff',start:'35,72',finish:'183,75'},
 };
 const {path,color,start,finish}=strokes[id]??strokes.free;
 const [sx,sy]=start.split(','),[fx,fy]=finish.split(',');
 frame.innerHTML='<svg viewBox="0 0 220 120" focusable="false" aria-hidden="true"><path d="M16 100H204M24 100L36 90H184L196 100M110 43V100" fill="none" stroke="#64c6f5" stroke-width="2" opacity=".7"/><path d="M105 45h10M105 52h10M105 59h10M105 66h10M105 73h10M105 80h10M105 87h10" stroke="#64c6f5" opacity=".45"/><circle cx="'+fx+'" cy="'+fy+'" r="12" fill="'+color+'" opacity=".15"/><path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="7 4"/><circle cx="'+fx+'" cy="'+fy+'" r="4" fill="'+color+'"/><g transform="translate('+sx+' '+sy+') rotate(-35)"><path d="M-12 -6L1 0L-12 6L-6 0Z" fill="#fff"/><circle r="3.5" fill="#fff"/></g></svg>';
 return frame;
}
import {LESSONS,lessonName,lessonUnlocked} from '../training/Lessons';
/** Reusable gallery; locked lessons can still be previewed. */
export function lessonCards(select:(id:number)=>void):HTMLElement{
 const grid=document.createElement('div');grid.className='jb-lesson-gallery';grid.setAttribute('aria-label','Bài học');
 for(const lesson of LESSONS){
  const button=document.createElement('button');button.type='button';button.dataset.lesson=String(lesson.id);
  const heading=document.createElement('strong');heading.textContent=lesson.title;
  const badge=document.createElement('small');badge.className='jb-lesson-badge';badge.textContent=lessonName(lesson.id);
  button.append(lessonIllustration(lesson.id),badge,heading);button.onclick=()=>select(lesson.id);grid.append(button);
 }
 return grid;
}
export function updateLessonCards(grid:HTMLElement,id:number,stars:Readonly<Record<string,number>>):void{
 for(const card of grid.querySelectorAll<HTMLButtonElement>('button[data-lesson]')){
  const n=Number(card.dataset.lesson),best=stars[n];
  card.setAttribute('aria-pressed',String(n===id));
  const status=best!==undefined?'★'.repeat(best)+'☆'.repeat(3-best):lessonUnlocked(stars,n)?'Đã mở':'Đang khóa';
  card.querySelector('small')!.textContent=lessonName(n)+' · '+status;
  card.setAttribute('aria-label',lessonName(n)+' · '+LESSONS[n-1].title+' · '+(best!==undefined?best+' sao':status));
 }
}
/** Original trajectory and footwork diagrams, one per lesson. */
export function lessonIllustration(id:number):HTMLElement{
 const art=document.createElement('div');art.className='jb-lesson-art';art.setAttribute('aria-hidden','true');
 const paths:Record<number,string>={
  1:'M55 91L102 60L156 30M102 60L151 93',
  2:'M38 91Q89 34 136 60M38 91Q105 -8 184 93',
  3:'M35 86Q105 -28 190 89M36 99Q103 -4 190 95',
  4:'M37 28Q101 5 137 94M79 72Q111 34 130 92',
  5:'M33 60Q107 43 188 60M188 74Q111 56 34 74',
  6:'M42 27L176 99',
  7:'M31 84L51 30M51 30Q105 20 181 99',
  8:'M183 25L42 95M42 95Q106 16 177 64',
  9:'M38 96Q59 61 90 92M90 92Q123 16 190 88',
  10:'M110 60L36 24L110 60L184 24L110 60L36 60L110 60L184 60L110 60L36 96L110 60L184 96',
  11:'M35 96Q104 -14 184 96M184 96Q135 23 83 96M83 96L166 32',
  12:'M39 32Q99 2 183 89M183 89Q109 34 42 84M42 84L184 25',
 };
 const top=id===1||id===10||id===12;
 const court=top?'<rect x="25" y="15" width="170" height="90" rx="2"/><path d="M110 15V105M25 60H195M70 15V105M150 15V105"/>':'<path d="M16 102H204M24 102L36 91H184L196 102M110 47V102M105 48H115M105 56H115M105 64H115M105 72H115M105 80H115"/>';
 art.innerHTML='<svg viewBox="0 0 220 120" focusable="false" aria-hidden="true"><g fill="none" stroke="#69c9f3" stroke-width="1.6" opacity=".55">'+court+'</g><path d="'+paths[id]+'" fill="none" stroke="'+(id===6||id===7?'#ffcd53':'#78f4ff')+'" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="7 4"/><circle cx="'+(top?110:40)+'" cy="'+(top?60:91)+'" r="7" fill="#fff" opacity=".9"/></svg>';
 return art;
}
export function trainingTabs(sections:readonly (readonly [string,...HTMLElement[]])[],scope='training'):HTMLElement{
 const root=document.createElement('div');root.className='jb-training-tabs';
 const list=document.createElement('div');list.className='jb-training-tablist';list.setAttribute('role','tablist');
 const tabs:HTMLButtonElement[]=[],panels:HTMLElement[]=[];
 function choose(index:number,focus=false){
  tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;panels[i].hidden=i!==index;});
  if(focus)tabs[index].focus();
 }
 sections.forEach(([title,...children],i)=>{
  const button=document.createElement('button');button.type='button';button.id='jb-'+scope+'-tab-'+i;button.textContent=title;button.setAttribute('role','tab');
  const panel=document.createElement('div');panel.id='jb-'+scope+'-panel-'+i;panel.className='jb-training-panel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',button.id);button.setAttribute('aria-controls',panel.id);
  button.onclick=()=>choose(i);
  button.onkeydown=e=>{const j=e.key==='ArrowRight'?(i+1)%sections.length:e.key==='ArrowLeft'?(i+sections.length-1)%sections.length:e.key==='Home'?0:e.key==='End'?sections.length-1:-1;if(j>=0){e.preventDefault();choose(j,true);}};
  panel.append(...children);tabs.push(button);panels.push(panel);list.append(button);
 });
 root.append(list,...panels);choose(0);return root;
}
/** Common directly selectable button row. Native select remains the single source of truth. */
export function choiceRow(select:HTMLSelectElement,avatar?:(id:string)=>string):{el:HTMLElement;refresh:()=>void}{
 const el=document.createElement('div');el.className='jb-choice-row';
 const name=select.getAttribute('aria-label')??'';
 const title=document.createElement('strong');title.className='jb-choice-title';title.textContent=name;
 const grid=document.createElement('div');grid.className='jb-choice-grid'+(avatar?' jb-choice-avatars':'');grid.setAttribute('role','group');grid.setAttribute('aria-label',name);
 select.hidden=true;
 const buttons=new Map<string,{button:HTMLButtonElement;label:HTMLElement}>();
 const refresh=()=>{
  for(const option of select.options){
   const item=buttons.get(option.value);if(!item)continue;
   item.button.disabled=option.disabled;item.button.setAttribute('aria-pressed',String(select.value===option.value));
   item.button.setAttribute('aria-label',option.text);item.button.title=option.text;
   item.label.textContent=avatar?option.text.split(' · ')[0]:option.text;
  }
 };
 for(const option of select.options){
  const button=document.createElement('button');button.type='button';
  if(avatar){const src=avatar(option.value);if(src){const img=document.createElement('img');img.src=src;img.alt='';button.append(img);}else{const symbol=document.createElement('i');symbol.className='jb-choice-auto';symbol.textContent='↻';symbol.setAttribute('aria-hidden','true');button.append(symbol);}}
  const label=document.createElement('span');button.append(label);buttons.set(option.value,{button,label});
  button.onclick=()=>{select.value=option.value;refresh();select.dispatchEvent(new Event('change',{bubbles:true}));refresh();};
  grid.append(button);
 }
 grid.append(select);el.append(title,grid);refresh();return {el,refresh};
}
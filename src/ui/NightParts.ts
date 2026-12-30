import {config} from '../game/GameConfig';
/** Icons and building blocks of the Night Arena screens, with the markup of prototypes/night-arena/ui.js. */
const paths={
 logo:'M6 15 1 20q1 4 5 3l4-4zM5 13 12 1q3-2 4 2L9 14l9-11q4-1 3 3L10 16l11-8q5 0 2 4l-11 6z',
 gear:'M10 2h4l1 3 3 1 3-1 2 4-3 2v3l2 2-2 4-3-1-3 1-1 3h-3l-1-3-3-1-3 1-2-4 3-2v-3L1 9l2-4 3 1 3-1z M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
 next:'M4 12H20M13 5l7 7-7 7',
 back:'M20 12H4M11 5l-7 7 7 7',
 down:'M6 9l6 6 6-6',
 tune:'M3 6h4m4 0h10M3 18h10m4 0h4M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
 sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
 muted:'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5',
 fast:'M5 5l7 7-7 7m9-14 7 7-7 7',
 right:'M9 5l7 7-7 7',
 left:'M15 5l-7 7 7 7',
 bars:'M4 19v-4h2v4zM11 19V9h2v10zM18 19V4h2v15z',
 kit:'M8 3q4 6 8 0l6 3-2 6-3-1v10H7V11l-3 1-2-6Z',
 expand:'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5',
 score:'M5 3h14v5q0 8-7 8T5 8zM12 16v5m-5 0h10M5 5H1q0 7 5 7m13-7h4q0 7-5 7',
};
/** A line icon of the Night Arena look. The match HUD keeps the filled ones of `Visuals`. */
export const nightIcon=(id:keyof typeof paths):string=>
 '<svg class="'+(id==='next'?'arrow':id==='gear'?'spin':'bounce')+'" aria-hidden="true" viewBox="0 0 24 24" '+
 (id==='logo'||id==='gear'?'fill="currentColor" fill-rule="evenodd"':'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"')+
 '><path d="'+paths[id]+'"/></svg>';

/** Element from trusted markup. Put names typed by people in with `textContent`. */
export function block<K extends keyof HTMLElementTagNameMap>(tag:K,className:string,html='',...children:(Node|string)[]):HTMLElementTagNameMap[K]{
 const el=document.createElement(tag);if(className)el.className=className;el.innerHTML=html;el.append(...children);return el;
}
/** A button of a screen. `key` names it while the screen is drawn anew, so that it keeps the focus. */
export function act(key:string,html:string,action:()=>void,className=''):HTMLButtonElement{
 const b=block('button',className,html);b.type='button';b.dataset.a=key;b.onclick=action;return b;
}
export function iconButton(key:string,id:keyof typeof paths,label:string,action:()=>void,className=''):HTMLButtonElement{
 const b=act(key,nightIcon(id),action,('icon '+className).trim());b.ariaLabel=b.title=label;return b;
}
/** Title line with the way back. */
export function bar(title:string,back:()=>void,over=''):HTMLElement{
 const h2=block('h2',''),note=block('span','over');h2.textContent=title;note.textContent=over;
 return block('div','bar','',iconButton('back','back','Quay lại',back,'jb-return'),h2,note);
}
export function row(title:string,value:Node,about=''):HTMLElement{
 const text=block('div','','<b></b>');text.firstElementChild!.textContent=title;
 if(about){const small=block('small','');small.textContent=about;text.append(small);}
 return block('div','row','',text,value);
}
/** One choice of a few. */
export function seg<T>(name:string,options:readonly (readonly [string,T])[],value:T,pick:(value:T)=>void):HTMLElement{
 const el=block('div','seg','',...options.map(([label,option])=>{
  const b=act(name+'/'+label,label,()=>pick(option));b.ariaPressed=String(option===value);return b;
 }));
 el.role='group';el.ariaLabel=name;return el;
}
export const OFF_ON=[['Tắt',false],['Bật',true]] as const;
export function tabs(names:readonly string[],current:number,pick:(index:number)=>void):HTMLElement{
 return block('div','tabs','',...names.map((name,i)=>{
  const b=act('tab/'+i,name,()=>pick(i));if(i===current)b.ariaCurrent='page';return b;
 }));
}
export function tile(key:string,html:string,i:number,pressed:boolean,pick:()=>void,className=''):HTMLButtonElement{
 const b=act(key,html,pick,('tile '+className).trim());b.ariaPressed=String(pressed);b.style.setProperty('--i',String(i));return b;
}
export const primary=(key:string,label:string,action:()=>void,className=''):HTMLButtonElement=>act(key,label+' '+nightIcon('fast'),action,('primary '+className).trim());
export function foot(text:string|Node,...buttons:Node[]):HTMLElement{
 if(typeof text!=='string')return block('footer','','',text,...buttons);
 const note=block('span','muted');note.textContent=text;return block('footer','','',note,...buttons);
}
/** Replace what `host` shows. A drawing that only follows a choice keeps the scroll place and the focus; a new screen starts anew. */
export function draw(host:HTMLElement,screen:HTMLElement,fresh:boolean):void{
 const held=document.activeElement as HTMLElement|null,key=held&&host.contains(held)&&held.matches(':focus-visible')?held.dataset.a:undefined,old=host.querySelector<HTMLElement>(':scope>main');
 // Another tab starts at its top.
 const top=old?.dataset.tab===screen.dataset.tab?host.querySelector('.scroll')?.scrollTop??0:0;
 screen.classList.toggle('reveal',fresh);
 old?.remove();host.prepend(screen);
 if(fresh)return;
 const scroll=host.querySelector('.scroll');if(scroll)scroll.scrollTop=top;
 if(key!==undefined)host.querySelector<HTMLElement>('[data-a="'+CSS.escape(key)+'"]')?.focus({preventScroll:true});
}
/** The part that follows a choice comes in from the side. */
export function slideIn(part:Element|null):void{
 if(config.menu.motion)part?.animate([{opacity:.1,transform:'translateX(12px)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'});
}
/** A question or a message over the screen; the last button is the main one. */
export function ask(dialog:HTMLDialogElement,title:string,text:string,...buttons:HTMLButtonElement[]):void{
 const h3=block('h3',''),p=block('p','muted');h3.textContent=title;p.textContent=text;
 dialog.ariaLabel=title;dialog.replaceChildren(h3,p,block('div','flex','',...buttons));dialog.showModal();
}

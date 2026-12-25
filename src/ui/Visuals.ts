import {CHARACTERS,rosterCharacterId} from '../player/CharacterCatalog';
const paths = {
 gear:'M10 2h4l1 3 3 1 3-1 2 4-3 2v3l2 2-2 4-3-1-3 1-1 3h-3l-1-3-3-1-3 1-2-4 2-2v-3L1 9l2-4 3 1 3-1z M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
 users:'M9 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10M0 22v-3q1-6 9-6t9 6v3zM15 3q8 0 6 6-1 3-6 3 3-5 0-9m2 10q8 0 7 9h-4q1-6-3-9',
 mail:'M1 4h22v16H1zM3 6l9 7 9-7zM3 9v9h18V9l-9 7z',
 chat:'M4 3h16q3 0 3 4v9q0 3-3 3h-9l-6 4v-4q-4 0-4-4V7q0-4 3-4M5 10v3h3v-3zm6 0v3h3v-3zm6 0v3h3v-3z',
 screen:'M1 3h22v15H1zM3 5v11h18V5zM9 18h6v2h4v2H5v-2h4z',
 lock:'M5 10V7a7 7 0 0 1 14 0v3h2v12H3V10zm3 0h8V7a4 4 0 0 0-8 0zm3 4v5h2v-5z',
 bars:'M2 14h5v8H2zm8-6h5v14h-5zm8-6h5v20h-5z',
 trophy:'M5 2h14v2h5q0 9-7 9l-4 3v3h5v3H6v-3h5v-3l-4-3Q0 13 0 4h5zm0 4H2q1 4 4 5zm14 0-1 5q3-1 4-5z',
 sound:'M1 9h5l7-6v18l-7-6H1zm14-1 2-2q6 6 0 12l-2-2q4-4 0-8m4-4 2-1q7 9 0 18l-2-1q6-8 0-16',
 game:'M6 5q-4 0-6 12 0 7 7-1h10q7 8 7 1Q22 5 18 5zM6 8h2v2h2v2H8v2H6v-2H4v-2h2zm9 3h2v2h-2zm3-3h2v2h-2z',
 shuttle:'M5 15 1 19q1 5 5 4l4-4zm1-2L12 1q3-2 4 2L9 14l9-11q4-1 3 3L10 16l11-8q5 0 2 4l-11 6z',
 mouse:'M11 1q-8 1-8 11h8zm2 0v11h8Q21 2 13 1M3 14q0 9 9 9t9-9z',
 shirt:'M8 2q4 5 8 0l8 5-3 5-3-2v12H6V10l-3 2-3-5z',
 pants:'M4 4h16l3 16h-9l-2-8-2 8H1z',
 shoes:'M2 18q0-4 6-5l7-8 4 3 4-1v13H2z',
 racket:'M21 3q5 5-2 12-4 3-8 1l-8 8-3-3 8-8q-2-5 2-9 6-6 11-1m-2 2q-4-4-9 3-2 4 2 6 3 2 7-3 2-4 0-6',
 wristband:'M4 7q8-4 16 0v10q-8 4-16 0zm2 3v2q6 2 12 0v-2q-6 2-12 0',
 headband:'M3 9q9-5 18 0v5q-9-5-18 0zm-1 6 5 1-3 5-3-2z',
 socks:'M8 1h9v12l-6 9q-3 2-6 0-3-3 0-6l3-4zm0 4v2h9V5z',
 trail:'M15 5a4 4 0 1 1 4 5 4 4 0 0 1-4-5M1 21 13 8l3 3zm0-8 9-6 1 2zm9 9 7-10 2 1z',
 smash:'m12 0 2 7 7-4-4 7 7 2-7 2 4 7-7-4-2 7-2-7-7 4 4-7-7-2 7-2-4-7 7 4z',
 celebration:'M2 22 8 8l8 8zM13 2h3v3h-3zm5 4h4v3h-4zm-3 4 5-7 2 1-5 7zm4 4h3v4h-3zM8 2h2v4H8z',
};
export function icon(id:keyof typeof paths){
 return '<svg class="jb-symbol" aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="'+paths[id]+'"/></svg>';
}
export function sprite(n:number){
 return '<i aria-hidden="true" class="jb-sprite" style="background-position:'+((n%4)*100/3)+'% '+(Math.floor(n/4)*100/3)+'%"></i>';
}
/** `null`: a balance that is not known yet. */
export const coins=(amount:number|null)=>sprite(5)+(amount?.toLocaleString('vi-VN')??'–');
export function topbar(title:string,art:string){
 return '<header class="jb-header"><button aria-label="Quay lại" class="jb-return">❮</button><h1>'+art+title+'</h1><div class="jb-account"></div></header>';
}
/** Portrait of the avatar saved in a profile. */
export const portrait=(avatar:string)=>CHARACTERS[rosterCharacterId(avatar,'kai')].avatar;
export function account(node:HTMLElement,name:string,avatar:string,amount?:number|null){
 node.innerHTML=(amount===undefined?'':coins(amount))+'<img alt="" src="'+portrait(avatar)+'"><span></span>';
 node.querySelector('span')!.textContent=name;
}
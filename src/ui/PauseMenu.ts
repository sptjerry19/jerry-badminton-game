import {MenuPanel,menuButton} from './MainMenu';
/** Pause-screen commands are handled by the game. */
export class PauseMenu extends MenuPanel{
 private readonly notice=document.createElement('p');
 constructor(parent:HTMLElement,a:{resume:()=>void;settings:()=>void;menu:()=>void}){
  super(parent,'Tạm dừng');this.notice.setAttribute('role','alert');this.notice.hidden=true;this.content.append(this.notice,menuButton('Tiếp tục',a.resume),menuButton('Cài đặt',a.settings),menuButton('Về menu',a.menu));
 }
 /** Explain a pause the player did not ask for; empty text removes the explanation. */
 explain(text:string):void{this.notice.textContent=text;this.notice.hidden=!text;}
}

import {MenuPanel,menuButton} from './MainMenu';
/** Pause-screen commands are handled by the game. */
export class PauseMenu extends MenuPanel{
 constructor(parent:HTMLElement,a:{resume:()=>void;settings:()=>void;menu:()=>void}){
  super(parent,'Tạm dừng');this.content.append(menuButton('Tiếp tục',a.resume),menuButton('Cài đặt',a.settings),menuButton('Về menu',a.menu));
 }
}

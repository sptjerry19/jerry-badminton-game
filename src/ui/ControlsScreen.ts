import {MenuPage} from './MainMenu';
import {controlsReference} from './ControlsReference';
/** Quick reference for keyboard, mouse and controller. */
export class ControlsScreen extends MenuPage{
 constructor(parent:HTMLElement,back:()=>void){
  super(parent,'Điều khiển',back);
  this.content.classList.add('jb-full');const list=controlsReference();list.classList.add('scroll');this.content.append(list);
 }
}
import {MenuPanel,menuButton} from './MainMenu';
import {controlsReference} from './ControlsReference';
/** Quick reference for keyboard, mouse and controller. */
export class ControlsScreen extends MenuPanel{
 constructor(parent:HTMLElement,back:()=>void){
  super(parent,'Điều khiển');
  this.content.append(controlsReference(),menuButton('Quay lại',back));
 }
}
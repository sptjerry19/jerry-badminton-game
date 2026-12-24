import {MenuPanel,menuButton} from './MainMenu';
/** Pause-screen commands are handled by the game. */
export class PauseMenu extends MenuPanel{
 private readonly notice=document.createElement('p');
 private readonly unread=document.createElement('p');
 private readonly online=document.createElement('p');
 private readonly leave:HTMLButtonElement;
 private live=false;
 private sure=false;
 constructor(parent:HTMLElement,a:{resume:()=>void;settings:()=>void;menu:()=>void}){
  super(parent,'Tạm dừng');
  this.online.className='jb-pause-online';this.online.textContent='Trận online vẫn đang tiếp tục.';this.online.hidden=true;
  this.leave=menuButton('Về menu',()=>{
   if(this.live&&!this.sure){this.sure=true;this.leave.textContent='Chắc chắn rời? Bạn sẽ bị xử thua';return;}
   a.menu();
  });
  this.notice.setAttribute('role','alert');this.notice.hidden=true;
  this.unread.className='jb-pause-unread';this.unread.hidden=true;this.content.append(this.notice,this.online,menuButton('Tiếp tục',a.resume),menuButton('Cài đặt',a.settings),this.leave,this.unread);
 }
 /** An online match goes on behind this menu, and leaving it needs a second press. */
 setOnline(live:boolean):void{
  this.live=live;this.sure=false;this.online.hidden=!live;
  this.content.querySelector('h1')!.textContent=live?'Menu trận đấu':'Tạm dừng';
  this.leave.textContent=live?'Rời trận':'Về menu';
 }
 /** Show how many Jbam messages wait in the lobby; none hides the line. */
 setUnread(count:number):void{
  this.unread.hidden=!count;this.unread.textContent=count?(count>99?'99+':count)+' tin nhắn chưa đọc ở sảnh':'';
 }
 /** Explain a pause the player did not ask for; empty text removes the explanation. */
 explain(text:string):void{this.notice.textContent=text;this.notice.hidden=!text;}
}

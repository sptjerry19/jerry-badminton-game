import { MenuPanel, menuButton } from './MainMenu';

export type CharacterLoadStage = 'loading' | 'failed' | 'ready';

/** Displays character preparation separately from the match and its controls. */
export class CharacterLoadMenu extends MenuPanel {
 private readonly status=document.createElement('p');
 private readonly retry:HTMLButtonElement;
 private readonly enter:HTMLButtonElement;

 constructor(parent:HTMLElement,actions:{retry:()=>void;enter:()=>void;back:()=>void}){
  super(parent,'Nhân vật');
  this.el.classList.add('jb-character-load');
  this.status.setAttribute('role','status');
  this.retry=menuButton('Thử lại',actions.retry);
  this.enter=menuButton('Vào sân',actions.enter);
  const back=menuButton('Về menu',actions.back);
  // This button opens right under a double tap on the match dialog's confirm; the second tap must not cancel the match.
  back.onclick=e=>{if(e.detail<2)actions.back();};
  this.content.append(this.status,this.retry,this.enter,back);
  this.update('loading');
 }

 /** Expose exactly the actions valid for the current model-load state. */
 update(stage:CharacterLoadStage):void{
  this.el.dataset.stage=stage;
  this.status.textContent=stage==='failed'?'Không tải được nhân vật. Hãy thử lại.':
    stage==='ready'?'Nhân vật đã sẵn sàng.':'Đang tải nhân vật…';
  this.retry.hidden=stage!=='failed';
  this.enter.hidden=stage!=='ready';
 }
}

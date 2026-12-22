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
  this.content.append(this.status,this.retry,this.enter,menuButton('Về menu',actions.back));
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

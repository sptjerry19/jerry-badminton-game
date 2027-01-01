import {config} from '../game/GameConfig';

/** Fade out the boot screen of index.html, then remove it. Presses reach the menu below at once; an error text stays. Safe to call again. */
export function endBoot():void{
 const el=document.querySelector('#boot-loading:not(.is-done,.is-failed)');if(!el)return;
 el.classList.add('is-done');
 // The time stands in index.html, and is none for people who want less motion.
 if(config.menu.motion)void Promise.allSettled(el.getAnimations().map(a=>a.finished)).then(()=>el.remove());else el.remove();
}

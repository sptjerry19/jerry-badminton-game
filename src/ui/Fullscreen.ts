import {iconButton} from './NightParts';

const canFullscreen=()=>typeof document.documentElement.requestFullscreen==='function'&&document.fullscreenEnabled!==false;
/** Opened from the home screen, so the browser bars are already gone. */
const installed=()=>matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches||(navigator as {standalone?:boolean}).standalone===true;

let landscape=true;
const orientation=()=>screen.orientation as unknown as {lock?(o:string):Promise<void>;unlock?():void}|undefined;
/** Whether a full screen is held sideways; upright play (C10) needs it free. Takes effect at once. */
export function holdLandscape(on:boolean):void{
 if(on===landscape)return;
 landscape=on;
 if(typeof document==='undefined'||!document.fullscreenElement)return;
 if(on)void orientation()?.lock?.('landscape')?.catch(()=>{/* The hint to turn the phone remains. */});
 else orientation()?.unlock?.();
}
/** Hide the browser bars and hold landscape, unless upright play is on. Must run inside a tap; a refusal leaves the page as it was. */
export async function enterFullscreen():Promise<void>{
 if(!canFullscreen()||document.fullscreenElement)return;
 try{
  await document.documentElement.requestFullscreen({navigationUI:'hide'});
  if(landscape)await orientation()?.lock?.('landscape');
 }catch{/* The game stays playable in the browser window. */}
}

/** Fill the screen or give it back. `explain` gets the home-screen steps where a browser has no page fullscreen (iPhone). */
export function toggleFullscreen(explain:(text:string)=>void):void{
 if(!canFullscreen())explain('Safari trên iPhone không cho trang web tự mở toàn màn hình. Bấm nút Chia sẻ, chọn “Thêm vào MH chính”, rồi mở game từ biểu tượng vừa tạo.');
 else if(document.fullscreenElement)void document.exitFullscreen();
 else void enterFullscreen();
}
/** Button for the menu header. On touch devices the first tap anywhere fills the screen by itself. */
export function createFullscreenButton(explain:(text:string)=>void,signal:AbortSignal):HTMLButtonElement{
 const button=iconButton('full','expand','Toàn màn hình',()=>toggleFullscreen(explain));button.hidden=installed();
 if(!matchMedia('(pointer: coarse)').matches)return button;
 // One automatic attempt: a player who leaves fullscreen on purpose is not pulled back in.
 const first=(e:MouseEvent)=>{
  // Menus call click() on their own tabs while loading; the browser only honours a real tap.
  if(!e.isTrusted)return;
  document.removeEventListener('click',first,true);
  if(!installed()&&!button.contains(e.target as Node))void enterFullscreen();
 };
 document.addEventListener('click',first,{capture:true,signal});
 return button;
}

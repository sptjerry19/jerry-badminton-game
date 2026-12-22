import {menuButton} from './MainMenu';

const canFullscreen=()=>typeof document.documentElement.requestFullscreen==='function'&&document.fullscreenEnabled!==false;
/** Opened from the home screen, so the browser bars are already gone. */
const installed=()=>matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches||(navigator as {standalone?:boolean}).standalone===true;

/** Hide the browser bars and hold landscape. Must run inside a tap; a refusal leaves the page as it was. */
export async function enterFullscreen():Promise<void>{
 if(!canFullscreen()||document.fullscreenElement)return;
 try{
  await document.documentElement.requestFullscreen({navigationUI:'hide'});
  await (screen.orientation as unknown as {lock?(o:string):Promise<void>}|undefined)?.lock?.('landscape');
 }catch{/* The game stays playable in the browser window. */}
}

/**
 * Touch devices only: the first tap fills the screen, and the returned lobby button toggles it later.
 * Browsers without page fullscreen (iPhone) get the home-screen steps from the button instead.
 */
export function createFullscreenButton(explain:(text:string)=>void,signal:AbortSignal):HTMLButtonElement{
 const button=menuButton('⛶',()=>{
  if(!canFullscreen())explain('Safari trên iPhone không cho trang web tự mở toàn màn hình. Bấm nút Chia sẻ, chọn “Thêm vào MH chính”, rồi mở game từ biểu tượng vừa tạo.');
  else if(document.fullscreenElement)void document.exitFullscreen();
  else void enterFullscreen();
 });
 button.setAttribute('aria-label','Toàn màn hình');button.title='Toàn màn hình';button.hidden=installed();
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

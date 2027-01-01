import {config} from '../game/GameConfig';
import {GuestProfileStore,defaultSettings,type GuestProfile} from '../profile/GuestProfileStore';
import {GuestProfileSession} from '../profile/GuestProfileSession';
import {MenuPage} from './MainMenu';
import {act,ask,block,draw,foot,nightIcon,OFF_ON,row,seg,slideIn,tabs} from './NightParts';
import {toggleFullscreen} from './Fullscreen';
export type Settings=GuestProfile['settings'];
/** Read current settings, migrating a pre-profile save when present. */
export function readSettings():Settings{
 return {...new GuestProfileStore().open('default').profile.settings};
}
type Switch={[K in keyof Settings]:Settings[K] extends boolean?K:never}[keyof Settings];
type Amount=Exclude<{[K in keyof Settings]:Settings[K] extends number?K:never}[keyof Settings],'fps'>;
const LIMITS:Readonly<Record<Amount,readonly [min:number,max:number,step:number]>>={sensitivity:[.0005,.008,.000075],volume:[0,1,.01],buttonSize:[.8,1.4,.05],hitX:[0,1,.05],hitY:[0,1,.05]};
const TABS=['Điều khiển','Hình ảnh','Âm thanh','Hỗ trợ'];
/** What "Đặt lại mục này" gives back, by tab. */
const GROUPS:readonly (readonly (keyof Settings)[])[]=[['cameraView','sensitivity','leftHanded','invertY','buttonSize','hitX','hitY'],
 ['graphics','motion','showTrail','fps','showSmash','showCelebration','showPerf'],['sound','music','volume'],['moveAssist','showLanding','practiceAssist']];
const ASSIST_NOTE='Thiết lập cho trận đấu. Không dùng khi xếp hạng.';
export interface SettingsActions{
 back():void;changed(settings:Settings):void;controls():void;
 /** Let a racket be heard. False while there is nothing to hear. */
 test():void;
 toast(text:string):void;explain(title:string,text:string):void;
}

export class SettingsMenu extends MenuPage{
 readonly settings:Settings;
 private readonly host=block('div','jb-screen');
 private readonly dialog=document.createElement('dialog');
 private tab=0;
 private locked:string|null=null;
 private current:ReturnType<GuestProfileSession['current']>;
 constructor(parent:HTMLElement,private readonly actions:SettingsActions,private readonly profiles=new GuestProfileSession()){
  super(parent,'Cài đặt',()=>actions.back(),block('span','over','Tùy chọn'));
  this.content.classList.add('jb-settings');this.content.append(this.host);this.el.append(this.dialog);
  this.current=profiles.current();this.settings={...this.current.profile.settings};
  this.apply();
 }
 override show():void{this.render(true);super.show();}
 override hide():void{this.dialog.close();super.hide();}
 reloadProfile():void{this.current=this.profiles.current();Object.assign(this.settings,this.current.profile.settings);this.apply();}
 /** Change some settings from elsewhere, such as the sound button of the header. */
 change(values:Partial<Settings>):void{Object.assign(this.settings,values);this.save();}
 /** Hold the move assist switch while it must not be used, and say why; null frees it. */
 lockAssist(reason:string|null):void{this.locked=reason;if(!this.el.hidden)this.render();}

 private save(redraw=true):void{this.current=this.profiles.settings({...this.settings});this.apply(redraw);}
 private apply(redraw=true):void{
  const now=this.settings,{body}=document;
  body.classList.toggle('jb-left',now.leftHanded);
  body.style.setProperty('--pad-size',String(now.buttonSize));body.style.setProperty('--hit-x',String(now.hitX));body.style.setProperty('--hit-y',String(now.hitY));
  config.camera.sensitivity=now.sensitivity;config.camera.invertY=now.invertY;config.training.assist=now.practiceAssist;
  config.graphics.preset=now.graphics;config.graphics.fps=now.fps;
  config.fx.trail=now.showTrail;config.fx.smash=now.showSmash;config.fx.celebration=now.showCelebration;this.actions.changed(now);
  if(redraw&&!this.el.hidden)this.render();
 }
 private choose<K extends keyof Settings>(name:string,key:K,options:readonly (readonly [string,Settings[K]])[]):HTMLElement{
  return seg(name,options,this.settings[key],value=>{this.settings[key]=value;this.save();});
 }
 private toggle(name:string,key:Switch,about=''):HTMLElement{return row(name,this.choose(name,key,OFF_ON as never),about);}
 private slider(name:string,key:Amount,about=''):HTMLElement{
  const [min,max,step]=LIMITS[key],input=block('input',''),output=block('output',''),show=()=>{output.textContent=Math.round(100*(Number(input.value)-min)/(max-min))+'%';};
  Object.assign(input,{type:'range',min,max,step,ariaLabel:name});input.value=String(this.settings[key]);input.dataset.a=key;show();
  // Drawing the screen anew would take the slider out of the hand that drags it.
  input.oninput=()=>{this.settings[key]=Number(input.value);show();this.save(false);};
  return row(name,block('div','slider','',input,output),about);
 }
 private rows():HTMLElement[]{
  const touch=document.body.classList.contains('jb-touch')||matchMedia('(pointer: coarse)').matches,assist=this.toggle('Tự chạy đến cầu','moveAssist',this.locked??ASSIST_NOTE);
  for(const b of assist.querySelectorAll('button'))b.disabled=this.locked!==null;
  switch(this.tab){
   case 0:return [row('Góc nhìn',this.choose('Góc nhìn','cameraView',[['Từ trên cao','high'],['Sau lưng','low']]),touch?'Đổi nhanh trong trận bằng nút máy quay.':'Đổi nhanh trong trận bằng phím V.'),
    this.slider('Độ nhạy ngắm','sensitivity','Thử bằng cách rê chuột trên sân.'),row('Tay thuận',this.choose('Tay thuận','leftHanded',[['Trái',true],['Phải',false]])),this.toggle('Đảo trục dọc','invertY'),
    ...(touch?[this.slider('Cỡ nút','buttonSize'),this.slider('Đưa nút đánh vào trong','hitX'),this.slider('Nâng nút đánh','hitY')]:[]),
    row('Bảng điều khiển',act('controls','Xem phím và nút '+nightIcon('next'),()=>this.actions.controls()))];
   case 1:return [row('Độ phân giải',this.choose('Độ phân giải','graphics',[['Thấp','low'],['Vừa','medium'],['Cao','high']])),this.toggle('Chuyển động sảnh','motion','Camera, nhân vật và menu.'),this.toggle('Hiệu ứng sân','showTrail','Ánh đèn, bụi sáng và vệt cầu.'),
    row('Khung hình',this.choose('Khung hình','fps',[['30 FPS',30],['60 FPS',60]])),this.toggle('Hiệu ứng đập','showSmash'),this.toggle('Pháo giấy ăn mừng','showCelebration'),this.toggle('Hiện số đo khung hình','showPerf'),
    ...(touch?[row('Toàn màn hình',act('full','Bật / tắt '+nightIcon('expand'),()=>toggleFullscreen(text=>this.actions.explain('Toàn màn hình',text)),'outline'))]:[])];
   case 2:return [this.toggle('Âm thanh','sound'),this.toggle('Nhạc nền','music','Chỉ phát ở sảnh và các menu.'),this.slider('Âm lượng','volume'),row('Tiếng vợt',act('test','Nghe thử '+nightIcon('sound'),()=>{
    if(this.settings.sound&&this.settings.volume)this.actions.test();else this.actions.toast('Âm thanh đang tắt');},'outline'))];
   default:return [assist,row('Điểm rơi',this.choose('Điểm rơi','showLanding',[['Tự động',null],['Hiện',true],['Ẩn',false]])),this.toggle('Hỗ trợ khi tập','practiceAssist')];
  }
 }
 private render(fresh=false,moved=false):void{
  const {warning}=this.current,list=block('div','scroll','',...this.rows()),screen=block('main','jb-part');
  if(warning)list.prepend(Object.assign(block('p','jb-warning'),{textContent:warning==='corrupt'?'Hồ sơ bị lỗi. Đang dùng cài đặt mặc định.':'Chỉ lưu trong phiên này.'}));
  const reset=act('reset','Đặt lại mục này',()=>ask(this.dialog,'Đặt lại '+TABS[this.tab]+'?','Chỉ các tùy chọn trong mục này sẽ trở về mặc định.',act('close','Hủy',()=>this.dialog.close(),'outline'),
   act('yes','Đặt lại',()=>{this.dialog.close();this.change(Object.fromEntries(GROUPS[this.tab]!.map(k=>[k,defaultSettings[k]])));this.actions.toast('Đã đặt lại mục này');},'primary')));
  screen.dataset.tab=String(this.tab);
  screen.append(tabs(TABS,this.tab,i=>{this.tab=i;this.render(false,true);}),list,foot(reset,act('done','Xong',()=>this.actions.back(),'secondary jb-done')));
  draw(this.host,screen,fresh);
  if(moved)slideIn(list);
 }
}

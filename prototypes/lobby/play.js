const params=new URLSearchParams(location.search);
const presets=['easy','normal','hard'];
const requestedCourt=params.get('court')??'jerry-outdoor';
const requestedDifficulty=params.get('difficulty')??'normal';
const requestedPoints=params.get('points')??'21';
const loading=document.querySelector('#match-description');
const banner=document.querySelector('#match-ready');
const tools=document.querySelector('#match-tools');
const button=document.querySelector('#activate-match');
const canvas=document.querySelector('#game');
if(requestedCourt!=='jerry-outdoor'||!presets.includes(requestedDifficulty)||!['11','21'].includes(requestedPoints)){
 loading.textContent='Cấu hình hoặc sân này chưa được kết nối với trận thật.';
}else{
 const difficultyName={easy:'Dễ',normal:'Vừa',hard:'Khó'}[requestedDifficulty];
 const label=`Jerry Outdoor · Đấu máy đơn · ${difficultyName} · ${requestedPoints} điểm`;
 loading.textContent=`Đang tải — ${label}`;
 try{
  const [THREE,{Game}]=await Promise.all([import('three'),import('../../src/game/Game')]);
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  const game=new Game(canvas,renderer,{kind:'match',difficulty:requestedDifficulty,points:Number(requestedPoints)});
  game.start();
  const touchOnly=matchMedia('(pointer: coarse)').matches&&!matchMedia('(any-pointer: fine)').matches;
  const update=()=>{
   const playing=document.querySelector('.jb-hud:not([hidden])')!==null;
   const locked=document.pointerLockElement===canvas;
   if(tools.hidden!==locked)tools.hidden=locked;
   if(banner.hidden!==locked)banner.hidden=locked;
   const hideButton=!playing||touchOnly;
   if(button.hidden!==hideButton)button.hidden=hideButton;
   const description=playing?`${label}${touchOnly?' · xem sân; chưa hỗ trợ cảm ứng':''}`:`Đang tải — ${label}`;
   if(loading.textContent!==description)loading.textContent=description;
  };
  new MutationObserver(update).observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden']});
  document.addEventListener('pointerlockchange',update); update();
  button.addEventListener('click',async()=>{
   try{await canvas.requestPointerLock()}
   catch{loading.textContent=`${label} · Trình duyệt chưa khóa được chuột.`;}
  });
 }catch{
  loading.textContent='Không khởi tạo được sân 3D. Bạn có thể quay lại sảnh và thử lại.';
 }
}

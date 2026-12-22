const $=selector=>document.querySelector(selector);
const status=$('#status'), member=$('#member'), view=$('#view');
let pending=null, sessionEpoch=0, previewEpoch=0, authBusy=false;
const fresh=epoch=>epoch===sessionEpoch;
async function api(path,method='GET',body){
 const r=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:body!==undefined?{'Content-Type':'application/json'}:{},body:body!==undefined?JSON.stringify(body):undefined});
 const data=await r.json();if(!r.ok)throw Object.assign(new Error(data.error),{status:r.status});return data;
}
function render(profile){
 member.hidden=!profile;$('#login').hidden=Boolean(profile);
 if(!profile){view.textContent='';$('#profile').reset();$('#preview').reset();clearPreview();return;}
 const f=$('#profile').elements;f.name.value=profile.name;f.avatar.value=profile.avatar;f.hidden.checked=profile.hidden;
 view.textContent=JSON.stringify(profile,null,2);
}
function clearPreview(){previewEpoch++;pending=null;$('#merge').hidden=true;$('#preview-view').textContent='';}
const say=text=>status.textContent=text;
async function refresh(){
 const epoch=sessionEpoch;
 try{await api('status');if(!fresh(epoch))return;say('Online khả dụng');}
 catch{if(fresh(epoch)){render(null);say('Online không khả dụng · vẫn chơi khách được');}return;}
 try{const {profile}=await api('me');if(fresh(epoch))render(profile);}
 catch(e){if(fresh(epoch)){render(null);if(e.status!==401)say(e.message);}}
}
function form(selector,send){
 $(selector).addEventListener('submit',async ev=>{
  ev.preventDefault();
  if(authBusy)return;
  const epoch=sessionEpoch;
  try{await send(new FormData(ev.currentTarget),epoch);}
  catch(e){if(fresh(epoch))say(e.message);}
 });
}
form('#login',async f=>{
 authBusy=true;const epoch=++sessionEpoch;
 const password=f.get('password');$('#login').elements.password.value='';
 try{
  const {profile}=await api('login','POST',{login:f.get('login'),password});
  if(fresh(epoch)){clearPreview();render(profile);say('Đã đăng nhập');}
 }catch(e){if(fresh(epoch))say(e.message);}
 finally{authBusy=false;}
});
form('#profile',async(f,epoch)=>{
 const {profile}=await api('profile','PATCH',{name:f.get('name'),avatar:f.get('avatar'),hidden:f.has('hidden')});
 if(fresh(epoch)){render(profile);say('Đã lưu');}
});
form('#preview',async(f,epoch)=>{
 clearPreview();const generation=previewEpoch,claim=f.get('claim');$('#preview').reset();
 let preview;
 try{({preview}=await api('guest/preview','POST',{claim}));}
 catch(e){if(fresh(epoch)&&generation===previewEpoch)say(e.message);return;}
 if(!fresh(epoch)||generation!==previewEpoch)return;
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 const requestKey=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 pending={claim,requestKey};$('#preview-view').textContent=JSON.stringify(preview,null,2);$('#merge').hidden=false;say('Chưa ghép dữ liệu');
});
$('#cancel').onclick=()=>{clearPreview();say('Đã hủy');};
$('#confirm').onclick=async()=>{
 if(!pending||authBusy)return;
 const epoch=sessionEpoch,request=pending;
 try{
  await api('guest/merge','POST',request);
  if(!fresh(epoch)||pending!==request)return;
  clearPreview();const {profile}=await api('me');
  if(fresh(epoch)){render(profile);say('Đã ghép');}
 }catch(e){if(fresh(epoch)&&(pending===request||!pending))say(e.message);}
};
$('#logout').onclick=async()=>{
 if(authBusy)return;
 authBusy=true;const epoch=++sessionEpoch;
 // Hide private values immediately and invalidate any older responses.
 render(null);say('Đang đăng xuất…');
 try{await api('logout','POST',{});if(fresh(epoch))say('Đã đăng xuất');}
 catch{if(fresh(epoch))say('Không xác nhận được đăng xuất trên máy chủ. Đã ẩn hồ sơ trong trang này.');}
 finally{authBusy=false;}
};
await refresh();

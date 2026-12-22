const main=document.querySelector('#view');
const dialog=document.querySelector('#drawer');
const defaults={mode:'bot',difficulty:'normal',points:'21',court:'jerry-outdoor'};
const selected={...defaults};
const difficulty={easy:'Dễ',normal:'Vừa',hard:'Khó'};
const courts={
 'jerry-outdoor':['Jerry Outdoor','Sân công viên · có thể chơi',''],
 'training-center':['Training Center','Nhà tập · xem trước','training'],
 'professional-arena':['Professional Arena','Sân thi đấu · xem trước','professional'],
};
const sections={
 academy:['Học viện','Lộ trình làm quen với cầu lông. Nội dung bên dưới là bản xem trước.',[['01','Bước chân & ngắm','Làm quen với di chuyển và chọn điểm rơi.'],['02','Giao cầu','Tập chọn đích ở gần lưới hoặc cuối sân.'],['03','Đón và trả cầu','Làm quen nhịp và phân biệt các cú đánh.']]],
 characters:['Nhân vật','Xem trước đội hình. Đổi nhân vật chưa kết nối với trận thật.',[['K','Kai','Tay vợt mặc định trong trận hiện tại.'],['M','Mai','Đối thủ trong trận đơn với máy.'],['JB','Jerry & Bona','Đang lên kế hoạch.']]],
 equipment:['Trang bị','Xem trước các ô trang bị. Chưa có kho vật phẩm hay đổi trang bị trong game.',[['01','Vợt','Ô trang bị đã được bố trí.'],['02','Giày','Ô trang bị đã được bố trí.'],['03','Quần áo & phụ kiện','Các ô trang bị chuẩn bị cho bản sau.']]],
 settings:['Cài đặt','Khu vực này chưa ghi thiết lập vào game. Cấu hình từng trận có thể chỉnh ở Chọn trận.',[['ÂM','Âm thanh','Chưa nối cài đặt âm lượng trong nguyên mẫu.'],['ĐK','Điều khiển','Trận hiện tại dùng bàn phím và chuột.'],['HI','Hiển thị','Sảnh hỗ trợ hiển thị ngang. Trận chưa hỗ trợ chơi cảm ứng.']]],
};
const drawers={
 profile:['Hồ sơ khách','Bạn đang chơi ở chế độ khách. Hồ sơ và tiến trình lưu qua nhiều lần mở chưa được bật trong nguyên mẫu.'],
 friends:['Bạn bè','Danh sách bạn bè chưa được kết nối. Trận hiện tại chỉ đấu với máy.'],
 messages:['Tin nhắn','Tin nhắn và chat chưa được bật trong nguyên mẫu.'],
};
let view='home';
let drawerTrigger=null;
const labelFor=()=>[['Chế độ','Đấu máy · Đơn'],['Độ khó',difficulty[selected.difficulty]],['Điểm',selected.points+' điểm'],['Sân',courts[selected.court][0]]];
const pairs=()=>labelFor().map(([key,value])=>`<div class="pair"><dt>${key}</dt><dd>${value}</dd></div>`).join('');
const viewButton=(next,label,extra='outline')=>`<button class="${extra}" data-view="${next}">${label}</button>`;
const choice=(field,value,title,small='',swatch=null)=>`<button class="choice" aria-pressed="${selected[field]===value}" data-choice="${field}" data-value="${value}">${swatch!==null?`<span class="swatch ${swatch}" aria-hidden="true"></span>`:''}<strong>${title}</strong>${small?`<small>${small}</small>`:''}</button>`;
const navigation=(back)=>`<div class="view-nav">${viewButton(back,back==='home'?'‹ Về sảnh':'‹ Quay lại')}${back!=='home'?viewButton('home','Về sảnh'):''}</div>`;
const sheet=(back,mark,title,inner)=>`<section class="sheet" aria-labelledby="page-title">${navigation(back)}<p class="eyebrow">${mark}</p><h1 id="page-title" tabindex="-1">${title}</h1>${inner}</section>`;
function render(next,focus=true){
 view=next;
 if(next==='home'){
  main.replaceChildren(document.querySelector('#lobby-template').content.cloneNode(true));
  main.querySelector('#lobby-config').innerHTML=pairs();
 }else if(next==='configure'){
  main.innerHTML=sheet('home','CHỌN TRẬN · 01 / 02','Cấu hình trận',`
   <p>Chơi khách, không cần tài khoản. Có thể giữ nguyên thiết lập mặc định rồi tiếp tục.</p>
   <fieldset><legend>Chế độ</legend><div class="choice-grid two">${choice('mode','bot','Đấu máy · Đơn','Một người chơi và một bot.')}
    <button class="choice" disabled>Đấu đôi / Online<small>Chưa mở</small></button></div></fieldset>
   <fieldset><legend>Độ khó</legend><div class="choice-grid">${Object.entries(difficulty).map(([k,v])=>choice('difficulty',k,v)).join('')}</div></fieldset>
   <fieldset><legend>Điểm thắng</legend><div class="choice-grid two">${choice('points','11','11 điểm')}${choice('points','21','21 điểm')}</div></fieldset>
   <div class="flow-actions">${viewButton('courts','Tiếp tục: chọn sân','action primary')}</div>`);
 }else if(next==='courts'){
  main.innerHTML=sheet('configure','CHỌN TRẬN · 02 / 02','Chọn sân',`
   <p>Jerry Outdoor là sân đang có thể vào trận. Hai sân còn lại chỉ có trong luồng xem trước.</p>
   <div class="court-grid">${Object.entries(courts).map(([k,[name,desc,art]])=>choice('court',k,name,desc,art)).join('')}</div>
   <div class="flow-actions">${viewButton('summary','Tiếp tục: tóm tắt','action primary')}</div>`);
 }else if(next==='summary'){
  const available=selected.court==='jerry-outdoor';
  const query=new URLSearchParams({court:selected.court,difficulty:selected.difficulty,points:selected.points});
  main.innerHTML=sheet('courts','SẴN SÀNG · TRẬN ĐƠN','Tóm tắt trận',`
   <p>Kiểm tra chế độ, độ khó, điểm thắng và sân trước khi vào trận.</p>
   <dl class="summary-grid">${pairs()}</dl>
   <div class="flow-actions">
    ${available?`<a class="action primary" id="start-match" href="./play.html?${query}">Vào sân <span aria-hidden="true">↗</span></a>`:
      '<button class="action primary" disabled>Sân chưa kết nối</button>'}
    ${viewButton('configure','Đổi cấu hình','action secondary')}
   </div>
   <p class="flow-note">${available?'Trận thật chỉ hỗ trợ bàn phím và chuột. Nếu đang xem bằng điện thoại, bạn có thể vào xem sân; chưa hỗ trợ chơi bằng cảm ứng.':'Sân này chỉ xem trước. Cấu hình được giữ nguyên; chọn Jerry Outdoor nếu muốn vào trận thật.'}</p>`);
 }else if(sections[next]){
  const [title,copy,tiles]=sections[next];
  main.innerHTML=sheet('home','KHÁM PHÁ · NGUYÊN MẪU',title,`<p>${copy}</p><div class="tiles">${tiles.map(([id,name,desc])=>
   `<article class="tile"><div class="eyebrow">${id}</div><h2>${name}</h2><p>${desc}</p></article>`).join('')}</div>
   ${viewButton('summary','Chơi ngay','action primary')}`);
 }
 if(focus)main.querySelector('#page-title')?.focus({preventScroll:true});
 window.scrollTo(0,0);
}

document.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button||button.disabled)return;
 if(button.dataset.drawer){
  const [title,copy]=drawers[button.dataset.drawer];
  drawerTrigger=button;
  dialog.querySelector('#drawer-title').textContent=title;
  dialog.querySelector('#drawer-copy').textContent=copy;
  dialog.showModal();return;
 }
 if(button.dataset.choice){
  const {choice:field,value}=button.dataset;
  selected[field]=value;
  main.querySelectorAll(`[data-choice="${field}"]`).forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.value===value)));
  return;
 }
 if(button.dataset.view)render(button.dataset.view);
});
dialog.querySelector('#drawer-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>{drawerTrigger?.focus();drawerTrigger=null});
render(view,false);

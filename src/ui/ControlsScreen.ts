import {MenuPanel,menuButton} from './MainMenu';
/** Quick reference for keyboard and mouse. */
export class ControlsScreen extends MenuPanel{
 constructor(parent:HTMLElement,back:()=>void){
  super(parent,'Điều khiển');
  const list=document.createElement('dl');
  for(const [key,desc] of [
   ['W A S D','Di chuyển'],['Chuột','Rê ngang để chọn hướng, lên xuống để chọn xa gần'],
   ['Shift','Chạy nhanh'],['Space','Nhảy'],
   ['E / Space + E','Vào vòng đón rồi bấm E để đập đứng hoặc Space + E để đập nhảy. Bấm sớm để giữ lệnh; không đập cầu ngang vai hoặc thấp hơn.'],
   ['Space + giữ trái','Nhả chuột trái khi đang nhảy để đập xuống. Cần đón cầu cao và ở trong tầm vợt.'],
   ['Q','Nhoài về điểm rơi và tự đỡ cầu nếu với tới. Không cần giữ Shift.'],
   ['Chuột trái','Vung từ trên xuống. Đập cầu cao, tạt thuận tay ngang người. Giữ rồi nhả để tăng lực.'],
   ['Ngắm gần lưới + trái','Bỏ nhỏ, chém khi ngắm chéo hoặc xoa cầu khi đứng sát lưới.'],
   ['Chuột phải','Vung từ dưới lên. Bấm nhanh để thủ; giữ rồi nhả để tăng lực.'],
   ['Page Up / Page Down','Nâng/hạ góc nhìn và chọn Bổng / Tự động / Thấp. Điểm rơi vẫn ngắm bằng chuột.'],
   ['Đỡ cầu','Vào vòng đứt nét rồi đón cầu trong tầm vợt. Có thể nhả chuột sớm tối đa 2 giây khi cầu đang bay tới.'],
   ['Giữ S khi đánh','Chuột trái phông cầu cao, chuột phải bung cầu.'],
   ['Giao cầu','Bấm trái một lần. Ngắm trong 1 m đầu ô chéo để giao thấp trái tay, ngắm sâu hơn để giao cao thuận tay.'],
   ['T / R / B','Bắn cầu / đặt lại / tự bắn'],['1–5','Đổi bài tập'],['Esc','Tạm dừng']
  ]){
   const dt=document.createElement('dt');const dd=document.createElement('dd');dt.textContent=key;dd.textContent=desc;list.append(dt,dd);
  }
  this.content.append(list,menuButton('Quay lại',back));
 }
}

/** Shared keyboard, mouse and controller reference. */
export function controlsReference():HTMLElement{
 const section=document.createElement('div');section.className='jb-controls-reference';
 section.append(group('Bàn phím và chuột',[
   ['W A S D','Di chuyển'],['Chuột','Rê ngang để chọn hướng, lên xuống để chọn xa gần'],
   ['Shift','Chạy nhanh'],['Space','Nhảy'],['V','Đổi góc nhìn: từ trên cao hoặc sau lưng'],
   ['E / Space + E','Vào vòng đón rồi bấm E để đập đứng hoặc Space + E để đập nhảy. Bấm sớm để giữ lệnh; không đập cầu ngang vai hoặc thấp hơn.'],
   ['Space + giữ trái','Nhả chuột trái khi đang nhảy để đập xuống. Cần đón cầu cao và ở trong tầm vợt.'],
   ['Q','Nhoài về điểm rơi và tự đỡ cầu nếu với tới. Rê chuột trong lúc nhoài để chỉnh điểm rơi. Không cần giữ Shift.'],
   ['Chuột trái','Vung từ trên xuống. Đập cầu cao, tạt thuận tay ngang người. Giữ rồi nhả để tăng lực.'],
   ['Ngắm gần lưới + trái','Bỏ nhỏ, chém khi ngắm chéo hoặc xoa cầu khi đứng sát lưới.'],
   ['Chuột phải','Vung từ dưới lên. Bấm nhanh để thủ; giữ rồi nhả để tăng lực.'],
   ['Page Up / Page Down','Nâng/hạ góc nhìn và chọn Bổng / Tự động / Thấp. Điểm rơi vẫn ngắm bằng chuột.'],
   ['Đỡ cầu','Vào vòng đứt nét rồi đón cầu trong tầm vợt. Có thể nhả chuột sớm tối đa 2 giây khi cầu đang bay tới.'],
   ['Giữ S khi đánh','Chuột trái phông cầu cao, chuột phải bung cầu.'],
   ['Giao cầu','Bấm trái một lần. Ngắm trong 1 m đầu ô chéo để giao thấp trái tay, ngắm sâu hơn để giao cao thuận tay.'],
   ['T / R / B','Bắn cầu / đặt lại / tự bắn'],['1–5','Đổi bài tập'],['Esc','Tạm dừng']
  ]));
 section.append(group('Tay cầm · Xbox (PlayStation)',[
   ['Cần trái','Di chuyển, đẩy nhẹ thì đi chậm. Trong menu: chọn nút'],['Cần phải','Ngắm. Trong menu: cuộn trang'],
   ['RT (R2)','Vung từ trên xuống, như chuột trái. Bấm một lần để giao cầu; giữ rồi nhả để tăng lực'],
   ['LT (L2)','Vung từ dưới lên, như chuột phải'],['X (□)','Đập'],['A (✕)','Nhảy. Trong menu: bấm nút đang chọn'],
   ['B (○)','Cứu cầu. Trong menu: quay lại'],['LB (L1)','Giữ để chạy nhanh, hoặc nhấn giữ cần trái'],
   ['Kéo cần trái xuống','Khi nhả RT là phông cầu cao, khi nhả LT là bung cầu'],['Nhấn cần phải','Đổi Bổng / Thấp / Tự động'],['Y (△)','Đổi góc nhìn'],
   ['D-pad','Tập luyện: ← → đổi bài, ↑ bắn cầu, ↓ tự bắn. Đánh đôi: ↑ ← → gọi đồng đội. Online: nhắn nhanh'],
   ['View (Create)','Đặt lại bài tập'],['Menu (Options)','Tạm dừng']
  ]));
 section.append(group('Hỗ trợ di chuyển',[
  ['Bật trong Cài đặt','Nhân vật tự chạy tới cầu và về giữa sân. Bạn chỉ ra lệnh đánh, vợt tự vung khi cầu vào tầm.'],
  ['Bỏ nhỏ','Chuột phải, LT (L2) hoặc vuốt nhẹ'],['Phông','Chuột trái, RT (R2) hoặc vuốt mạnh'],
  ['Trái / phải','Ngắm sang nửa sân bên đó, hoặc vuốt về bên đó'],
  ['Giao cầu','Bỏ nhỏ là giao ngắn, phông là giao dài'],
  ['Không dùng được','Đấu xếp hạng, đánh đôi và bài học']
 ]));
 return section;
}
function group(title:string,rows:readonly (readonly [string,string])[]):HTMLElement{
 const box=document.createElement('section'),heading=document.createElement('h2'),list=document.createElement('dl');
 for(const [key,does] of rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=does;list.append(dt,dd);}
 heading.textContent=title;box.append(heading,list);return box;
}

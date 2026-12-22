# A03-05 · Tạm dừng khi cầu đang bay

PASS, Edge 159.0.4402.55, viewport 1366×768.

- Dùng DevHook một lần để đưa cầu cao vào pha đang bay, sau đó dùng input thật trên trang game. Không ép điểm, không chạy AI override, không ép pause qua DevHook. Trước pause, cả hai lượt đều có `flow=rally`, `shuttle.inPlay=true` và Kai ở trạng thái `charging`.
- Giữ W + chuột trái, bấm Escape. Lượt khác: giữ W + chuột phải, gọi API browser `document.exitPointerLock()` để thực sự mất khóa chuột và lấy đường xử lý sự kiện pointer lock.
- Hai lượt đều hiện Tạm dừng. Chờ tối thiểu 5 giây thực và thả chuột/phím ngoài chế độ chơi. Không đổi vị trí cầu, Kai, Mai hay điểm số.
- Bấm Tiếp tục, kiểm tra khóa chuột hoạt động lại. Không có cú chạm/hụt phía Kai từ lệnh cũ, Kai về ready và đứng yên.
- Bấm Space một lần sau khi xác minh khung rảnh: Kai lên không, tiếp đất rồi vẫn đứng đất, không có cú nhảy lặp. Đây là lệnh mới trong ca chuẩn, không phải phép đo đánh trúng.
- Không thấy pageerror. `checks.json` chứa mẫu trước/sau, thời gian chờ thực, sự kiện và trạng thái lệnh mới. Ảnh chụp từ mỗi lượt pause.

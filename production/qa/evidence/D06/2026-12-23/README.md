# D06 · Kết nối lại (2026-12-23)

> Kết quả này đo trên máy chủ nhiều tiến trình ở commit `e5dcd97` (nhánh `feature/play-online`). Khi gộp, dự án dùng máy chủ nối với Jbam trong `server/`, nên mã và lệnh nhắc dưới đây chỉ có ở commit đó.

Tự động: `npx vitest run tests/acceptance/MatchServer.test.ts`, gồm D06-01 đến D06-05 trên đồng hồ ảo và một ca cắt TCP thật qua tiến trình thật.

Trình duyệt: hai phiên Chrome riêng, `npm run server` và `npm run dev`, cả hai tự chơi.

- Chủ phòng tải lại trang khi đang chờ: vẫn đúng mã phòng.
- A tải lại trang giữa trận: đúng trận, ghế và tỷ số 1–0.
- A mất mạng 6 giây (`lost-connection.png`), B thấy thông báo (`opponent-notice.png`), A quay lại đúng trận (`returned.png`). Ảnh của B chụp trước khi sửa đồng hồ đếm ngược, nên hiện dư khoảng 3 giây.
- B chọn rời: có cảnh báo, trận vẫn chạy cho đến khi xác nhận, sau đó A thắng.

## Chưa đạt để đóng D06

- D06-04 và D06-05: chưa có lịch sử trận, hạng và tìm trận nên chỉ kiểm tra được kết quả trong log máy chủ.
- D06-06: chưa làm, cần cơ sở dữ liệu và tài khoản (D02).
- Chưa thử trên điện thoại thật khi chuyển Wi-Fi sang 4G.

# D06 · Kết nối lại, bỏ trận, bản ghi kết quả

- Chủ động rời phải bấm hai lần; đối thủ được báo thắng (01, 02).
- Màn kết quả có pha dài nhất và cú đập nhanh nhất (03, 04). Ảnh chụp sau khi đặt điểm sẵn 10–7 trong máy chủ thử, nên chưa có cú đập nào.
- Máy chủ lỗi: trận bị hủy, không ai bị xử thua (05).
- Mất kết nối: trận dừng và đếm ngược 30 giây; quá hạn thì xử thua do mất kết nối (06, 07). Tải lại trang giữa trận thì vào lại đúng trận.

Mỗi trận để lại đúng một bản ghi. `end` là `score`, `left`, `timeout` hoặc `service`; với `service` thì `winner` và `gone` đều là null.

## API cần có để lưu lịch sử (chưa làm)

Kiểu dữ liệu: `src/net/MatchResult.ts`. Hiện máy chủ trận chỉ ghi bản ghi ra log (sự kiện `result`).

1. `PUT /api/internal/badminton/matches/{match}`, thân là nguyên `MatchResult`. Chỉ máy chủ trận được gọi, bằng khóa dịch vụ riêng, không bằng token người chơi.
   - `match` là khóa duy nhất. Lần đầu trả 201. Gửi lại cùng nội dung trả 200 và không đổi gì. Cùng mã nhưng khác nội dung trả 409.
   - Lưu trận và cộng số trận, số thắng trong cùng một giao dịch.
   - `service` được lưu nhưng không cộng trận, thắng, thua, chuỗi hay hạng.
   - Lỗi mạng hoặc 5xx: máy chủ trận gửi lại cùng bản ghi. Cần thêm hàng chờ ghi xuống đĩa ở máy chủ trận.
2. `GET /api/me/badminton/matches?before=&limit=`: lịch sử của người gọi, mới nhất trước. Backend ghép tên đối thủ từ id.
3. Máy chủ trận bị tắt đột ngột thì trận đang chạy không có bản ghi. Muốn ghi các trận đó là `service`, cần thêm một lời gọi lúc bắt đầu trận và một bước dọn trận dở.

## Chạy lại

`npx vitest run --maxWorkers=3 tests/online/serverResults.test.ts tests/online/serverNetwork.test.ts`

Xem bằng tay: chạy API giả trả `GET /api/me`, rồi `npm run build:server`, `node dist-server/main.js` với `PORT`, `HOST`, `JBAM_API_URL`, `ALLOWED_ORIGINS`, và `npx vite --port 5311 --host 127.0.0.1` với `JBAM_API_TARGET`, `MATCH_SERVER_TARGET`. Mở hai phiên trình duyệt riêng.

## Giới hạn

Mọi phép thử chạy trên một máy tính, Chrome không giao diện (1280×720 và giả lập cảm ứng 844×390), hai tài khoản giả với API Jbam giả. Chưa thử trên điện thoại thật, mạng thật hay API Jbam thật. Phần lưu và xem lịch sử của D06-05, D06-06 chưa kiểm được vì chưa có backend.

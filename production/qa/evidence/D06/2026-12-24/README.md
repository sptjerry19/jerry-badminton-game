# D06 · Kết nối lại, bỏ trận, bản ghi kết quả

- Chủ động rời phải bấm hai lần; đối thủ được báo thắng (01, 02).
- Màn kết quả có pha dài nhất và cú đập nhanh nhất (03, 04). Ảnh chụp sau khi đặt điểm sẵn 10–7 trong máy chủ thử, nên chưa có cú đập nào.
- Máy chủ lỗi: trận bị hủy, không ai bị xử thua (05).
- Mất kết nối: trận dừng và đếm ngược 30 giây; quá hạn thì xử thua do mất kết nối (06, 07). Tải lại trang giữa trận thì vào lại đúng trận.

Mỗi trận để lại đúng một bản ghi. `end` là `score`, `left`, `timeout` hoặc `service`; với `service` thì `winner` và `gone` đều là null.

## Lịch sử trận (D06-05, D06-06)

Ảnh: `bang-lich-su.jpg`. Hàng đầu là dữ liệu mẫu với tên dài và tên chứa HTML, hàng giữa là trận thật giữa hai người chơi (người rời, người ở lại), hàng cuối là lỗi tải và xem thêm.

- Máy chủ trận lưu mỗi trận một dòng vào tệp ở `MATCH_HISTORY_FILE` (Docker: volume `match-history`). Không đặt biến này thì lịch sử chỉ ở bộ nhớ và mất khi khởi động lại.
- `match` là khóa duy nhất: gửi lại cùng bản ghi không đổi gì, khác nội dung thì bị từ chối và ghi log. Ghi đĩa lỗi thì ghi bù ở trận sau hoặc lúc tắt máy chủ.
- `service` được lưu nhưng không cộng trận, thắng, chuỗi, thành tích hay trình độ.
- `GET /badminton/matches?before=&limit=` trả lịch sử của chính người gọi, mới nhất trước.
- Khác thiết kế ban đầu: dữ liệu nằm ở máy chủ trận, không ở backend Jbam. Chỉ một máy chủ trận được ghi tệp này.

Máy chủ trận bị tắt đột ngột thì trận đang chạy không có bản ghi.

## Chạy lại

`npx vitest run --maxWorkers=3 tests/online/serverResults.test.ts tests/online/serverNetwork.test.ts tests/online/serverHistory.test.ts tests/online/clientHistory.test.ts`

Xem bằng tay: chạy API giả trả `GET /api/me`, rồi `npm run build:server`, `node dist-server/main.js` với `PORT`, `HOST`, `JBAM_API_URL`, `ALLOWED_ORIGINS`, và `npx vite --port 5311 --host 127.0.0.1` với `JBAM_API_TARGET`, `MATCH_SERVER_TARGET`. Mở hai phiên trình duyệt riêng.

## Giới hạn

Mọi phép thử chạy trên một máy tính, Chrome không giao diện (1280×720 và giả lập cảm ứng 844×390), hai tài khoản giả với API Jbam giả. Chưa thử trên điện thoại thật, mạng thật hay API Jbam thật. Hai image Docker đã build và chạy thử với API Jbam giả: lịch sử đọc được qua nginx và còn nguyên sau khi thay container; chưa thử sau nginx ngoài của Jbam.

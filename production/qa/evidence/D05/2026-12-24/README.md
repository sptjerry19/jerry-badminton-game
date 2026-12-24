# D05 · Đề nghị ghép trận

- Tìm thấy đối thủ thì hai bên có 15 giây để nhận (01, 02, 03).
- Đối thủ từ chối: cả hai về màn hình chơi online, không có phòng hay trận nào (04).
- Quá hạn: đo được khoảng 15,3 giây, cả hai được tự do và có thông báo riêng (05).
- Cùng tài khoản tìm trận ở tab thứ hai trong lúc đang đấu: bị từ chối, trận ở tab đầu vẫn chạy (06).

Hủy đúng lúc tạo đề nghị, vào lại hàng đợi sau hạn cũ, và chờ một mình 60 giây được kiểm bằng bài thử tự động.

## Chạy lại

`npx vitest run --maxWorkers=3 tests/online/serverOffers.test.ts`

Xem bằng tay: chạy API giả trả `GET /api/me`, rồi `npm run build:server`, `node dist-server/main.js` với `PORT`, `HOST`, `JBAM_API_URL`, `ALLOWED_ORIGINS`, và `npx vite --port 5311 --host 127.0.0.1` với `JBAM_API_TARGET`, `MATCH_SERVER_TARGET`. Mở hai phiên trình duyệt riêng.

## Giới hạn

Mọi phép thử chạy trên một máy tính, Chrome không giao diện (1280×720 và giả lập cảm ứng 844×390), hai tài khoản giả với API Jbam giả. Chưa thử trên điện thoại thật, mạng thật hay API Jbam thật. D05-01 chưa làm: chưa có dữ liệu khu vực và trình độ, hàng đợi ghép theo thứ tự vào. Riêng phần đấu lại có mã trận mới đã có bài thử.

# D04 · Phòng riêng, sẵn sàng và lời mời

- Vào phòng bằng mã hoặc lời mời, thấy đúng chủ phòng, sân, số điểm; rời đi thì ghế trống lại (01, 02, 04, 05, 12).
- Lời mời cũ bị từ chối kèm thông báo, mã phòng vẫn dùng được (03, 04).
- Chủ phòng đổi 11 sang 21 điểm và Training Center: sẵn sàng của khách bị xóa, khách thấy thông báo (06, 07).
- Chủ phòng rời, khách thành chủ phòng (08).
- Chặn tải nhân vật trên một máy: máy đó có nút Thử lại và Về phòng, chưa có trận nào được tạo. Thử lại sau khi mở mạng thì trận bắt đầu (09, 10, 11).

Trong trình duyệt, hạn lời mời được rút còn 6 giây để khỏi chờ. Hạn thật 60 giây, tranh ghế cuối và trường hợp ba người (A rời, B mời C) được kiểm bằng bài thử tự động với đồng hồ ảo.

## Chạy lại

`npx vitest run --maxWorkers=3 tests/online/serverWaitingRoom.test.ts`

Xem bằng tay: chạy API giả trả `GET /api/me`, rồi `npm run build:server`, `node dist-server/main.js` với `PORT`, `HOST`, `JBAM_API_URL`, `ALLOWED_ORIGINS`, và `npx vite --port 5311 --host 127.0.0.1` với `JBAM_API_TARGET`, `MATCH_SERVER_TARGET`. Mở hai phiên trình duyệt riêng.

## Giới hạn

Mọi phép thử chạy trên một máy tính, Chrome không giao diện (1280×720 và giả lập cảm ứng 844×390), hai tài khoản giả với API Jbam giả. Chưa thử trên điện thoại thật, mạng thật hay API Jbam thật. D04-01 (kết bạn, chặn) không thuộc đợt này.

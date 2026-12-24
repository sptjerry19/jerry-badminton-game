# D07 · Quick Chat trong phòng

- Trên cảm ứng: nút Chat ở góc trái mở bốn câu (01, 03). Chạm bốn lần trong lúc cầm giao: trận vẫn ở trạng thái chờ giao, sau đó nút Giao cầu vẫn giao được.
- Trên máy tính: phím 1–4 khi chuột đang điều khiển trận, hoặc bấm chuột trong menu trận đấu (02, 06).
- Câu thứ tư trong 10 giây bị chặn và báo số giây phải đợi; đối thủ chỉ nhận ba câu (04, 05).
- Bốn câu gửi cách nhau 3,5 giây đến đúng thứ tự, mỗi câu một lần.
- Chỉ người đang ở trong phòng nhận được; rời phòng là hết, vào lại không thấy câu cũ (bài thử tự động).

Đường truyền chỉ mang mã của bốn câu, không mang chữ tự do.

## Chạy lại

`npx vitest run --maxWorkers=3 tests/online/serverChat.test.ts`

Xem bằng tay: chạy API giả trả `GET /api/me`, rồi `npm run build:server`, `node dist-server/main.js` với `PORT`, `HOST`, `JBAM_API_URL`, `ALLOWED_ORIGINS`, và `npx vite --port 5311 --host 127.0.0.1` với `JBAM_API_TARGET`, `MATCH_SERVER_TARGET`. Mở hai phiên trình duyệt riêng.

## Giới hạn

Mọi phép thử chạy trên một máy tính, Chrome không giao diện (1280×720 và giả lập cảm ứng 844×390), hai tài khoản giả với API Jbam giả. Chưa thử trên điện thoại thật, mạng thật hay API Jbam thật. D07-01 mới đạt phần phòng. D07-02, 03, 06 chưa làm.

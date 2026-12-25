# D07 · Quick Chat trong phòng

- Trên cảm ứng: nút Chat ở góc trái mở bốn câu (01, 03). Chạm bốn lần trong lúc cầm giao: trận vẫn ở trạng thái chờ giao, sau đó nút Giao cầu vẫn giao được.
- Trên máy tính: phím 1–4 khi chuột đang điều khiển trận, hoặc bấm chuột trong menu trận đấu (02, 06).
- Câu thứ tư trong 10 giây bị chặn và báo số giây phải đợi; đối thủ chỉ nhận ba câu (04, 05).
- Bốn câu gửi cách nhau 3,5 giây đến đúng thứ tự, mỗi câu một lần.
- Chỉ người đang ở trong phòng nhận được; rời phòng là hết, vào lại không thấy câu cũ (bài thử tự động).

Với bốn câu này đường truyền chỉ mang mã, không mang chữ.

## Chat chữ (làm cùng E04)

Mỗi tin có kênh `room`, `match` hoặc `team` và là một câu có sẵn hoặc chữ tự gõ 1–200 ký tự. Máy chủ bỏ ký tự điều khiển, gắn mã riêng cho từng tin và không lưu tin nào.

- **D07-01**: chỉ người đang ở trong phòng đọc và gửi được. Người ở sảnh gửi thẳng vào máy chủ thì bị từ chối. Rời phòng là hết nhận, vào lại không thấy tin cũ. Tin đội chỉ tới đội lúc gửi.
- **D07-03**: trên Chrome 1280×720 với bàn phím giả lập, gõ `wasd qe 1234 tiếng Việt` trong trận không tạo lệnh nào. Enter của bộ gõ chỉ chốt chữ. Mở ô thì phím đang giữ được thả, đóng ô thì không có phím cũ chạy lại.
- **D07-05**: câu có sẵn và chữ dùng chung giới hạn ba tin trong 10 giây. Tin bị chặn được trả lại vào ô, không tự gửi bù.
- Chữ luôn hiện là chữ: `<img onerror>` và `<b>` không thành HTML. Mỗi người có thể ẩn lời một người khác, chỉ ở máy mình.
- Tắt `QUICK_CHAT` thì tắt cả chữ.

Phần tự động: `npx vitest run --maxWorkers=3 tests/online/serverTextChat.test.ts tests/online/clientTyping.test.ts`. Phần trình duyệt: phần `typing` của `production/qa/evidence/E04/2026-12-24/e04.mjs`, ảnh `go-chat-trong-tran-*.jpg` ở cùng thư mục đó. Chưa thử với bộ gõ tiếng Việt thật (Unikey, ibus, bàn phím điện thoại): Chrome chỉ nhận chuỗi sự kiện ghép chữ giả lập.

## Kênh chung, báo cáo và tắt tiếng (làm cùng G03)

- **D07-06**, theo bản giao việc, chưa đối chiếu với `docs/jerry-testcases.md`: `COMMON_CHAT` tắt sẵn, bật cho mọi người hoặc cho một nhóm tài khoản; giá trị sai thì máy chủ không khởi động. Người ngoài nhóm nhận 404. Mỗi người báo cáo một tin một lần, nội dung lúc báo cáo được giữ nguyên. Chỉ người vận hành thấy hàng đợi, và chọn bỏ qua, ẩn tin hoặc cấm nhắn 1 giờ, 1 ngày, 7 ngày. Xử lý lần hai không đổi gì.
- **D07-02: chưa làm.** Trong kênh câu lạc bộ và kênh chung, mỗi người ẩn được lời người khác, lưu trên máy theo tài khoản. Tin riêng thì chưa có nút tắt tiếng hay chặn: các hàm gọi Jbam trong `src/social/SocialApi.ts` chỉ đọc cờ `blocked` của cuộc trò chuyện, không có hàm nào để chặn, bỏ chặn hay tắt tiếng.

Ảnh và cách chạy lại: `production/qa/evidence/G03/2026-12-24/`. Phần tự động: `npx vitest run --maxWorkers=3 tests/online/serverChannels.test.ts`.

## Chạy lại

`npx vitest run --maxWorkers=3 tests/online/serverChat.test.ts`

Xem bằng tay: chạy API giả trả `GET /api/me`, rồi `npm run build:server`, `node dist-server/main.js` với `PORT`, `HOST`, `JBAM_API_URL`, `ALLOWED_ORIGINS`, và `npx vite --port 5311 --host 127.0.0.1` với `JBAM_API_TARGET`, `MATCH_SERVER_TARGET`. Mở hai phiên trình duyệt riêng.

## Giới hạn

Mọi phép thử chạy trên một máy tính, Chrome không giao diện (1280×720 và giả lập cảm ứng 844×390), hai tài khoản giả với API Jbam giả. Chưa thử trên điện thoại thật, mạng thật hay API Jbam thật. D07-02 chưa làm.

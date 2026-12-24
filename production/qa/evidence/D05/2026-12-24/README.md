# D05 · Đề nghị ghép trận

- Tìm thấy đối thủ thì hai bên có 15 giây để nhận (01, 02, 03).
- Đối thủ từ chối: cả hai về màn hình chơi online, không có phòng hay trận nào (04).
- Quá hạn: đo được khoảng 15,3 giây, cả hai được tự do và có thông báo riêng (05).
- Cùng tài khoản tìm trận ở tab thứ hai trong lúc đang đấu: bị từ chối, trận ở tab đầu vẫn chạy (06).

Ảnh: `bang-ghep-tran.jpg`, hai người chơi trên bản build: tìm trận, đề nghị, vào sân, rồi một người rời.

## Ghép theo ping và trình độ (D05-01)

- Người chờ lâu nhất được ghép trước, với người gần nhất về ping và trình độ. Lúc đầu chỉ cho lệch 50 ms ping cộng 100 điểm trình độ (tính chung một mức); sau 15 giây cho lệch gấp đôi, sau 30 giây ghép với bất kỳ ai. Các số nằm ở `server/LobbyConfig.ts`.
- Ping thay cho khu vực, vì chỉ có một máy chủ. Trình độ là điểm Elo ẩn tính từ lịch sử trận, không hiện cho người chơi. Giá trị nào chưa biết thì bỏ qua riêng giá trị đó.
- Ping là số thấp nhất trong 5 lần đo liền lúc nối. Trước đó chỉ đo một lần, lúc trang còn đang tải, nên trên cùng một máy đã ra 111 và 205 ms và làm hai người phải chờ.

Hủy đúng lúc tạo đề nghị, vào lại hàng đợi sau hạn cũ, và chờ một mình 60 giây được kiểm bằng bài thử tự động.

## Chạy lại

`npx vitest run --maxWorkers=3 tests/online/serverOffers.test.ts tests/online/serverMatchmaking.test.ts`

Xem bằng tay: chạy API giả trả `GET /api/me`, rồi `npm run build:server`, `node dist-server/main.js` với `PORT`, `HOST`, `JBAM_API_URL`, `ALLOWED_ORIGINS`, và `npx vite --port 5311 --host 127.0.0.1` với `JBAM_API_TARGET`, `MATCH_SERVER_TARGET`. Mở hai phiên trình duyệt riêng.

## Giới hạn

Mọi phép thử chạy trên một máy tính, Chrome không giao diện (1280×720 và giả lập cảm ứng 844×390), hai tài khoản giả với API Jbam giả. Chưa thử trên điện thoại thật, mạng thật hay API Jbam thật. Các mức 50 ms, 100 điểm và 30 giây là số chọn ban đầu, chưa chỉnh theo người chơi thật. Trận phòng riêng cũng tính vào trình độ ẩn.

# D08 · Nghiệm thu Beta đánh đơn (phần không cần điện thoại và backend Jbam)

D08-01 cần điện thoại thật nên còn mở. D08-02 bước 1 (quyền hồ sơ) thuộc backend Jbam, chưa kiểm.

## D08-04 · Ba công tắc

Đặt ở máy chủ trận bằng biến môi trường, giá trị `on` hoặc `off`, mặc định `on`. Đổi giá trị thì phải khởi động lại máy chủ, và trận đang chạy sẽ bị hủy, không ai bị xử thua.

- `QUICK_CHAT=off`: máy chủ từ chối Quick Chat. Trên sân không còn nút chat; phòng và menu ghi "Quick Chat đang tạm tắt". Ghép trận vẫn vào được sân.
- `MATCHMAKING=off`: máy chủ từ chối tìm trận với lý do riêng, nút Tìm trận bị khóa. Phòng riêng và chat vẫn chạy.
- `ONLINE_PLAY=off`: không ai vào được. Sảnh và màn chơi online báo đang tạm tắt, kể cả khi chưa đăng nhập. Đấu máy 11 điểm vẫn tới màn kết quả. Máy chủ ngừng hẳn cũng vậy, với câu báo riêng.

Game không hỏi gì lúc mở. Nó hỏi một lần, không cần đăng nhập, khi người chơi chọn chế độ online ở sảnh hoặc mở màn chơi online.

`QUICK_CHAT` không tắt tin nhắn riêng: tin đó đi thẳng từ trình duyệt tới Jbam nên phải tắt ở Jbam. Tắt online cũng không chặn địa chỉ đọc lịch sử trận.

Ảnh: `bang-tat-online.jpg`, `bang-tat-chat-ghep-tran.jpg`.

## D08-02 bước 2 · Lệnh sai ghế, sai lượt

Trong phòng thật, đang lượt A giao: lệnh giao của B, và lệnh A gửi kèm mã phiên của B, đều bị bỏ. Sau khi pha kết thúc, lệnh muộn và lệnh khi chưa vào pha mới cũng bị bỏ. Không có cú đánh, lượt giao hay điểm mới. Khi trận kết thúc, máy chủ ghi một dòng `rejected` với mã trận và số lần của từng lý do, không có tên hay mã đăng nhập.

## D08-03 · Lỗi lưu, quay lại bản trước

- Không ghi được: cảnh báo `history-write-failed` có mã trận chưa lưu. Mỗi dòng nêu tối đa 20 mã mới nhất, nên mã nào cũng được nêu ít nhất một lần. Đã ghi nhưng mất phản hồi rồi ghi lại: đọc ra đúng một trận 11–9.
- Trường lạ của bản khác không cản việc đọc; dòng cũ giữ nguyên từng byte khi ghi thêm.
- Bản máy chủ trước khi có lịch sử không đọc cũng không sửa tệp này. Quay về bản đó thì lịch sử không hiện, nhưng còn nguyên cho lần nâng cấp sau.
- `LOBBY_VERSION` tăng lên 3 vì bản game cũ bị lỗi khi vào phòng có sân mới (đã thử). Bản cũ được mời tải lại trang. Vì vậy phải quay lại web và máy chủ cùng lúc; chỉ quay lại máy chủ thì chơi online bị chặn, đấu máy vẫn được.

## Chạy lại

`npx vitest run --maxWorkers=2 tests/online/serverSwitches.test.ts tests/online/serverCommands.test.ts tests/online/serverHistory.test.ts tests/online/serverLobby.test.ts tests/online/clientSession.test.ts`

Xem bằng tay: chạy API giả trả `GET /api/me`, `npm run build:server`, rồi `node dist-server/main.js` với `PORT`, `HOST`, `JBAM_API_URL` và một công tắc `off`; chạy `npx vite` với `JBAM_API_TARGET`, `MATCH_SERVER_TARGET`.

## Giới hạn

Chạy trên một máy tính, Chrome không giao diện (1280×720 và giả lập cảm ứng 844×390), tài khoản giả, API Jbam giả, bản dev của game. Trận đấu máy do máy tự đánh và được tua nhanh. Chưa thử qua nginx, Docker, điện thoại hay Jbam thật. Trận chưa lưu chỉ được ghi bù khi có trận sau hoặc khi tắt máy chủ đúng cách.

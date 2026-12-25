# F04 · Kho đồ trực tuyến và phần thưởng · 2026-12-25

Chạy trên Jbam thật (nhánh `feature/badminton-economy`) với MySQL riêng, 3 tiến trình PHP, máy chủ trận thật và bản game của nhánh `close/economy`. Tài khoản đều là tài khoản thử. Cơ sở dữ liệu bị xóa sau mỗi lượt.

| Ca | Kết quả | Bằng chứng |
|---|---|---|
| F04-01 | Đạt | `dong-thoi.mjs`: 300 xu, cùng phiếu gửi 6 lần song song từ hai phiên, trên 4 tài khoản. Lần nào cũng một giao dịch, ví 0, một món. Phiếu mới bị từ chối vì đã sở hữu. |
| F04-02 | Đạt | `dong-thoi.mjs`: 299 xu không mua được giày 300. Áo 200 và quần 200 mua song song thì đúng một món được, ví còn 99. `hai-may.mjs`: màn hình báo "Không đủ xu." và sửa lại số dư cũ. |
| F04-03 | Đạt | `dong-thoi.mjs` và `hai-may.mjs`: giữ vợt miễn phí và quần, hai ô còn lại về mặc định, không cấp món, không cấp xu. Máy thứ hai nhập lại vẫn một dòng sổ. |
| F04-04 | Đạt trên điện thoại giả lập | `hai-may.mjs`: thử Y rồi hoàn tác thì cả hai máy vẫn X, ví và sổ như cũ. Mặc Y và lưu bộ thì điện thoại đang mở sẵn nhận Y. Sảnh và trận vẽ Y ở cả bốn ô (đọc màu lưới 3D đang vẽ). Đăng nhập lại trên máy trống vẫn Y. |
| F04-05 | Đạt | `tran-that.mjs`: trận thật 11–0, Jbam tắt lúc trận kết thúc, máy chủ trận khởi động lại rồi mới gửi. 100 → 150 XP, 10 → 30 xu. Gửi lại sau lần khởi động nữa không đổi gì. Trận bị hủy không có dòng thưởng. |

`may-tinh.jpg`: mua áo, bị từ chối vì thiếu xu, mặc thử Y, lưu bộ Y. `dien-thoai.jpg`: X ở sảnh, Y ở sảnh, Y trong trận, lời mời chép đồ khách.

## Chạy lại

Cần Docker có `jb-qa-mysql` (xem đầu `scripts/jbam-stack.mjs`), PHP và Playwright.

```
node production/qa/evidence/F04/2026-12-25/dong-thoi.mjs <backend>
node production/qa/evidence/F04/2026-12-25/tran-that.mjs <backend>
PLAYWRIGHT_CORE=<index.mjs> OUT=<thư mục ảnh> node production/qa/evidence/F04/2026-12-25/hai-may.mjs <backend>
```

## Chạy lại trên bản gộp

Cả ba kịch bản đạt trên game `close/all` và backend `feature/badminton-all`. Lượt đầu của `dong-thoi.mjs` hỏng ở F04-03 với lỗi 500: hai yêu cầu mở ví của cùng một người khóa nhau trong MySQL, và lệnh mở ví nằm ngoài phần tự thử lại. Kịch bản lặp riêng gặp 4 lỗi trong 912 yêu cầu, sau khi sửa `Wallet::change` là 0 trong 912. Lỗi xuất hiện khi dòng ví vừa bị xóa, như kịch bản vẫn làm giữa các ca.

## Giới hạn

- Điện thoại là Edge giả lập 844×390 có cảm ứng, chưa phải máy thật.
- Trận trên điện thoại ở F04-04 là trận với máy. Đối thủ trực tuyến chưa thấy bộ đồ của nhau.
- Bản ghi trận bị hủy ở F04-05 do kịch bản ký và gửi thẳng tới Jbam. Máy chủ trận thật không gửi loại này: tắt nó giữa trận thì không ai được thưởng.
- Bộ đã lưu (tên và danh sách) nằm trên từng máy. Chỉ bộ đang mặc đi theo tài khoản.

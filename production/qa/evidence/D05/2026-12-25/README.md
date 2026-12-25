# D05 · Ghép trận với Jbam thật

`d05.mjs` chạy ngày 2026-12-25 với mã Laravel thật của Jbam (MySQL 8.4 dùng một lần, tài khoản đăng ký qua API), máy chủ trận đấu thật và 8 cửa sổ trình duyệt thật (Chrome và Edge). Kết quả: 19/19 bước đạt trong 144 giây, ghi ở `d05.json`.

| Ca | Kết quả | Đã thấy |
|---|---|---|
| D05-01 | Đạt | A và B (40 ms, trình độ ẩn 1516 và 1509) được ghép với nhau, một đề nghị, một trận. C (180 ms, 2316) vẫn chờ và hủy được. A và B chơi tới 11, đấu lại từ 0–0 với mã mới, chơi tới 11 lần nữa rồi về sảnh: hai bản ghi. Điểm, số trận, số thắng ở Jbam không đổi |
| D05-02 | Đạt | Hủy ngay lúc đề nghị tới trang: không trận nào, người kia được báo và thôi chờ. Vào hàng đợi lại, qua 17 giây vẫn chỉ một lượt tìm. Thử thêm lệnh hủy còn trên đường (mạng 800 ms) khi máy chủ ghép: cũng không có trận |
| D05-03 | Đạt | Một người nhận, một người từ chối: cả hai được tự do. Lượt sau đếm lại từ 15 giây, không ai trả lời thì hết hạn sau 15,0 giây, không có kết quả, tìm lại được ngay |
| D05-04 | Đạt | C chờ một mình 36 giây (mức mở rộng tối đa là 30): hai người trong phòng riêng không bị lấy đi, C không bị đưa vào trận nào. Khi hai người đó đang đấu, cùng tài khoản tìm trận trên Edge bị từ chối và trận vẫn chạy |

Ảnh `bang-ghep-tran.jpg`: đề nghị, C đang chờ, kết quả trận hai, đã nhận, hết hạn, bị từ chối ở trình duyệt thứ hai.

## Chạy lại

Cần PHP, Docker và một bản mã Jbam đã `composer install`. Đầu tệp `scripts/jbam-stack.mjs` có lệnh mở MySQL.

`JBAM_BACKEND=<thư mục backend> PLAYWRIGHT_CORE=<playwright-core/index.mjs> OUT=<thư mục ảnh> node production/qa/evidence/D05/2026-12-25/d05.mjs`

## Giới hạn

- Một máy tính. Độ trễ do một cổng TCP trong script thêm vào, không phải mạng thật. Vùng được thay bằng ping, vì chỉ có một máy chủ.
- Script bấm các nút thật của giao diện, nhưng bot đánh cầu thay người chơi (`window.__qa`). Trong hai trận, một bên chỉ giao cầu.
- Chênh lệch trình độ lấy từ một tệp lịch sử tạo sẵn; đối thủ trong đó không có thật. A và B lệch 7 điểm chứ không đúng 10.
- "Không đổi rank" chỉ kiểm được trên số liệu Jbam, vì game chưa có hạng. Trình độ ẩn vẫn đổi sau mỗi trận, như thiết kế.

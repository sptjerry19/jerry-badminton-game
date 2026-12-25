# D02-03, 04, 05 · Tiến trình khách, Jbam ngừng, nâng cấp kho

Chạy ngày 2026-12-25 với mã Laravel thật của Jbam, MySQL 8.4 dùng một lần, máy chủ trận đấu thật, Chrome và Edge. D02-01 và D02-02 nằm ở `README.md` cùng thư mục, do nhánh khác làm.

| Ca | Kết quả | Đã thấy |
|---|---|---|
| D02-03 | Đạt, 8 bước của `d02.mjs` | Bản xem trước ghi "Bài 01: 2 sao" và "Áo B · Xanh ngọc" (`D02-03-ao-tang.jpg`). Đóng lại thì không gì đổi. Xác nhận khi phản hồi bị mất: máy chủ đã ghi, game báo sẽ gửi lại. Lần gửi lại nhận 409 và khớp dữ liệu: một dòng trong `game_progress`, đúng một áo trong bộ đồ ở Jbam, bài 1 hai sao. Edge đăng nhập cùng tài khoản thấy đúng như vậy; tài khoản khác không được mời chép nữa |
| D02-04 | Đạt, 10 bước của `d02.mjs` | Tắt hẳn API Jbam: sảnh và màn online nói rõ lý do và nhắc vẫn đấu máy được. Khách đấu bot tới 11, có màn kết quả. Bật lại API: đăng nhập được, điểm và lịch sử online không đổi |
| D02-05 | Đạt, 5 bước ở `d02-05-nang-cap.json`, 6 bước ở `d02-05-phuc-hoi.json` | Từ bản sao lưu trước hai migration của game (30 migration cũ, 58 bảng): lần 1 thêm 2 bảng, không bảng cũ nào đổi; lần 2 "Nothing to migrate". Phục hồi bản sao vào kho khác rồi nâng cấp: đúng từng dòng, 75 khóa ngoại không có dòng mồ côi. Hai tài khoản đăng nhập trong game và thấy đúng trận của mình |

Ảnh `bang-tien-trinh.jpg`: xem trước, mất phản hồi, sảnh khi Jbam ngừng, kết quả đấu bot, đăng nhập lại, lịch sử sau khi phục hồi.

## Đã sửa trong lúc thử

- Hộp hỏi chép tiến trình trước đây không nêu có những gì. Giờ liệt kê bài học, món đồ, số trận và bộ đồ đang mặc.
- Khi Jbam ngừng, game chỉ hỏi máy chủ trận đấu nên vẫn tưởng chơi online được. Giờ hỏi thêm `/api/me`.

## Chạy lại

`JBAM_BACKEND=<thư mục backend> PLAYWRIGHT_CORE=<playwright-core/index.mjs> OUT=<thư mục ảnh> node production/qa/evidence/D02/2026-12-25/d02.mjs`, và tương tự với `d02-05.mjs`. Cần MySQL dùng một lần như ghi ở đầu `scripts/jbam-stack.mjs`.

## Áo tặng và áo mua

Lượt đầu, trước khi có cửa hàng trên máy chủ, dùng áo khách đã mua (ảnh `bang-tien-trinh.jpg`). F04-03 quy định đồ mua bằng ví khách không được chuyển, nên lượt chạy lại trên bản gộp dùng áo miễn phí, đúng chữ "áo tặng" của ca. Đề bài không đổi.

## Giới hạn

- Một máy tính, hai trình duyệt; không phải hai máy thật.
- Trận với bot ở D02-04 chạy nhanh hơn thời gian thực qua `window.__dev.runSimulation`, bot đánh thay người.
- "Hủy" ở bản xem trước được hiểu là đóng hộp. Nút "Không, bỏ qua" là từ chối hẳn.
- D02-05: 3 món đồ là các dòng `member_equipments`. Kho cũ không có bảng trận của game, nên "1 trận" nằm trong tệp lịch sử của máy chủ trận đấu và được sao lưu kèm. Dữ liệu là mẫu, chưa thử trên bản sao dữ liệu thật của Jbam.

# E02, E03 · Đánh đôi trong game · 2026-12-22

Chrome không giao diện, dựng hình bằng phần mềm, máy chủ dev Vite. Chạy lại: đặt `PLAYWRIGHT_CORE`, `URL_GAME`, rồi `node play.mjs match11|match21|seats|touch`. Ảnh bốn ghế nằm ở `../../E02/2026-12-22/`.

| Ca | Quan sát | Tệp |
|---|---|---|
| E03-01 | Từ sảnh chọn Đánh đôi, vào trận với Kai, Jerry gặp Mai, Bona. Trận 11 kết thúc 9–11, trận 21 kết thúc 18–21. Mọi lượt giao có người giao, đủ cả bốn người. Đấu lại về 0–0 với bốn người. | `match11.json`, `match21.json`, `match21-*.png` |
| E02-05 | Cả bốn chọn Kai: đội gần áo xanh, đội xa áo cam. Vòng dưới chân: vàng là người giao, trắng là ghế đang xem, xanh lá là đồng đội, cam là đối thủ. Người che camera mờ đi. | `truoc-s*.png`, `sau-s*.png` |
| Cảm ứng giả lập | Ba nút gọi nằm góc trên trái, không đè joystick hay tỷ số | `touch-court.png` |

E02-01 tới E02-04, E03-02 tới E03-04 kiểm bằng `tests/acceptance/DoublesContact.test.ts` và `DoublesTeamplay.test.ts`.

**Giới hạn**
- Trong hai trận trên, ghế người chơi do autoplayer điều khiển. Chưa có người chơi thử.
- Phím 1, 2, 3 đã bấm trong Chrome lúc đang đánh, nút sáng đúng. Phản ứng của bot chỉ kiểm bằng test.
- Đồng đội và đối thủ thứ hai tự lấy từ các nhân vật chưa chọn, sảnh chưa cho chọn.
- Ngắm bằng cảm ứng vẫn giới hạn ở bề rộng sân đơn.
- Chưa thử trên điện thoại thật.

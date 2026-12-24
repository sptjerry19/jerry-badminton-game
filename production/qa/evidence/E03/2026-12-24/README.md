# E03 · AI đồng đội và đấu đôi với bot · 2026-12-24

Chrome không giao diện (GPU thật, D3D11), máy chủ dev Vite, mức Vừa. Chạy lại: mở máy chủ dev, đặt `URL_GAME` (và `PLAYWRIGHT_FROM` nếu playwright-core ở chỗ khác), rồi `node play.mjs lobby|match11|match21|mine|defend|net|aim`. Thêm `touch` sau `lobby`, `mine`, `defend`, `net` để chạy ở 844×390 có cảm ứng.

| Ca | Quan sát | Tệp |
|---|---|---|
| E03-01 | Trận 11 kết thúc 11–4, trận 21 kết thúc 21–8. Lượt nào cũng có người giao. Đấu lại về 0–0 đủ bốn người. | `match11.json`, `match21.json` |
| Chọn đồng đội | Mặc định vẫn Jerry và Bona. Chọn Mai cho cả hai thì vào sân đúng, về sảnh vẫn còn, sang Đánh đơn thì ẩn. | `lobby*.png`, `lobby*.json` |
| E03-04 Để tôi | 3/3 lần gọi bằng phím, 3/3 bằng chạm: đồng đội nhường, không vung, đứng cách điểm đón 1,6–2,1 m. Ba lần không gọi để so: đồng đội tự đánh. | `mine*.json` |
| E03-04 Tôi thủ | Đồng đội đứng cách lưới 1,9–2,0 m, không gọi thì 3,0–3,3 m. Phím và chạm như nhau. | `defend*.json` |
| E03-04 Lên lưới | Đồng đội đứng cách lưới 1,25–1,28 m, không gọi thì 3,3–4,5 m. Lượt giao sau hết sáng nút, đúng ô giao. | `net*.json` |
| Ngắm cảm ứng | Đánh đôi ngắm tới 3,05 m, đánh đơn vẫn 2,59 m. Lúc giao đôi, điểm ngắm dừng trong ô giao hợp lệ. | `aim*.png`, `aim.json` |

E03-02 và E03-03 kiểm bằng `DoublesTeamplay.test.ts`, `DoublesRotation.test.ts` và các trận bốn bot không dựng hình.

**Đã sửa**
- Nút gọi trên màn hình cảm ứng trước đây không nhận được cú chạm nào.
- Khi chọn người đón, bot không trừ thời gian phản xạ. Cầu bay thẳng vì vậy hay bị giao cho người trên lưới, rồi mới chuyển cho người phía sau, có lúc quá muộn. Hai bot cũng hay đổi vai trước/sau vô ích và chạy xuyên nhau.

| Trận 21 điểm, bốn bot mức Vừa | Đổi người đón giữa chừng | Quả không trả được | Thời gian hai đồng đội gần nhau dưới 0,7 m |
|---|---|---|---|
| Hạt giống 1–6 (dùng để chỉnh) | 402 → 5 | 9,7% → 8,1% | 0,54% → 0,00% |
| Hạt giống 101–108 (không dùng để chỉnh) | 560 → 13 | 9,4% → 8,5% | 0,55% → 0,00% |
| Hạt giống 301–306 (không dùng để chỉnh) | 405 → 8 | 9,9% → 8,5% | 0,65% → 0,02% |

20 quả của ca E03-03, 10 hạt giống: 200/200 quả được trả, trước và sau như nhau. Bộ khó hơn (cầu bay thẳng, 20 quả × 10 hạt giống): trả được 186 → 194 trên 200. Trong 6 quả còn lại, 3 quả vướng lưới nên không tới bot, 2 quả đánh hụt, 1 quả không ai tới kịp.

**Giới hạn**
- Ghế người chơi do autoplayer điều khiển, kể cả lúc gọi. Chưa có người chơi thử, chưa thử điện thoại thật.
- Mức Dễ: bốn bot gần như không đánh hỏng, khoảng 200 cú mỗi pha, nên pha cầu chỉ dừng khi người chơi kết thúc nó. Lỗi này có từ trước và chưa sửa.
- Lựa chọn đồng đội chỉ giữ tới khi tải lại trang, giống ô đối thủ và độ khó.

## Chạy lại trên Linux, cùng ngày

Commit c3ba59b, Chrome 158 chạy ẩn, Intel UHD 730, mức Vừa. Chạy lại vì `TeamCalls.ts` và `DoublesTactics.ts` đã đổi sau lần đo trên. Ảnh: `bang-linux.jpg`.

- E03-01: trận 11 kết thúc 5–11, trận 21 kết thúc 13–21, lượt nào cũng có người giao. Đấu lại về 0–0 đủ bốn người. Hai trận chạy ở hai phiên riêng.
- E03-02, E03-03: `DoublesTeamplay.test.ts` và `DoublesRotation.test.ts` đạt trên Node 22.
- E03-04, phím và chạm:
  - Để tôi: đồng đội nhường và không vung 6/6 lần. Một lần chạm, người chơi tự động đánh hụt.
  - Tôi thủ: đồng đội cách lưới 1,95–2,00 m, không gọi thì 2,99–3,49 m.
  - Lên lưới: 1,19–1,31 m, không gọi thì 2,87–3,81 m. Lượt giao sau hết sáng nút.

Ghế người chơi vẫn do autoplayer điều khiển.

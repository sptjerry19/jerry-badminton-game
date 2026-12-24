# C04 · Khung bài học và tân thủ · quan sát 2026-12-24

Chrome 158 không giao diện, vẽ bằng GPU thật (RTX 5060), máy chủ dev cổng 5301.

| Phần | Cách chơi | Quan sát |
|---|---|---|
| `pc-*`, `pc.json` | Bàn phím và chuột thật của Chrome, thời gian thật | Mỗi bước làm sai trước thì vẫn ở bước đó, làm đúng mới sang bước sau. Xong thì vào trận bot, giao dài hợp lệ, bot trả được, không còn dòng hướng dẫn trên sân |
| `phone-*` | Điện thoại giả lập 844x390, chạm qua CDP, thời gian thật | Như trên. Mọi câu nói về cần, vuốt và nút, không đòi phím |
| `phone-trai-*` | Như trên, bật tay trái | Câu gợi ý đổi thành "nửa trái màn hình", khớp với chỗ đặt nút |
| `bo-qua-*` | Bỏ qua, xem mẫu hai lần, làm thử sai rồi đúng, bỏ cả 10 lượt bài 1 | Không có sao từ bỏ qua, mẫu và làm thử. Lỗi cũ được xóa ở lượt mới. 0/10 thì 0 sao và vẫn vào được tập tự do |

C04-03, C04-04, C04-05 kiểm bằng `tests/acceptance/AcademyFrame.test.ts`.

**Chạy lại** (từ gốc repo, cổng 5301 phải trống): `node production/qa/evidence/C04/2026-12-24/play.mjs pc`, đổi `pc` thành `phone`, `phone-trai` hoặc `bo-qua`.
`harness.mjs`, `touchPlayer.mjs`, `lessons.mjs` là phần dùng chung cho C05 và C06. Cần `playwright-core`, đường dẫn đặt bằng biến `PLAYWRIGHT_PACKAGE`.

**Giới hạn**
- Điện thoại là giả lập, chưa thử trên máy thật: cỡ ngón tay, độ trễ và tai thỏ chưa được kiểm.
- Người chơi là kịch bản, không cho biết người mới có thấy dễ hiểu không.
- Khi chạy nhanh hơn thời gian thật, Chrome đôi khi bỏ một lần chạm nút menu đến sát cú vuốt trước. Kịch bản chạm lại như người thật.

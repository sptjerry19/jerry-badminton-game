# A06 · Hồi quy V1 (2026-12-22)

**Kết quả: ĐẠT sau khi sửa.** Lượt đầu trong ngày trượt A06-01 ở bước đấu lại và A06-03 ở phần tài liệu. Sau khi sửa, cả bốn ca được chạy lại và đạt. Kèm theo: typecheck qua, 313/313 test qua.

Môi trường: Linux, Node 22.22.1, Chrome ẩn (phiên bản trong các tệp JSON), cây mã `2fcbbb9` cộng thay đổi chưa commit của A02.

| Ca | Kết quả | Bằng chứng |
|---|---|---|
| A06-01 | Đạt. Sáu cấu hình vào đúng mức khó và thể thức, tỷ số khớp nhật ký từng pha, màn kết quả khóa điều khiển, số vật thể trong cảnh không tăng. Đấu lại bắt đầu từ 0–0, thể lực 100. Trước khi sửa trượt 6/6. | `matches.json`, `result-*.png`, `truoc-khi-sua/` |
| A06-02 | Đạt | `practice.json` |
| A06-03 bước 1 | Đạt. 10 tư thế, mỗi tư thế hai góc; bốn cú đánh dừng ở tick chạm cầu. Đế giày không xuống dưới mặt sân. Góc khớp so với `2fcbbb9`: trùng khít trước khi sửa; sau khi sửa chỉ lệch ở chân của tư thế đứng (nhịp nhún theo thời gian) và 0,00001 ở một khớp tay của cú tạt. | `poses/`, `poses.json` |
| A06-03 bước 2 | Đạt sau khi sửa README và brief. | Phần Tài liệu |
| A06-04 | Đạt | `practice.json` |

## Lỗi đã sửa trong `src/game/Game.ts`

1. Thể lực dồn sang trận sau. `Stamina.reset()` không được gọi ở đâu trong `src`. Tiêu 60 rồi vào trận mới chỉ còn 49–66, tùy đã hồi bao lâu.
2. Phím bấm ngoài sân bị giữ lại đến khi vào trận. Bấm Q ở menu hoặc màn kết quả rồi vào trận: nhân vật tự nhoài, mất 35 thể lực.

`enter()` đưa thể lực hai bên về đầy, `show('play')` xóa phím đang chờ. `carryover.txt` tách riêng từng lỗi, trước và sau khi sửa. Phím đang giữ lúc vào sân hoặc bấm Tiếp tục phải bấm lại. Chưa có unit test cho hai lỗi này.

## Tài liệu

Trước khi sửa:

- README thiếu E, Space + E, T / R / B và phím 1–5.
- `design/game-brief.md` thiếu E, ghi Q là "lunge or dive" trong khi người chơi luôn nhoài, và ghi camera "free mouse rotation" trong khi chuột dời điểm ngắm.
- Màn Điều khiển trong game khớp với mã.

## Chơi tay

Người dùng báo ngày 2026-12-22: đã chơi xong ba trận, đạt. Hướng dẫn đưa ra là ba mức Dễ, Vừa, Khó, 11 điểm, từ menu tới kết quả, trên bản dev trong Chrome. Không có tỷ số hay ảnh chụp kèm theo.

## Giới hạn

- Cú giao đầu mỗi trận bấm bằng chuột qua trình duyệt. Phần còn lại do autoplayer dev chơi, không ép điểm. Phần chơi tay ghi ở mục dưới.
- Bộ ảnh A01 không có ảnh tư thế, nên mốc so sánh là bản commit `2fcbbb9` và ảnh B04-02 đã duyệt.

## Chạy lại

`PLAYWRIGHT_CORE=<đường dẫn playwright-core/index.mjs> node production/qa/evidence/A06/2026-12-22/<matches|practice|poses|carryover>.mjs`

## Đính chính trong ngày, khi làm C05

Lần đo A06-02 chỉ kiểm máy bắn cấp đúng loại cầu và đúng nhịp, không kiểm cầu có qua lưới. Đo lại 200 quả bài Bỏ nhỏ ở các đích trong tầm cấp cầu: bản lúc nghiệm thu chạm lưới 200/200 và không quả nào sang phần sân người tập. Đã sửa ở `src/training/Feeder.ts`: chạm lưới 0/200, cả 200 quả sang sân. `tests/Feeder.test.ts` có ca giữ lại lỗi này. Người dùng chưa chơi tay lại bài này sau khi sửa.

# B08 · Nghiệm thu bản desktop, 2026-12-24

Chrome 158 chạy ẩn trên Linux, Intel UHD 730, 1280×720. Bản dev của Vite. **Chưa chạy trên Edge** (máy này không cài), nên B08-01 chưa đủ điều kiện đóng.

| Ca | Chrome | Edge |
|---|---|---|
| B08-01 · 12 cặp nhân vật × sân | Đạt 12/12 | Chưa chạy |
| B08-02 · Thiếu tài nguyên | Đạt với Bona. Phần sân không áp dụng, xem dưới | — |
| B08-03 · Giữ bộ đồ khi đổi người | Đạt | — |

## Lỗi tìm thấy và đã sửa

- **Trang bị chỉ hiện trên Kai.** Jerry, Bona, Mai luôn mặc đồ mặc định, cả ở sảnh lẫn trong sân. `matrix-truoc-khi-sua.json` ghi 5 ô sai (mọi ô mặc bộ B mà không phải Kai), `recover-truoc-khi-sua.json` ghi B08-03 không đạt. Bốn mẫu dùng chung thân nên chỉ cần bỏ điều kiện "là Kai". Có kiểm thử trong `tests/CharacterAsset.test.ts`.
- **Chạm đúp nút Vào sân bị đưa về sảnh** (thấy khi chụp lại B03). Lần chạm thứ hai rơi trúng nút Về menu của màn tải. Nút này nay bỏ qua lần bấm thứ hai của một cú bấm đúp.

## Cách đo

- `matrix.mjs`: chọn đồ, người, sân bằng giao diện thật; giao bằng chuột, chạy biên bằng A/D/S, nhảy đập bằng Space + E. Kịch bản điều khiển nhịp mô phỏng, máy chơi tự động đánh pha trả cầu, và script đặt cầu bổng cho cú đập. Điểm được đặt 10–6 rồi luật của game tự tính điểm cuối.
- Mỗi ô kiểm sân, người, đồ đo trên mẫu 3D, cảnh nền có chắn người hay cầu không ở 5 vị trí, và cấu hình sau Đấu lại.
- `recover.mjs`: B08-02 và B08-03. Dòng `arena` trong bản trước khi sửa không đạt do kịch bản tính cả ảnh nền sảnh, không phải lỗi game.
- Ảnh từng ô: `<nhân vật>-<sân>.jpg`, thêm `-bien`, `-dap`, `-dau-lai`. Xem nhanh bằng `bang-*.jpg`.

## Giới hạn

- Sân dựng bằng mã nên không có tệp bắt buộc nào để thiếu. Đã chặn mọi tệp mang tên Professional Arena: trận vẫn mở đúng sân, chỉ mất ảnh xem trước.
- Chỉ kiểm cảnh nền che ở vị trí đã ghi, không quét mọi góc máy.

## Chạy lại

Từ gốc repo, Node ≥ 22.12, đặt `PLAYWRIGHT_CORE`. Trên Linux thêm `CHROME_ARGS='--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist'`. Với Edge đặt `CHANNEL=msedge` và `REPORT=matrix-edge.json`; ảnh của lần chạy mới sẽ ghi đè ảnh cũ. Chạy riêng từng kịch bản: máy bận quá thì bước mở trang bị quá giờ.

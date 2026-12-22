# C02 · HUD và thao tác cảm ứng · 2026-12-22

Mọi kết quả ở đây là Chrome headless **giả lập điện thoại** (cảm ứng qua CDP, vùng khuyết giả lập) và Chrome PC 1280×720. Chưa có máy thật nào được thử.

| Tệp | Kiểm tra |
|---|---|
| `phone.mjs thao-tac` → `thao-tac.json` | C02-01 hai ngón, hủy rồi nhấc muộn; C02-02 xoay dọc, sự kiện đổi hướng, mất tiêu điểm; C02-04 năm bài, tắt tự bắn, bắn tay, đặt lại |
| `phone.mjs cai-dat` → `cai-dat.json` | C02-03 tay trái, cỡ nút, vị trí, độ nhạy, hỗ trợ tập; tải lại trang; khôi phục mặc định |
| `doubles.mjs` → `doubles.json` | Trận đôi: 24 tổ hợp (3 màn, 2 tay, 4 bố trí), nút gọi đồng đội không chồng lên nút chạm, điểm, thông báo hay tạm dừng |
| `match.mjs` → `match.json` | C02-04 giao bằng chạm, kết quả, về sảnh; C02-05 phím và chuột trên PC; trang thử cảm ứng |

Giới hạn:
- Trong trận 11 điểm chỉ có cú giao đầu là chạm tay; phần còn lại do hai bot đánh bằng công cụ dev. Người chơi chưa đánh trọn trận bằng cảm ứng.
- "Về nền" mới thử bằng sự kiện mất tiêu điểm, chưa chuyển ứng dụng thật.
- C02-05 chưa thử Edge.
- Trang thử cảm ứng báo một lỗi 404 trong console; chưa truy ra tệp nào, có thể là favicon.

Chạy lại từ gốc repo: `PLAYWRIGHT_CORE=<playwright-core/index.mjs> node production/qa/evidence/C02/2026-12-22/<tệp>`.

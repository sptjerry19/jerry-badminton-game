# Góc nhìn từ trên cao · 2027-01-01

Thiết kế: `docs/superpowers/specs/2027-01-01-high-camera-design.md`. Chạy lại: `node kiem-tra.mjs <playwright-core/index.mjs> [phone,pc,courts,far]`, lần chạy đủ mất 2 phút 9 giây trên máy đang bận. `kiem-tra.json` là số liệu lần chạy đủ lúc 03:27; phần điện thoại bị một lần chạy lỗi sau đó ghi đè (Chrome trên máy treo cả với trang trống) nên được chép lại từ nhật ký.

| Kiểm tra | Kết quả |
|---|---|
| Nút trên HUD và phím V đổi góc, tải lại trang vẫn nhớ | Đạt |
| Kéo nút Đánh, Đập, Cứu cầu bằng cảm ứng của Chrome | Cả ba dời điểm rơi; Cứu cầu nhoài ngay khi nhấn |
| WASD khi đang ngắm lệch phải | Góc cao đi thẳng; góc sau lưng vẫn theo hướng ngắm như cũ |
| 8 sân, cả hai phía lưới | Không có gì che sân (`san-*`, `phia-xa-*`) |
| Cứu cầu online, máy chủ mô phỏng trong test | Cầu rơi chỗ ngắm lúc chạm (`tests/online/serverSaveAim.test.ts`) |

**Chưa kiểm tra:** điện thoại thật, tốc độ khung hình trên máy yếu, nút Y trên tay cầm thật.

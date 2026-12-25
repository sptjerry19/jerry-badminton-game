# T0 · Khu online · 24/12/2026

Đo trên Chrome headless, máy Linux có GPU, 1280×720 và giả lập cảm ứng 844×390. Máy chủ trận là bản build thật; API Jbam là bản giả. **Chưa thử trên điện thoại thật, qua nginx hay với API Jbam thật.**

| Tệp | Nội dung |
|---|---|
| `ho-so-1280x720.jpg` | Hồ sơ online sau khi đăng nhập. |
| `tam-muc-844x390.jpg` | Tám mục trên màn hình thấp. Bảy mục sau là giả, do script thêm vào để thử chỗ. |
| `mat-may-chu-*.jpg` | Lời báo và nút "Thử lại" khi máy chủ trận ngừng. |
| `hub.mjs` | Mọi phép kiểm; in kết quả từng dòng, dừng với mã 1 nếu có dòng hỏng. |

## Kết quả

Mọi phép kiểm đạt ở cả hai kích thước.

- **Đăng nhập**: chưa đăng nhập thì chỉ thấy lời mời; đăng nhập xong vào thẳng hồ sơ; đăng xuất thì hồ sơ biến mất.
- **Các mục**: nút cao ít nhất 44 px, không cắt chữ. Tab và Enter tới được mọi mục. Trả lời đến muộn của mục đã rời không chen vào mục mới.
- **Tiêu điểm**: khi nút đang giữ tiêu điểm biến mất (mục tự mở mục khác, đăng xuất), tiêu điểm về tên khu và Escape vẫn đưa về sảnh.
- **Rời khu**: qua "Hồ sơ khách trên máy này" rồi quay lại, ngăn bạn bè ở sảnh vẫn mở được.
- **Vẽ hình**: khi khu đang mở, sân phía sau không được vẽ.
- **Máy chủ ngừng**: báo rõ; chạy lại thì "Thử lại" vào được.
- **Lịch sử đấu**: dòng đơn kiểu cũ và dòng đôi hiện đúng tên, tỷ số và lý do.
- **Khởi động**: `OPERATOR_IDS` sai thì máy chủ dừng và nói tên biến.

## Giới hạn

- Lịch sử đơn và đôi ở đây là dữ liệu thử ghi sẵn.
- Chưa xem khu ở màn hình dọc.

## Chạy lại

Từ gốc repo, cần `PLAYWRIGHT_CORE` trỏ tới `playwright-core/index.mjs`:

```bash
npm run build:server
PLAYWRIGHT_CORE=... node production/qa/evidence/T0-hub/2026-12-24/hub.mjs
```

`PORT` và `CHROME_ARGS` là tùy chọn, như README của G02. Script dùng thêm cổng 5881 và 5882.

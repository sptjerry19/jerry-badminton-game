# G02 · Xem lại và highlight · 24/12/2026

Đo trên Chrome headless, máy Linux có GPU, 1280×720 và giả lập cảm ứng 844×390. Máy chủ trận là bản build thật; API Jbam là bản giả. **Chưa thử trên điện thoại thật, qua nginx hay với API Jbam thật.**

| Tệp | Nội dung |
|---|---|
| `goc-1…4-*.jpg` | Cùng một thời điểm ở pha 3 của trận đôi H, nhìn từ bốn góc. |
| `may-don.jpg`, `may-doi.jpg` | Xem lại trận vừa đấu với máy, từ màn kết quả. |
| `lich-su-*.jpg` | Nút "Xem lại" trong lịch sử online. |
| `het-han-*.jpg`, `khong-tuong-thich-*.jpg`, `thieu-du-lieu-*.jpg` | Ba lời báo khi không phát được. |
| `g02.json`, `g02.mjs` | Kết quả từng phép kiểm và cách chạy lại. |

## Kết quả

- **G02-01**: trận đơn 21–19 và đôi 15–14 mở lại đúng tỷ số và người giao ở từng pha, cả lần hai. Xem lại trận với máy không ghi kết quả hay tiến trình.
- **G02-02**: nhảy đúng pha 3 (17 chạm) và pha 7 (B2 đập 210 km/h). Bốn góc máy không làm đổi thời điểm, điểm hay vị trí cầu. Đã xem tám sân ở cả bốn góc; góc "Bên hông" sau khi chỉnh lần cuối chỉ xem lại trên bốn sân.
- **G02-03**: trước hạn người chơi nhận được bản ghi; người ngoài nhận 404 giống như trận không tồn tại; đúng hạn là 410, không kèm dữ liệu. Chuỗi `QA-PRIVATE-712` không có trong bản ghi: bộ ghi chỉ nghe sự kiện của trận.
- **G02-04**: bản khác phiên bản hoặc thiếu đoạn bị từ chối, tệp gốc không đổi, sau đó vẫn mở được bản hợp lệ.

## Cách hoạt động

- Bản ghi giữ vị trí thật 20 lần mỗi giây và mọi sự kiện, không tính lại trận, nên kết quả không lệch giữa các trình duyệt.
- Trận online: máy chủ lưu một tệp nén mỗi trận trong `MATCH_REPLAY_DIR`, giữ 14 ngày, tối đa 1000 tệp (cũ nhất bị xóa trước). Không đặt biến này thì không có bản ghi online.
- Trận với máy: chỉ giữ trong bộ nhớ, mất khi vào trận mới hoặc về sảnh.

## Giới hạn

- Chưa có trận đôi online (E04, E05), nên bản ghi đôi mới có ở trận với máy. Trận D và H của lịch sử ở đây là dữ liệu thử.
- Bản ghi online dùng trang phục mặc định vì máy chủ chưa biết trang phục (F04).
- Giới hạn 1000 tệp là chung cho mọi tài khoản.

## Chạy lại

Từ gốc repo, cần `PLAYWRIGHT_CORE` trỏ tới `playwright-core/index.mjs`:

```bash
npm run build:server
```

```bash
PORT=5711 CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" node production/qa/evidence/G02/2026-12-24/g02.mjs
```

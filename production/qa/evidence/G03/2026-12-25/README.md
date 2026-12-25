# G03 · Đối chiếu G03-01, 02, 03, 05 với đặc tả · 25/12/2026

Đo trên Chrome headless, máy Linux: trang 1280×720 và trang giả lập cảm ứng 844×390, tài khoản giả. Máy chủ trận là bản build thật với tệp SQLite thật (mỗi ca một tệp trống); giao diện chạy từ mã nguồn qua Vite; API Jbam là bản giả. **Chưa thử trên điện thoại thật, qua nginx hay với API Jbam thật.**

| Ca | Kết quả | Ảnh |
|---|---|---|
| G03-01 | Đạt | `01-xin-vao-844x390.jpg`, `01-duyet-1280x720.jpg` |
| G03-02 | Đạt | `02-chu-moi-844x390.jpg` |
| G03-03 | Đạt (B và C mỗi người hai phiên đang mở) | `03-C-bi-loai-1280x720.jpg` |
| G03-05 | Đạt | `05-hoi-lai-1280x720.jpg`, `05-B-tai-lai-844x390.jpg` |

Mỗi ca cũng có một kiểm thử mang mã ca trong `tests/online/serverClubs.test.ts` (01, 02, 05) và `serverChannels.test.ts` (03). Không thấy chỗ nào máy chủ làm khác đặc tả. G03-04 không thuộc lần đo này.

## Giới hạn

- "Lời mời" hiện có là yêu cầu xin vào và lời mời giao hữu; chưa có lời mời một người vào câu lạc bộ.
- "Đăng nhập lại" là trang mới với phiên đăng nhập mới của Jbam giả.
- Danh sách thành viên của chủ không tự đổi khi có người tự rời; kịch bản bấm "Làm mới".
- Kênh đang mở hỏi máy chủ vài giây một lần, nên việc đóng kênh chậm tối đa khoảng đó; tin mới thì máy chủ không trả cho người đã đi.

## Chạy lại

Từ gốc repo, cần `PLAYWRIGHT_CORE` trỏ tới `playwright-core/index.mjs`:

```bash
npm run build:server
```

```bash
PORT=5831 CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" node production/qa/evidence/G03/2026-12-25/g03.mjs
```

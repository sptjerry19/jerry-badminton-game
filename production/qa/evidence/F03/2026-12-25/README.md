# F03-04 · Phiên Học viện có máy chủ ghi nhận · 25/12/2026

Đo trên Chrome headless, máy Linux có GPU, 1280×720. Máy chủ trận là bản build thật với cơ sở dữ liệu thật trong thư mục tạm và `ACADEMY_BOARD=on` (mặc định là tắt), API Jbam là bản giả, client chạy từ máy chủ phát triển của Vite. Mười lượt bài 6 chạy trong game thật, vòng lặp được đẩy nhanh và người chơi không đánh lượt nào, nên kết quả là 0/10. **Chưa thử trên điện thoại thật, mạng thật hay với API Jbam thật.**

| Phép kiểm | Kết quả |
|---|---|
| Khách học đủ 10 lượt: có kết quả riêng, không gọi máy chủ | Đạt |
| Thành viên: mở một phiên; câu trả lời đầu bị mất thì gửi lại đúng mã phiên | Đạt |
| Bảng có đúng một dòng của người đó | Đạt (`bang-bai-hoc-1280x720.jpg`) |

Phiên 8/10, kỷ lục riêng 10/10 không lên bảng và các lần từ chối do `tests/online/clientAcademy.test.ts` kiểm.

Chạy lại từ gốc repo, khoảng một phút:

```sh
npm run build:server
PORT=5841 PLAYWRIGHT_CORE=<playwright-core/index.mjs> \
CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" \
node production/qa/evidence/F03/2026-12-25/f03-04.mjs
```

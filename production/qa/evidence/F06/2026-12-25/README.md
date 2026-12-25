# F06 · Vận hành mùa giải và nối vào máy chủ · 25/12/2026

Đo trên Chrome headless, máy Linux có GPU, ở 1280×720 và 844×390 (giả lập cảm ứng). Máy chủ trận là bản build thật với cơ sở dữ liệu thật trong thư mục tạm, API Jbam là bản giả, client chạy từ máy chủ phát triển của Vite. Trận xếp hạng và số liệu trên màn được đặt sẵn vào cơ sở dữ liệu; riêng mẫu khung hình đến từ một trận online thật giữa hai trang. **Chưa thử trên điện thoại thật, mạng thật, qua nginx hay với API Jbam thật.** Jbam chưa có API nhận quà (`docs/jbam-gifts-api.md` mới là đề xuất).

| Tệp | Nội dung |
|---|---|
| `van-hanh-1280x720.jpg`, `van-hanh-844x390.jpg` | Mục "Vận hành", chỉ người vận hành thấy. |
| `chot-mua-hoi-1280x720.jpg`, `chot-mua-hoi-844x390.jpg` | Câu hỏi trước khi chốt mùa, tiêu điểm ở "Hủy". |
| `mua-giai-1280x720.jpg`, `mua-giai-844x390.jpg` | Sau khi chốt: phần thưởng đã ghi để chuyển cho Jbam, số quà đang chờ vì đang tắt gửi. |
| `so-lieu-1280x720.jpg` | Số liệu, trung vị thời gian chờ và khung hình. |
| `f06.json`, `f06.mjs` | Kết quả từng phép kiểm và cách chạy lại. |

## Kết quả tự động

| Ca | Tệp test | Kết quả |
|---|---|---|
| F06-01, F06-02 | `serverSeasons.test.ts`, `serverGiftReporter.test.ts` | Đạt. |
| F06-03 · khôi phục | `serverBackup.test.ts` | Đạt với 6 người, 8 trận, 16 biến động, 6 phần thưởng. Ví là của Jbam nên chỉ đối chiếu được số xu đã ghi. |
| F06-04 · tạm khóa rank | `serverSeasons.test.ts` | Đạt: cặp đơn và đội đôi đang chờ được báo, đấu thường vẫn xong, mở lại không xếp lại ai. |
| F06-05 · số liệu | `serverMetrics.test.ts` | Đạt. Thời gian chờ do `server/Lobby.ts` ghi khi ghép xong trận; `serverQueues.test.ts` kiểm dòng này trên hàng đợi thật. |

## Giới hạn

- Mẫu khung hình (20 FPS) đo trên Chrome headless chạy nhiều trang, không nói gì về hiệu năng thật.
- Trận đôi bị bỏ giữa chừng và trận xếp hạng chưa được thử gửi mẫu khung hình trong Chrome.

## Chạy lại

Từ gốc repo. `SERVER_DIR` là thư mục có `main.js` và `athlete.glb`. Mất khoảng một phút.

```sh
npx vite build --config vite.server.config.ts --outDir /tmp/f06-server
SERVER_DIR=/tmp/f06-server PORT=5741 PLAYWRIGHT_CORE=<playwright-core/index.mjs> \
CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" \
node production/qa/evidence/F06/2026-12-25/f06.mjs
```

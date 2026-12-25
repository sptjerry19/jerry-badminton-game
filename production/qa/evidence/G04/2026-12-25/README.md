# G04 và G03-04 · Màn giải đấu và giao hữu câu lạc bộ · 25/12/2026

Đo trên Chrome headless với tài khoản giả (tên 24 ký tự), máy Linux có GPU: 1280×720 và giả lập cảm ứng 844×390. Máy chủ trận là bản build thật với cơ sở dữ liệu thật trong thư mục tạm, API Jbam là bản giả, client chạy từ máy chủ phát triển của Vite. Đồng hồ máy chủ được đẩy tới từng 6 phút để qua hạn đăng ký, điểm danh và khiếu nại. Hai trận (một của giải, một giao hữu) do `AutoPlayer` đánh tới hết 11 điểm. **Chưa thử trên điện thoại thật, mạng thật, qua nginx hay với API Jbam thật.**

| Tệp | Nội dung |
|---|---|
| `xep-hat-giong-1280x720.jpg` | Người tổ chức xếp hạt giống 16 suất bằng ▲ ▼, chỉ dùng phím. |
| `nhanh-16-844x390.jpg` | Nhánh đấu theo từng vòng. |
| `diem-danh-844x390.jpg` | Điểm danh với giờ còn lại. |
| `phong-giai-844x390.jpg` | Phòng của trận giải, vào bằng nút "Vào phòng". |
| `khieu-nai-1280x720.jpg` | Khiếu nại và ô quyết định của ban tổ chức. |
| `vo-dich-1280x720.jpg` | Kết quả, "thắng do đối thủ vắng" không có tỷ số, nhà vô địch, thưởng ghi lại chờ Jbam. |
| `huy-hieu.jpg` | Huy hiệu vô địch trong "Hồ sơ online". |
| `nhan-loi-844x390.jpg`, `giao-huu-1280x720.jpg`, `bang-giao-huu-844x390.jpg` | Nhận lời giao hữu, trận đã hẹn, bảng mùa và kết quả. |
| `danh-sach-844x390.jpg` | Danh sách giải nhiều trang. |
| `g04.json`, `g04.mjs` | Kết quả từng phép kiểm và cách chạy lại. |

## Kết quả

Mọi phép kiểm trong `g04.json` đạt. Luật của máy chủ do `tests/online/serverTournaments.test.ts` và `serverFriendlies.test.ts` kiểm; phần tính trên màn hình do `tests/online/clientTournaments.test.ts`.

| Ca | Trong Chrome |
|---|---|
| G04-01 · đăng ký cá nhân và đại diện CLB | Đăng ký, rút, đại diện đăng ký và đổi người, đôi với người cùng CLB. Lời "đã khóa" chỉ kiểm tự động. |
| G04-02 · nhánh 6 người | Không thử trong Chrome (đã thử nhánh 4 và 16); suất miễn chỉ kiểm tự động. |
| G04-03 · giải đôi 8 cặp | Không chạy trong Chrome. |
| G04-04 · điểm danh, vắng | Đạt. Điểm danh trễ bằng nút chỉ kiểm tự động. |
| G04-05 · tạm giữ khi tranh chấp | Khiếu nại và quyết định ở chung kết; dòng "tạm giữ" của trận kế tiếp không chụp. |
| G04-06 · vô địch, thưởng | Công bố một nhà vô địch đơn, hồ sơ có đúng một huy hiệu; cấp một lần chỉ kiểm tự động. |
| G03-04 · giao hữu | Mời, nhận, đánh, hai bên cùng kết quả (đánh đơn; đôi chỉ kiểm tự động), hủy lời mời. |

## Giới hạn

- Thưởng xu chỉ được ghi lại; chưa có gì vào ví Jbam.

## Chạy lại

Từ gốc repo. `SERVER_DIR` là thư mục có `main.js` và `athlete.glb`; `SHOTS` (không bắt buộc) nhận ảnh chụp lúc lỗi. Mất khoảng tám phút.

```sh
npx vite build --config vite.server.config.ts --outDir /tmp/g04-server
SERVER_DIR=/tmp/g04-server PORT=5761 PLAYWRIGHT_CORE=<playwright-core/index.mjs> \
CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" \
node production/qa/evidence/G04/2026-12-25/g04.mjs
```

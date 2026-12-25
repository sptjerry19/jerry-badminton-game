# F02 · Hàng chờ đánh đôi và xếp hạng, tổ đội hai người · 25/12/2026

Đo trên một Chrome headless với bốn trang (bốn tài khoản giả), máy Linux có GPU: 1280×720, giả lập cảm ứng 844×390 và hai trang 960×540. Máy chủ trận là bản build thật với cơ sở dữ liệu thật trong thư mục tạm, API Jbam là bản giả, client chạy từ máy chủ phát triển của Vite. Trong trận, nhân vật do `AutoPlayer` điều khiển qua đúng đường gửi lệnh của người chơi. **Chưa thử trên điện thoại thật, mạng thật, qua nginx hay với API Jbam thật.**

| Tệp | Nội dung |
|---|---|
| `menu-1280x720.jpg`, `menu-844x390.jpg` | "Chơi ngay": chọn đấu thường hay xếp hạng, đánh đơn hay đánh đôi. |
| `phong-doi-chu-1280x720.jpg`, `phong-doi-chu-844x390.jpg` | Phòng của tổ đội nhìn từ chủ phòng: tìm được khi người kia đã sẵn sàng, ở cả hai cỡ màn. |
| `tim-tran-1280x720.jpg`, `tim-tran-844x390.jpg` | Đang tìm: tên hàng, thời gian đã chờ, nút hủy, ở cả hai máy của tổ đội. |
| `nhan-tran-1280x720.jpg`, `nhan-tran-844x390.jpg` | Lời mời vào trận khi một trong bốn người đã nhận. |
| `f02.json`, `f02.mjs` | Kết quả từng phép kiểm và cách chạy lại. |

## Kết quả

"Tự động" là `tests/online/serverQueues.test.ts`: máy chủ, phiên và client thật, đồng hồ và mạng giả lập, không có hình.

| Ca | Tự động | Trong Chrome |
|---|---|---|
| F02-01 · tách hàng, ping, mở rộng điểm | Đạt, với đúng số liệu của ca (giới hạn 100 ms, chênh 50 rồi 100). A gặp C từ giây 20, một lần; B và D vẫn chờ. | Không thử: ping trong máy gần 0. |
| F02-02 · tổ đội và người lẻ | Đạt, cả đấu thường và xếp hạng. | Đạt với đấu thường: ba người thì chờ, đủ bốn thì Ánh và Bình cùng đội. |
| F02-03 · phiên bản và luật chung | Đạt. | Hai máy cùng luật 21 điểm, Jerry Outdoor, hỗ trợ ngắm thường trước giao cầu. Chưa mở bản client cũ trong Chrome. |
| F02-04 · chủ ghế, lượt giao, nhịp đánh | Đạt, trận đơn và trận đôi. | Không thử: ca này gửi lệnh thô thẳng vào trận. |

Cũng trong Chrome:

- `RANKED=off`: "Xếp hạng · chưa mở" và không chọn được; gửi thẳng yêu cầu thì máy chủ từ chối, người chơi đọc được vì sao.
- Xếp hạng đơn đánh tới hết 21 điểm; cơ sở dữ liệu có đúng một biến động cho mỗi người. Màn kết quả có "Tìm trận mới", không có "Đấu lại".
- Một trận đơn đấu thường vẫn như trước, có "Đấu lại".
- Phòng đang tìm từ chối người thứ ba. Một người hủy thì cả hai về phòng và biết ai đã hủy.
- Một người rời trận đôi thì ai cũng về sảnh và đọc được kết quả của đội mình. Sảnh online mời tìm tiếp đúng hàng vừa chơi.
- Trận xếp hạng đã xong, một người bấm "Tìm trận mới" trước: người kia vẫn đọc được tỷ số và thắng thua. Với trận đôi đã xong thì chỉ thử tự động.
- Chủ phòng trên màn 844×390: hai nút tìm và "Rời phòng" nằm trong tầm mắt mà không phải cuộn. Dòng nhắc phía trên vẫn phải cuộn mới thấy.
- `RANKED=on` nhưng mùa đã quá ngày kết thúc: máy chủ báo xếp hạng đóng.
- Bàn phím: Tab tới được "Tìm đối thủ", thấy viền, Enter chạy. Trang 844×390 dùng chạm.

## Giới hạn

- Chưa đánh trận đôi xếp hạng nào tới hết trong Chrome; phần tự động có ghép và luật của nó.
- Nút trong hộp "Chơi ngay" cao 40–42 px, có từ trước (`arena.css`), nên phép kiểm chỉ đòi 40 px ở đó và 43 px ở các màn online.

## Chạy lại

Từ gốc repo. `SERVER_DIR` là thư mục có `main.js` và `athlete.glb`; bỏ trống thì dùng `dist-server`. `SHOTS` (không bắt buộc) là thư mục cho các ảnh chỉ để xem. Mất khoảng năm phút.

```sh
npx vite build --config vite.server.config.ts --outDir /tmp/f02-server
SERVER_DIR=/tmp/f02-server PORT=5741 PLAYWRIGHT_CORE=<playwright-core/index.mjs> \
CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" \
node production/qa/evidence/F02/2026-12-25/f02.mjs
```

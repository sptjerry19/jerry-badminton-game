# Máy chủ trận online

Một tiến trình quản lý (`main.ts`) mở cổng duy nhất, tạo phòng và chia phòng cho nhiều tiến trình trận (`worker.ts`).
Mỗi trận nằm trọn trong một tiến trình. Kết nối WebSocket được chuyển hẳn sang tiến trình đó, nên tiến trình quản lý không chuyển tiếp gói tin.

## Chạy thử

Cần Node 22. Mở hai cửa sổ lệnh tại thư mục gốc:

- `npm run server`
- `npm run dev`

Mở `http://localhost:5181/prototypes/match-server/d03.html`, rồi mở liên kết phòng hiện trên trang ở cửa sổ hoặc máy thứ hai.
Đặt hai cửa sổ cạnh nhau, vì tab bị che sẽ chạy chậm. Thêm `?auto=1` (hoặc `&auto=1`) để cửa sổ đó tự chơi.
Muốn máy khác trong mạng LAN vào được, chạy `npm run dev -- --host` và dùng địa chỉ LAN của máy chủ.

## Mất kết nối

- Trận vẫn chạy khi một người mất mạng. Ghế được giữ 30 giây kể từ gói tin cuối, và đối thủ thấy thông báo.
- `RoomLink` tự nối lại. Tải lại trang cũng về đúng ghế nếu trang giữ vé (trang thử lưu trong `sessionStorage`). Mỗi lần nối lại, máy chủ gửi `start` và phía chơi phải tạo `NetClient` mới.
- Vé ghế thứ hai chỉ cấp một lần cho mỗi phòng. Ai giữ vé thì chiếm được ghế, nên chỉ chia sẻ mã phòng.

| `why` | Khi nào | Người thua |
|---|---|---|
| `finished` | Đã chốt điểm cuối | Theo tỷ số |
| `left` | Chủ động rời | Người rời (`by`) |
| `away` | Vắng quá 30 giây khi đối thủ vẫn còn | Người vắng (`by`) |
| `expired` | Phòng không đủ người, cả hai cùng mất mạng, hoặc trận quá 45 phút | Không ai |
| `server` | Lỗi trận hoặc tắt máy chủ | Không ai |

Nếu cả tiến trình trận sập, phòng mất hẳn và phía chơi nhận `gone`.

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | 8080 | Cổng duy nhất |
| `HOST` | 127.0.0.1 | Giữ nguyên khi đứng sau proxy hoặc tunnel |
| `MATCH_WORKERS` | nửa số luồng trừ 1, từ 1 đến 4 | Số tiến trình trận |
| `ROOMS_PER_WORKER` | 40 | Số phòng tối đa mỗi tiến trình |

Các giới hạn khác nằm trong `serverConfig.ts`. Không đặt số tiến trình bằng số luồng: các trận dùng chung bộ nhớ đệm của CPU, trên máy 4 nhân 8 luồng thì 4 tiến trình không mô phỏng được nhiều hơn 2.
Dòng log `"overloaded":true` nghĩa là máy không theo kịp, hãy giảm `ROOMS_PER_WORKER`. Xem số phòng tại `/api/status`.

## Đưa lên laptop

1. `npm ci && npm run build:server`, rồi chép `build/server` sang laptop. Thư mục này chỉ cần Node 22, không cần `node_modules`.
2. Chạy `node main.js` bằng systemd hoặc công cụ tương tự để tự bật lại.
3. Đặt Caddy, Nginx hoặc Cloudflare Tunnel phía trước để có HTTPS, trỏ `/api` và `/match` về cổng 8080. Proxy phải ghi IP người chơi vào `X-Forwarded-For`, nếu không mọi người dùng chung một giới hạn 60 yêu cầu/phút.

Tắt bằng Ctrl+C hoặc SIGTERM sẽ kết thúc mọi trận đang chơi với lý do `server`.

## Chưa có

- Lưu lịch sử trận: kết quả hiện chỉ nằm trong log, mỗi trận một dòng `closed`.
- Tài khoản, ghép trận tự động, lưu kết quả, đánh đôi online.
- Giao diện 3D của game chưa nối vào. Dùng `src/net/RoomLink.ts` khi nối.

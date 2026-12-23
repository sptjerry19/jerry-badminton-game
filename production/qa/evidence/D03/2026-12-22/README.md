# D03 · Trận 1vs1 qua máy chủ, chạy tại máy (2026-12-22)

## Chơi thử

Tại thư mục gốc của dự án, dùng Node 22:

```
node prototypes/match-server/d03-server.mjs
```

1. Lệnh in ra một địa chỉ `http://127.0.0.1:5194/...?token=...`. Mở địa chỉ đó trong **hai cửa sổ riêng**, đặt cạnh nhau (tab bị che sẽ chạy chậm). Cửa sổ đầu là A, cửa sổ sau là B.
2. WASD di chuyển, chuột ngắm. Chuột trái để giao hoặc đánh cao, chuột phải đánh thấp, Esc mở menu.
3. Ô "Mạng giả lập" đổi độ trễ ngay trong trận, riêng cho từng cửa sổ.
4. Thêm `&auto=1` vào địa chỉ để cửa sổ đó tự chơi.
5. Đấu lại: tải lại cả hai trang. Dừng máy chủ bằng Ctrl+C.

Đổi cổng: `D03_PORT=5195`. Cố định hạt ngẫu nhiên: `D03_SEED=42`.

## Bằng chứng

- `metrics-virtual.jsonl`: ba trận 11 điểm trên đồng hồ ảo của D03-01, 02, 03. Lệnh: `npx vitest run tests/acceptance/OnlineSync.test.ts`.
- `browser.json` và ảnh: hai trang Chrome thật, khoảng 37 giây tự chơi ở RTT 100 ms, rồi thử menu, rời trận, phím và chuột. Chưa chạy trọn trận 11 điểm trong trình duyệt.

| Ca | Tỷ số | Sửa vị trí A / B | Cỡ sửa p95 A / B | Lệnh được xác nhận p95 | Lên / xuống mỗi người |
|---|---|---|---|---|---|
| D03-01 | 11–6 | 288 / 295 | 11 / 10 cm | 108 ms | 3,9 / 10,5 KB/s |
| D03-02 | 11–5 | 216 / 212 | 48 / 20 cm | 175 ms | 5,7 / 10,4 KB/s |
| D03-03 | 11–13 | 213 / 220 | 53 / 36 cm | 283 ms | 8,1 / 10,6 KB/s |

D03-02 và 03 còn thêm lặp gói và đảo thứ tự, cùng tỷ lệ với mất gói. Di chuyển của mình hiện ngay, không chờ xác nhận.

## Giới hạn

- Chưa đoán cú vung vợt ở máy khách: người chơi bị chỉnh vị trí khi vung lúc đang chạy, và cầu chỉ đổi hướng khi máy chủ báo.
- Phím E và vòng hỗ trợ đỡ cầu chỉ có ở phía A, vì `SwingSystem` giới hạn cho phía gần. Trận chưa công bằng cho đến khi sửa chỗ đó. **Đã sửa ngày 2026-12-23**, xem `../2026-12-23/README.md`.
- Mạng giả lập nằm trên WebSocket cục bộ, chưa thử mạng thật. Trang thử vẽ 2D, chỉ dùng khách, chưa nối tài khoản, chưa kết nối lại (D06).

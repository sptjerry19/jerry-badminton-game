# D03 · Đồng bộ trên máy chủ hiện tại

Đo lại trên `server/` đang dùng, thay cho bằng chứng cũ của máy chủ nhiều tiến trình (e5dcd97). Bài thử nối `Lobby`, `MatchRoom` và hai `OnlineSession` thật bằng một đồng hồ ảo. Người chơi là bot, hạt trận 42. Riêng D03-03 dùng hạt bot 17, vì hạt 42 không tạo ra pha chạm lưới mà đề bài yêu cầu.

| Trường hợp | Kiểu mạng | Tỷ số | Số lần sửa vị trí (A / B) | p95 độ trễ nhập (A / B) | p95 độ lệch khi sửa |
|---|---|---|---|---|---|
| D03-01 | gói rời | 11–9 | 194 / 228 | 108 / 108 ms | 0,12 / 0,13 m |
| D03-02 | gói rời | 10–12 | 177 / 189 | 175 / 175 ms | 0,26 / 0,28 m |
| D03-03 | gói rời | 13–11 | 108 / 126 | 283 / 275 ms | 0,62 / 0,51 m |
| D03-02 | WebSocket | 5–11 | 146 / 153 | 208 / 183 ms | 0,36 / 0,25 m |
| D03-03 | WebSocket | 11–9 | 108 / 140 | 400 / 400 ms | 0,55 / 0,59 m |

"Gói rời" cho phép mất, lặp và đảo gói như đề bài. "WebSocket" giống kết nối thật hơn: gói mất làm mọi gói sau phải chờ. Độ trễ nhập là thời gian từ lúc tạo lệnh tới lúc máy khách nhận xác nhận của máy chủ; nhân vật của mình vẫn di chuyển ngay nhờ dự đoán. Số liệu đầy đủ nằm trong `metrics.jsonl`.

Trong cả năm trận, hai máy và máy chủ trùng mã trận, điểm, người giao và người thắng; không pha nào được cộng hai lần. D03-04, 05, 06 cũng đạt.

## Chạy lại

`npx vitest run --maxWorkers=3 --disableConsoleIntercept=true tests/online/serverNetwork.test.ts tests/acceptance/OnlineSync.test.ts`

Số liệu nằm ở các dòng bắt đầu bằng `D03 {`.

## Giới hạn

Mạng được mô phỏng trên một máy tính, người chơi là bot. Ở mức 180 ms, lần sửa vị trí lớn nhất là 1,49 m, có thể nhìn thấy được; chưa có người chơi thật đánh giá cảm giác.

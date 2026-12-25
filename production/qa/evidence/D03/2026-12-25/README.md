# D03 · Ba trận đủ 11 điểm qua WebSocket thật

`d03.mjs` chạy ngày 2026-12-25: mã Laravel thật của Jbam, máy chủ trận đấu thật, mỗi trận một cửa sổ Chrome (A) và một cửa sổ Edge (B). Ba trận chạy cùng lúc trên một máy chủ. Kết quả: 30/30 bước đạt trong 147 giây, ghi ở `d03.json`.

Giữa mỗi trình duyệt và máy chủ có một cổng TCP trong script. Cổng này giữ lại từng gói theo độ trễ, dao động và tỷ lệ mất của ca, và đọc luôn lời máy chủ gửi ra để so với hai màn hình.

| | D03-01 | D03-02 | D03-03 |
|---|---|---|---|
| Mạng đặt vào: độ trễ, dao động, mất gói | 40 ms, 0, 0% | 100 ms, ±20, 1% | 180 ms, ±40, 3% |
| Tỷ số, số pha | 7–11, 18 pha | 11–3, 14 pha | 11–9, 20 pha |
| Pha lệch giữa A, B và máy chủ | 0 | 0 | 0 |
| Chạm lưới, đập, cầu sát biên | 4, 23, 4 | 1, 16, 2 | 2, 11, 7 |
| Độ trễ máy khách đo được (A / B) | 33 / 42 ms | 125 / 125 ms | 192 / 183 ms |
| p95 độ trễ nhập (A / B) | 175 / 167 ms | 317 / 325 ms | 550 / 542 ms |
| Số lần sửa vị trí (A / B) | 108 / 116 | 107 / 129 | 169 / 189 |
| p95 độ lệch khi sửa (A / B) | 0,18 / 0,18 m | 0,37 / 0,40 m | 0,76 / 0,66 m |
| Độ lệch lớn nhất (A / B) | 0,38 / 0,29 m | 0,50 / 0,56 m | 1,89 / 1,01 m |

Cả ba ca đạt: mỗi pha hai máy trùng máy chủ về mã pha, điểm và người giao; không pha nào cộng hai lần; cùng người thắng, tỷ số và mã trận ở hai máy, máy chủ và lịch sử; không còn lệnh chờ; một kết nối suốt trận. Tốc độ đập nhanh nhất trong bản ghi khớp các cú đập hai máy đã thấy.

Độ trễ nhập là thời gian từ lúc tạo lệnh tới lúc nhận xác nhận của máy chủ. Nhân vật của mình vẫn di chuyển ngay nhờ dự đoán.

Ảnh `ket-qua-hai-may.jpg`: màn kết quả của A (trái) và B (phải), từ D03-01 xuống D03-03.

## Chạy lại

`JBAM_BACKEND=<thư mục backend> PLAYWRIGHT_CORE=<playwright-core/index.mjs> OUT=<thư mục ảnh> node production/qa/evidence/D03/2026-12-25/d03.mjs`, thêm `D03-01,D03-03` ở cuối để chạy riêng vài ca. Cần MySQL dùng một lần như ghi ở đầu `scripts/jbam-stack.mjs`.

## Giới hạn

- Một máy tính, không phải hai máy thật hay mạng thật. Người chơi là bot trong trang (`window.__qa`). Sau 6 pha mà chưa có cầu chạm lưới thì bot A cố ý ngắm vào mép lưới.
- WebSocket chạy trên TCP nên gói không mất hẳn: gói "mất" tới muộn thêm một vòng mạng và 100 ms, các gói sau phải chờ theo. Lặp và đảo gói chỉ có trong bài thử tự động với đồng hồ ảo.
- Máy chủ thật tự chọn hạt ngẫu nhiên cho từng trận, nên không đặt được hạt 42; hạt 42 chỉ dùng cho bot và cổng mạng. Trận với hạt 42 nằm trong `tests/online/serverNetwork.test.ts`. Vì vậy mỗi lần chạy lại ra tỷ số khác.
- Ở 180 ms, nhân vật từng bị kéo lại 1,89 m, mắt thường thấy được. Chưa có người thật đánh giá cảm giác.

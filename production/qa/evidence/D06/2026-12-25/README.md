# D06 · Nối lại, bỏ trận, sự cố máy chủ, lịch sử

Chạy ngày 2026-12-25 với mã Laravel thật của Jbam, máy chủ trận đấu thật, A trên Chrome và B trên Edge. `d06.mjs` chạy D06-01 đến 04 (26/26 bước, gồm một bước phụ về tốc độ đập), `d06-service.mjs` chạy D06-05 và 06 (14/14 bước). Số liệu ở ba tệp `.json`.

| Ca | Kết quả | Đã thấy |
|---|---|---|
| D06-01 | Đạt | A cắt mạng khi đang cầm cầu giao. B được báo sau 0,06 giây, ghế 1 giữ cho A. Sau 5 giây mở mạng lại: đúng trận, 0–0, A vẫn cầm cầu, giao một lần và một điểm |
| D06-02 | Đạt | Mạng A im lặng giữa pha. Máy chủ nhận ra sau 5,0 giây và dừng trận. Nối lại sau 25 giây: đúng ghế, điểm không lùi, pha đã xong không sống lại, hai máy cùng danh sách điểm |
| D06-03 | Đạt sau khi sửa lỗi | A mất mạng ngay lúc thắng điểm cuối, chưa kịp thấy. B có kết quả; A nối lại sau 5 giây thấy "Bạn thắng! 11 – 0"; một bản ghi |
| D06-04 | Đạt | Quá 30 giây: A bị xử thua một lần, nối lại hai lần không vào được trận cũ. Trận sau A bấm rời, hủy ở cảnh báo thì trận vẫn chạy; xác nhận thì ghi một lần là chủ động rời |
| D06-05 | Đạt sau khi sửa lỗi | Giết tiến trình máy chủ lúc 8–8. Chạy lại: trận được ghi "Đã hủy", 8–8, không ai thua, chuỗi thắng 2 của A giữ nguyên, cả hai tìm được trận mới. Dừng máy chủ có trật tự cũng cho kết quả như vậy |
| D06-06 | Đạt | Bản ghi mẫu nằm hai lần trong tệp: mỗi người thấy một trận 11–7, 9 chạm, 155 và 141 km/h, 3:00. Đăng xuất rồi đăng nhập lại vẫn vậy |

Ảnh `bang-noi-lai.jpg`, từ trái sang: A mất mạng, B chờ, kết quả D06-03; quá hạn, cảnh báo rời, máy chủ chết lúc 8–8; lịch sử có trận hủy, lịch sử của An và của Binh ở D06-06.

## Lỗi tìm thấy và đã sửa

- Người vừa thắng điểm cuối mà mất mạng hoặc rời trong 2 giây sau đó từng bị ghi là thua. Giờ thắng thua chốt ngay ở điểm cuối (`server/MatchRoom.ts`).
- Máy chủ chết đột ngột từng làm trận biến mất, không có bản ghi hủy. Giờ các trận đang chạy nằm trong một tệp nhỏ cạnh tệp lịch sử, ghi lại mỗi khi có điểm; lần khởi động sau ghi chúng là hủy (`server/RunningMatches.ts`).

## Chạy lại

`JBAM_BACKEND=<thư mục backend> PLAYWRIGHT_CORE=<playwright-core/index.mjs> OUT=<thư mục ảnh> node production/qa/evidence/D06/2026-12-25/d06.mjs D06-01,D06-02`, tương tự với `D06-03,D06-04` và `d06-service.mjs`. Cần MySQL dùng một lần như ghi ở đầu `scripts/jbam-stack.mjs`.

Bài thử tự động: `npx vitest run --maxWorkers=2 tests/online/serverResults.test.ts tests/online/serverCrash.test.ts tests/online/serverHistory.test.ts`

## Giới hạn

- Một máy tính. Mạng bị cắt hoặc im lặng do cổng TCP trong script, chưa phải Wi-Fi hay 4G thật. Bot đánh thay người.
- Sau khi máy chủ bị giết, hai máy chỉ hiện "Phòng đã đóng trong lúc bạn mất kết nối."; lý do và việc không tính thua nằm ở lịch sử.
- Windows không gửi được SIGTERM, nên "dừng có trật tự" là script cho tiến trình tự phát tín hiệu đó.
- Hai lần gửi ở D06-06 là hai dòng giống nhau có sẵn trong tệp khi máy chủ khởi động. Gửi hai lần lúc đang chạy nằm trong `tests/online/serverHistory.test.ts`.
- Trận ở D06-03 không có cú đập nào. Việc tốc độ đập trong bản ghi khớp với trận thật được kiểm ở D03 (`production/qa/evidence/D03/2026-12-25/`).

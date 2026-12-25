# F05 · Phụ kiện và hiệu ứng (phần hình ảnh)

Cửa hàng, giá, xu và lưu lên tài khoản của F05 do nhánh khác làm, không kiểm ở đây.

| Ca | Kiểm gì | Kết quả |
|---|---|---|
| F05-01, phần hiển thị | Băng tay, băng đầu, tất, vệt cầu trên Kai, Mai, Jerry, Bona; sảnh và trận; trước, sau, ngang, lúc nhảy, lúc vung đập | Đạt, đã xem từng ảnh: `bang-*.jpg` |
| F05-01, mua và giá | | Chưa kiểm ở đây |
| F05-05 bước 1 | Phát lại 10 pha có đập nhảy, phòng thủ, cứu sát biên, chạm lưới với đồ mặc định và với đủ đồ | Đạt |
| F05-05 bước 2 | Phát lại khi tắt vệt cầu, hiệu ứng đập, pháo giấy | Đạt, không hiệu ứng nào được vẽ |

## F05-05 đo hai cách

- `tests/acceptance/CosmeticReplay.test.ts`: phát lại lệnh đã ghi của 10 pha, bốn tình huống đều tự nhiên. Điểm chạm, vùng vợt và thân, số ngẫu nhiên, phán quyết, tỷ số trùng tuyệt đối. Bài thử có bắt lỗi: cho đồ mặc dời cổ tay 2 mm thì 2 bài hỏng.
- `replay.mjs`: Game thật trong Chrome, vòng lặp thật chạy theo đồng hồ giả 60 khung/giây. Ba lần đều 10 pha, 54 cú chạm, 5829 khung, tỷ số 3–7; mọi cú chạm và phán quyết trùng, điểm rơi lệch 0 mm. Máy gần như không đánh chạm lưới (không lần nào trong 12 trận dò), nên ở pha 9 script hạ cầu xuống mép lưới, giống nhau ở cả ba lần.

## Công tắc

- `switches.mjs`: tắt thì vệt cầu, tia lửa và vệt vợt khi đập, pháo giấy đều bằng 0 ở sảnh, đánh đơn và đánh đôi; bật thì đều có. Tải lại trang vẫn nhớ. Ảnh `cai-dat.jpg`.
- `online.mjs`: hai trình duyệt, máy chủ trận và backend Jbam thật chạy trên máy này với cơ sở dữ liệu tạm. An bật, Binh tắt, cùng một trận: cả hai nhận 17 cú chạm, 2 cú đập, 5 điểm; An thấy đủ hiệu ứng, Binh không thấy hiệu ứng nào. Ảnh `online.jpg` (vệt cầu chỉ vừa bắt đầu; số đếm mới là bằng chứng).
- Lượt vẽ ở khung 844×390: trung bình 221,3 với đồ mặc định, 221,2 với đủ đồ; cao nhất 242 và 241. Ảnh `dien-thoai.jpg`.

## Chạy lại

Từ gốc repo, có `node_modules`: `PLAYWRIGHT_CORE=<playwright-core/index.mjs> node <thư mục này>/<script>.mjs`. Riêng `online.mjs` cần thêm `ROOT=<gốc repo>`, `BACKEND=<mã nguồn backend đã composer install>` và MySQL trống như ghi trong `scripts/jbam-stack.mjs`.

`npx vitest run tests/WardrobeAccessories.test.ts tests/acceptance/CosmeticReplay.test.ts`

## Giới hạn

- Một máy tính, Chrome không giao diện, người chơi do máy điều khiển, khung điện thoại là giả lập. Chưa đo trên điện thoại thật.
- Đối thủ online không thấy phụ kiện của bạn, vì game chưa gửi trang phục qua mạng.
- Nhịp dừng rất ngắn khi đánh trúng vẫn còn khi tắt hiệu ứng đập, vì đó là nhịp chơi chứ không phải hình vẽ.

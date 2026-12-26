# C10 · Màn hình dọc và vuốt để đánh · 26/12/2026

Đo trên bản production, Chrome 158 giả lập cảm ứng. **Chưa thử trên điện thoại thật.**

| Ca | Kết quả | Bằng chứng |
|---|---|---|
| C10-01 · nhẹ, mạnh, hướng | Đạt | Tự động: `tests/assist/SwipeInput.test.ts`. |
| C10-02 · thấy đủ sân | Đạt | Tám ảnh `san-*.jpg` ở phía gần; `phia-xa-doc`, `phia-gan-online-doc` từ trận online; `co-360x640`, `co-412x915` không có gì đè nhau; `tat-ho-tro`, `danh-doi-doc`, `xep-hang-doc` trở về góc cũ và có lời nhắc xoay ngang. Phía xa mới chụp ở Jerry Outdoor; góc nhìn ở phía xa đối xứng với phía gần (`tests/assist/portraitView.test.ts`). |
| C10-03 · hết ván bằng một ngón | Đạt | `van.json`: một ván 11 điểm chỉ bằng vuốt ở 390×844, số lệnh bằng số lần vuốt, trang không cuộn hay phóng to, đấu lại về 0–0, về sảnh. |
| C10-04 · xoay máy, bị ngắt | Đạt | `ngat.json`: xoay, rời trang và hệ thống hủy cú chạm giữa lúc vuốt đều không ra lệnh. |
| C10-05 · điện thoại thật | **Chưa làm** | Cần một Android và một iPhone. Phiếu đã có trong `tools/phone-qa/`. |

`phieu-dien-thoai.mjs` chỉ thử xem phiếu C10-05 có chạy trọn vẹn không, trên máy giả lập; trận trong đó bắt đầu từ 9–9. Kết quả 40/40 không nói gì về ngón tay thật.

## Điều cần biết

- Ngưỡng nhẹ/mạnh `config.assist.swipe.strong` = 2,2 là giá trị tạm, chốt sau C10-05. Bảng kết quả của phiếu ghi tốc độ từng cú vuốt.
- Trong `ngat.json`, `tapAgain: 2` là hai lần kịch bản phải chạm nút lần nữa: Chrome giả lập đôi khi không tạo cú bấm khi chạm quá nhanh hoặc ngay sau khi xoay. Cần để ý trên điện thoại thật.
- Dòng "Chưa lưu đủ dữ liệu…" trong ảnh chỉ có vì kịch bản chặn bộ nhớ ngoại tuyến.

## Chạy lại

Cần `GAME_URL` và `PLAYWRIGHT_CORE`: `node san.mjs`, `node van.mjs`, `node ngat.mjs`. `phieu-dien-thoai.mjs` chỉ cần `PLAYWRIGHT_CORE`. Trên điện thoại thật: `node tools/phone-qa/run.mjs --lan --https`, rồi chọn C10-05.

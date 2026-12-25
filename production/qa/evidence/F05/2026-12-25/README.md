# F05 · Cửa hàng, nhiệm vụ, sự kiện · 2026-12-25

Chạy trên Jbam thật (nhánh `feature/badminton-economy`) với MySQL riêng, 3 tiến trình PHP và bản game của nhánh `close/economy`. Máy tính là Chrome 1280×720, điện thoại là Edge giả lập 844×390 có cảm ứng, cả hai ở UTC+7. Giờ máy chủ do `scripts/jbam-fixture.mjs` đặt từ bên ngoài, backend không có công tắc thử nào. F05-05 do nhánh `close/looks` làm.

| Ca | Kết quả | Đã thấy |
|---|---|---|
| F05-01 | Đạt trên bản gộp | Bốn món giá 10, 20, 30, 40: đúng tên và giá trên ô, nút mua và câu hỏi, ở cả hai máy. Hủy cả bốn thì ví còn 100, kho trống. Mua đủ thì ví 0 và bốn giao dịch. Bộ đang mặc có đủ bốn món trên hai máy và máy chủ. Trên bản gộp `close/all`, băng đầu, băng tay và tất hiện trên nhân vật ở tủ đồ và sảnh, vệt cầu hiện sau quả cầu ở sảnh (`phu-kien-ban-gop.jpg`). |
| F05-02 | Đạt | Giờ máy nhanh hơn máy chủ 7 ngày, đăng nhập lại: ngày 1/1, tuần 1/3, làm mới 07:00 27/12 và 07:00 28/12 giờ địa phương. Qua Chủ nhật 00:00 UTC bảng tự đổi thành 0/1 và 1/3, qua thứ Hai thành 0/1 và 0/3. |
| F05-03 | Đạt | Hai máy cùng bấm nhận, 6 yêu cầu: sổ có ba dòng cộng 10, 30, 100, ví 140 trên cả hai. Đăng nhập lại vẫn "Đã nhận". Bấm song song dày hơn (9 yêu cầu) nằm ở `../../F04/2026-12-25/dong-thoi.mjs`. |
| F05-04 | Đạt | Lịch hiện 16:00–17:00. Lúc 08:59:59 nút còn tắt, sau 09:00 tự bật. Tài khoản đầu ghi danh lúc 09:59:59. Tài khoản sau thấy "Đã kết thúc", gửi thẳng tới Jbam lúc 10:00:01 cũng bị từ chối, bảng ghi danh chỉ có một dòng. |

`may-tinh.jpg`: hỏi mua, mặc và "Không dùng", sự kiện đang mở, nhiệm vụ, đã nhận, khách. `dien-thoai.jpg`: mua đủ, đang mặc, chưa mở, đã kết thúc, số phần thưởng chờ nhận ở sảnh, thư.

## Chạy lại

```
PLAYWRIGHT_CORE=<index.mjs> OUT=<thư mục ảnh> node production/qa/evidence/F05/2026-12-25/hai-may.mjs <backend> [01] [02] [03] [04]
```

## Giới hạn

- Lượt đầu chạy trên nhánh riêng, khi phụ kiện chưa ghép vào. Các ca 01 đến 04 đã chạy lại trên bản gộp, dùng danh mục có sẵn của game.
- Trận thắng trong F05-02 và F05-03 là báo cáo do kịch bản ký như máy chủ trận. Đường đi từ trận thật tới Jbam được kiểm ở F04-05.
- Ở F05-03 kịch bản đưa ví về 0 trong cơ sở dữ liệu sau khi cộng thưởng ba trận, để đúng phần chuẩn bị.
- Nút tham gia từng bật muộn tới 2 giây: trang bận dựng cảnh 3D nên đọc câu trả lời của máy chủ trễ, và game tính giờ từ lúc đọc. Đã sửa ở `Economy.ts` và `RewardsPanel.ts`; lần chạy lại nút bật sau 09:00 là 0,15 và 0,31 giây, không bật sớm.
- Khi giờ máy chủ nhảy hơn một giờ, kịch bản đưa vé đăng nhập mới vào trang, vì Jbam không gia hạn vé đã hết 60 phút.
- Điện thoại là giả lập, chưa phải máy thật.

# C05 · Học viện bài 1–6 · quan sát 2026-12-22

Chrome 158 không giao diện, máy chủ dev Vite, chạy bằng `play.mjs` (cần `PLAYWRIGHT_CORE`). Số liệu đầy đủ trong `observed.json`.

**Cách chơi.** Vào qua menu Học viện thật. Phím là sự kiện bàn phím tổng hợp. Nút chuột và điểm ngắm đi qua `__dev.press` và `__dev.aimAt`. Vòng lặp khung hình được dừng, thời gian chạy bằng `__dev.runSimulation`. Cầu do máy bắn của bài cấp, không đặt lại vị trí. Không ghi điểm hay kết quả chấm.

| Ảnh | Quan sát |
|---|---|
| `00` | Hồ sơ mới: bài 1 mở, bài 2–6 khóa, nút chính thức của bài 2 bị tắt |
| `01` | Bài 1: 10/10, 3 sao, bài 2 mở |
| `02`–`06` | Lượt đầu của từng bài 2–6 sau khi chạm cầu. Kịch bản tự động đạt 10/10 ở cả năm bài |
| `07` | Nhảy đập ở bài 6 (làm thử): "Sai loại cú · cần đập đứng" |
| `08` | Gợi ý cảm ứng giả lập, một lượt phông đạt |

- C05-01: phông ở bài 3, cầu đang bay thì Esc và đổi sang bài 4. Sau một lượt, bài 4 ghi 1/10, bài 3 vẫn 0/10.
- Tải lại trang: đủ sao của sáu bài. Không có lỗi trang.
- Mẫu bài 3: nhân vật tự phông, không tính lượt.

**Giới hạn**
- 10/10 là của kịch bản luôn đứng và ngắm đúng, không cho biết người mới thấy khó hay dễ.
- Ảnh `08` ép `(pointer: coarse)`, dùng chuột thay ngón tay và đặt sẵn nhân vật vào vòng. Chưa thử trên điện thoại thật.
- Ảnh `03` thiếu một mảng tam giác của mặt sân. Vẫn thiếu khi ẩn vùng đích của bài học; chưa rõ nguyên nhân, chưa kiểm tra trên GPU thật.

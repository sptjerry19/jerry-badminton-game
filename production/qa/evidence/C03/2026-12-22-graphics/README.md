# C03-01, C03-02 · Đồ họa và số khung hình · 2026-12-22

Chrome headless giả lập điện thoại, dpr 3, **vẽ bằng phần mềm**. Thời gian khung hình trong ảnh không nói gì về điện thoại; C03-01 và phần đo 10 phút của C03-02 cần máy thật.

| Mức | Mật độ điểm ảnh | Bóng | Khán giả | Lần vẽ | Tam giác |
|---|---|---|---|---|---|
| Thấp | 1 | không | không | 113 | 75.212 |
| Vừa | 1,5 | có | không | 147 | 120.468 |
| Cao | 2 | có | có | 151 | 274.458 |

Đo khi đứng yên ở bài Tự do, sân Jerry Outdoor. Chưa đo hai sân còn lại.

30 so với 60 FPS: cùng trận bot, 120 giây mô phỏng qua vòng lặp và hàm render của game (bước gọi `renderer.render` được bỏ qua), đánh đơn và đánh đôi đều cho cùng điểm, thời gian, số lần chạm và vị trí cầu (`graphics.json`). Trọn trận 11 điểm được kiểm ở `tests/acceptance/GraphicsPresets.test.ts`.

Đo trên điện thoại: Cài đặt → Hình ảnh → chọn mức, chọn 30 hoặc 60 FPS, bật "Hiện số đo khung hình", vào sân. Bảng bỏ qua giây đầu và tính lại từ đầu khi vào trận mới hoặc đổi bất kỳ cài đặt nào. Bộ nhớ JS không đo được trên Safari.

Chạy lại: `PLAYWRIGHT_CORE=<playwright-core/index.mjs> node production/qa/evidence/C03/2026-12-22-graphics/graphics.mjs`.

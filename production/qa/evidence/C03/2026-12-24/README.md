# C03 · chạy lại 2026-12-24

Chrome trên PC. **C03-01 (10 phút trên máy thật) chưa làm được**, và cài PWA trên điện thoại cần HTTPS. Chạy từ gốc repo với `PLAYWRIGHT_CORE`: `build.mjs <thư mục>` trước, đặt `BUILDS` là thư mục đó, rồi `c03-03.mjs`, `c03-04.mjs`, `c03-05.mjs`, `cap-nhat.mjs`, `dev.mjs`.

- C03-03, 04, 05: chơi khi mất mạng, tải lỗi rồi thử lại, cập nhật phiên bản: đạt, đủ 32/32 tệp.
- C03-02: 3 sân × 3 mức đồ họa đo ở `../2026-12-24-graphics` bằng card của PC; 30 và 60 FPS cho cùng kết quả trận.
  Đo liền 10 phút (`ten-minutes.mjs`, Jerry Outdoor mức Cao, Intel UHD 730): 99,33% khung dưới 17 ms (cần 95%), phát lại ở 60 và 30 FPS ra đúng trận đó. Kết quả ở `ten-minutes.json`.
- Đã sửa: khoảng 1 trong 8 lần tải lại, bản mới không nhận quyền và trang phải chờ khoảng 4 giây. Sau khi sửa, 31/31 lần đều nhận.

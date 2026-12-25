# D08-02 bước 1 · Quyền đọc mục riêng và đổi avatar

Gọi HTTP bằng phiên của A, B, C tới backend Jbam thật với cơ sở dữ liệu dùng một lần. B ẩn mọi mục hồ sơ, A không phải bạn hay quản trị viên.

| Kiểm | Kết quả |
|---|---|
| A đọc hồ sơ B, trong game và trên Jbam | Đạt. Không có mã kết bạn, XP, lựa chọn riêng tư, email, điện thoại, giới thiệu hay username. Danh sách bạn và trang bị: 403 |
| A đổi avatar của B | Đạt. 403. Không đăng nhập hoặc mã hỏng: 401. Nhét ID của B vào lệnh sửa hồ sơ A: B không đổi |
| B đổi avatar của mình | Đạt. 200, giá trị cuối là lựa chọn của B, tên và ảnh Jbam giữ nguyên |
| Phiên B đã đăng xuất | Đạt. 401 |

Bước 2 đã đạt ngày 2026-12-24.

Chạy lại: `BACKEND=<cây mã Jbam có vendor/> PLAYWRIGHT_CORE=<playwright-core/index.mjs> node production/qa/evidence/D08/2026-12-25/rights.mjs`

Giới hạn: phần chuẩn bị của ca nhắc tới Android và iPhone thật. Bước 1 kiểm ở tầng máy chủ nên không phụ thuộc thiết bị, nhưng chưa bấm trên điện thoại thật.

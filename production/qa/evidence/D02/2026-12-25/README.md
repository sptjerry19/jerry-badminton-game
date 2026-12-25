# D02-01, D02-02 · Hồ sơ trên hai thiết bị và tên duy nhất

Chrome là thiết bị A, Edge là thiết bị B, với backend Jbam thật (PHP, MySQL) và cơ sở dữ liệu dùng một lần. Thay cho máy chủ mẫu của đợt trước.

| Ca | Kết quả |
|---|---|
| D02-01 bước 1 | Đạt. A đặt avatar Kai, tên LacViet07, ẩn trạng thái. B đăng nhập thấy đúng cả ba và cấp 7 |
| D02-01 bước 2 | Đạt. B đăng xuất, tải lại, mở hồ sơ: hồ sơ Khách, không có tên, email, mã kết bạn cũ. Ngăn Bạn bè chỉ mời đăng nhập. A vẫn đăng nhập |
| D02-02 bước 1 | Đạt. Hai trang gửi JerryQ123 cùng lúc: một bên được, bên kia đọc "Tên JerryQ123 đã có người dùng" |
| D02-02 bước 2 | Đạt. Bên thua lấy JerryQ124. Tìm mỗi tên ra đúng một ID, bên thắng giữ tên |

Giành tên còn chạy 25 lượt nữa bằng hai lệnh HTTP chồng thời gian, vào hai tiến trình PHP khác nhau: lượt nào cũng một 200, một 409, bên thua giữ tên cũ. Chỉ mục duy nhất của MySQL quyết định người thắng.

Tên trong game là `username` của Jbam. Avatar trong game là một trong bốn nhân vật, lưu riêng, không đổi ảnh Jbam. Cấp 7 được đặt sẵn bằng 1.200 XP trong cơ sở dữ liệu thử.

## Chạy lại

`PLAYWRIGHT_CORE=<playwright-core/index.mjs> BACKEND=<cây mã Jbam có vendor/> node production/qa/evidence/D02/2026-12-25/profile.mjs`

Tự động: `php artisan test tests/Feature/Badminton/PlayerTest.php` (backend), `npx vitest run tests/social tests/profile` (game).

## Giới hạn

Hai trình duyệt trên cùng một máy tính, chưa phải hai máy riêng. Sau khi đăng xuất, trình duyệt vẫn giữ bản ghi cục bộ của tài khoản (tên, tỷ số gần đây, trang phục, cài đặt) để không mất tiến trình chưa gửi. Bản này không hiện trên màn hình nhưng người dùng chung máy có thể đọc bằng công cụ của trình duyệt.

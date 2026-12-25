# D04-01 · Kết bạn, hủy, từ chối, trạng thái online, xóa và chặn

Ba tài khoản trên ba phiên Chrome riêng, bấm trên giao diện thật, với backend Jbam thật (PHP, MySQL, Reverb) và cơ sở dữ liệu dùng một lần.

| Bước của ca | Kết quả |
|---|---|
| 1. A tìm B bằng tên, mời rồi hủy; tìm bằng mã, B từ chối | Đạt. Hai cách ra cùng ID. Sau mỗi lần, hai bên hết lời mời, bảng quan hệ trống |
| 2. B mời A, A chấp nhận; B đăng xuất rồi vào lại | Đạt. Mỗi bên một quan hệ, cơ sở dữ liệu có đúng một dòng. Ngăn đang mở của A tự chuyển Offline, rồi Đang online |
| 3. A xóa bạn, chặn B; B mời lại | Đạt. Không còn quan hệ, A không có lời mời hay thông báo |

Kiểm thêm: B rớt mạng mà không đăng xuất; B ẩn trạng thái thì A thấy Offline; C không phải bạn nên không thấy trạng thái; B bị chặn không tìm được A bằng tên hay mã và chỉ nhận câu "Không tìm thấy người chơi này"; A bỏ chặn từ danh sách.

Trạng thái: game báo có mặt mỗi 30 giây, im lặng quá 90 giây là offline, đăng xuất là offline ngay. Ngăn bạn bè đọc lại mỗi 15 giây, nên người đang mở ngăn thấy thay đổi chậm nhất khoảng 15 giây. Script rút 30/90 còn 2/8 giây bằng biến `BADMINTON_PRESENCE_BEAT_SECONDS`, `BADMINTON_PRESENCE_ONLINE_SECONDS`.

Ảnh: `D04-01.jpg` (các bước), `man-may-tinh.jpg` (1280×720), `man-dien-thoai.jpg` (844×390).

## Chạy lại

Từ gốc repo, sau khi bật MySQL thử như đầu tệp `scripts/jbam-stack.mjs`:

```
PLAYWRIGHT_CORE=<playwright-core/index.mjs> BACKEND=<cây mã Jbam có vendor/> node production/qa/evidence/D04/2026-12-25/friends.mjs
... node production/qa/evidence/D04/2026-12-25/screens.mjs
```

Backend: `php artisan test tests/Feature/Badminton/PlayerTest.php`. Client: `npx vitest run tests/social`.

## Giới hạn

Chạy trên một máy tính. Màn điện thoại là giả lập, không có bàn phím ảo thật. Chưa chạy trên máy chủ Jbam đang phục vụ người dùng. Mở lại cuộc trò chuyện cũ với người đã chặn mình vẫn hiện câu "một trong hai người đã chặn người kia"; phần tin nhắn thuộc D07.

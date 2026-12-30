# Chuyển menu sang kiểu Night Arena

Duyệt ngày 2026-12-29. Mẫu: [`prototypes/night-arena`](../../../prototypes/night-arena/README.md).
Liên quan: B01, B03 (sảnh), C02 (cỡ nút trên điện thoại).

## Mục tiêu

Menu đẹp và rõ như bản mẫu, không mất chức năng nào đang chạy.

**Không làm:** đổi HUD, nút cảm ứng, tạm dừng, kết quả, xem lại; đổi luật, bot hay phần online.
**Coi là hỏng nếu:** một lối vào hiện có biến mất, giao diện trong trận đổi theo, hoặc tay cầm không đi hết được menu.

## Cách làm

| Cách | Được | Mất |
|---|---|---|
| **Giữ phần xử lý, đổi bố cục và CSS từng màn hình (đã chọn)** | Mỗi bước là một commit, dễ lùi | Menu có hai kiểu trong lúc chuyển |
| Ghép thẳng code bản mẫu | Giống mẫu nhất | Phải nối lại đăng nhập, ghép trận, cửa hàng, tay cầm |
| Chỉ đổi màu và phông | Nhanh nhất | Sảnh vẫn nhiều nút như cũ |

## Các bước

| Bước | Màn hình | Trạng thái |
|---|---|---|
| 1 | Màu, phông chữ và sảnh | Đã làm, chờ xem |
| 2 | Tùy chỉnh trận, chọn nhân vật, sân, đồng đội | Đã làm, chờ xem |
| 3 | Tập luyện, Học viện, Nhiệm vụ, Sự kiện, Hộp thư | Đã làm, chờ xem |
| 4 | Cài đặt, Hồ sơ khách, Điều khiển | Đã làm, chờ xem |
| 5 | Trang bị, Cửa hàng, thanh toán | Đã làm, chờ xem |
| 6 | Tài khoản, Bạn bè, Tin nhắn, Khu online, phòng online | Đã làm, chờ xem |

Phát hành sau bước 5, tốt nhất là sau bước 6.

## Bám sát bản mẫu (2026-12-30)

Bản đầu còn lệch mẫu, nên sảnh được làm lại theo đúng `ui.js`, `arena.css` và `scene.js` của bản mẫu: cùng bố cục, cỡ chữ, màu, đường đi giữa các màn, sân khấu 3D, âm thanh và phím.

Phần chỉ game mới có thì thêm vào, theo cùng kiểu:

- 8 nhân vật, 8 sân; đồ thật chia theo ô, có Bộ đã lưu; Cửa hàng.
- Hồ sơ có thêm Hộp thư, Cửa hàng, Hồ sơ trên máy. Tập luyện có thêm Học viện. Cộng đồng có thêm Hồ sơ online khi đã đăng nhập.
- Cài đặt có thêm các tùy chọn đang có của game.
- "Vào sân" ở Tập luyện vào sân thật; bản mẫu chỉ chiếu một pha cầu.

Cố ý khác mẫu: ở màn 320 px, nút khuôn mặt rộng 44 px (mẫu 38 px) để dễ chạm.

Kiểm tra: `scripts/check-prototype.mjs` so vị trí, cỡ chữ và màu từng phần với bản mẫu; `check-lobby.mjs` và `check-online.mjs` đi hết các màn.

## Ràng buộc

- `arena.css` dùng chung với tạm dừng, kết quả và phòng online. Kiểu mới nằm trong một lớp riêng, chỉ bật ở màn hình đã chuyển. Không chép bộ chọn toàn trang của bản mẫu (`body`, `button`, `canvas`…).
- Tay cầm tìm nút theo tên và lớp: giữ "Đóng", "Quay lại", `.jb-return`, `.primary`, `.jb-primary`.
- Bản offline tải mọi file trong bản build: chỉ thêm phông chữ (khoảng 100 KB), không đưa `lobby.mp4` vào.
- Mục của Khu online tải riêng, không được import `arena.css`.

## Nghiệm thu mỗi bước

Type-check, build và toàn bộ test đạt. Mọi lối vào cũ vẫn mở được. Nút từ 44 px trên màn hình chạm. Không tràn, không che nhau ở 1920×1080, 1366×768, 844×390, 667×375, 390×844 và 320×640. Ảnh lưu trong `production/qa/evidence/`.

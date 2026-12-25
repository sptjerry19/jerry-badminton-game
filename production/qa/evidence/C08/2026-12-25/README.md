# C08 · Điều khiển bằng tay cầm — kiểm ngày 2026-12-25

Bản production (`vite build`) trên Chrome 158, Windows. Tay cầm là **giả lập** ở `navigator.getGamepads()`. Chưa thử tay cầm thật, nên **C08-07 còn mở và C08 chưa được đánh dấu xong**.

| Case | Kết quả | Bằng chứng |
| --- | --- | --- |
| C08-01 | Đạt | `tests/acceptance/GamepadControls.test.ts` |
| C08-02 | Đạt | Test trên, và phần "rút tay cầm", "cửa sổ khác" trong `doi-thiet-bi.mjs` |
| C08-03 | Đạt | `tran.mjs`, `tran.json`: trận 11–5, đấu lại, tạm dừng, về sảnh; không có sự kiện chuột hay phím thật, không lỗi trang |
| C08-04 | Đạt | `menu.mjs`, `menu-1..3.json`: 13 màn × 2 cỡ (1366×768, 844×390), tới được mọi nút, luôn có viền chọn, B lùi một bước. Đổi và lưu giá trị: `doi-thiet-bi.json` |
| C08-05 | Đạt | `doi-thiet-bi.mjs`, `doi-thiet-bi.json` |
| C08-06 | Đạt | Test trên, và `tap-doi-online.mjs`, `tap-doi-online.json`: tập luyện, Học viện, đánh đôi, phòng online hai tài khoản |
| C08-07 | **Chưa làm** | Cần tay cầm Xbox và PlayStation thật |

## Cách người chơi giả hoạt động

Script gắn một biến để đọc đối tượng `Game` trong gói production. Pilot hỏi bộ não của bot nên làm gì, rồi chỉ tác động qua cần và nút của tay cầm giả. Vì vậy trận đấu chứng minh các lệnh tay cầm chạy hết đường đi, không chứng minh cảm giác tay hay tốc độ ngắm có hợp người chơi không.

## Lỗi tìm thấy khi kiểm và đã sửa

- Cú bấm đầu tiên trên tay cầm thứ hai bị mất.
- Khung xem trước 3D ở sảnh giữ con trỏ, D-pad không đi tiếp được.
- Con trỏ rời một nút làm tay cầm bị xóa trạng thái, nên giữ D-pad không chạy liên tục.
- Nút giữ từ cửa sổ khác bị tính là vừa bấm khi quay lại.
- Vào cửa hàng, nút chọn sẵn là "Mua"; giờ là "Quay lại".
- Mở ngăn Bạn bè thì con trỏ ở lại sảnh; B không rời được Học viện.

## Chạy lại

Cần `GAME_URL`, `PLAYWRIGHT_CORE` và, cho phần online, `STACK` (xem đầu `harness.mjs`). Token thử hết hạn sau 60 phút.

    node tran.mjs
    node doi-thiet-bi.mjs
    node tap-doi-online.mjs
    REPORT=menu-1.json node menu.mjs sanh,chon-tran,cai-dat,cua-hang,ho-so

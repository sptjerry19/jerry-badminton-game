# C02 · Nút ở sảnh và bot Vừa · 29/12/2026

Chrome 158 trên PC, giả lập cảm ứng. **Chưa thử trên điện thoại thật.**

## Nút ở sảnh

Mọi nút ở sảnh cao ít nhất 44 px, không chồng lên nhau, không ra ngoài màn hình ở 667×375, 568×320, 844×390, 1024×768, 768×1024, 390×844, 430×932, 360×640 và 320×568. Trước đó ở 667×375: 26–33 px. Chỉ áp dụng cho màn hình cảm ứng; 1366×768 dùng chuột giữ nguyên. Ở màn hình ngang nhỏ, các nút biểu tượng vẫn hẹp hơn 44 px (32–37 px). Chưa xem sảnh khi đã đăng nhập.

## Bot Vừa, đánh đơn

`node scripts/measure-rallies.mjs $(seq 1 24)`, hai bot Vừa:

| | Trước | Sau |
|---|---|---|
| Pha kết thúc ở cú thứ 4 | 47,8% của 404 | 24,7% của 372 |
| Pha kết thúc ở cú thứ 6 | 9,9% | 29,3% |
| Số cú trung bình | 5,9 | 6,4 |

- A02, ba hạt giống chuẩn: 16, 16 và 15 pha dài (cần 15).
- C09-05 với bot Vừa: thắng 49,5% khi ra lệnh sau 0,35 giây (cần 35–65%), 29,9% sau 0,9 giây.
- Đánh đôi và các mức bot online không đổi.

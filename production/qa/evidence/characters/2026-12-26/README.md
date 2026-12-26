# Model mới của tám nhân vật và trang bị (26/12/2026)

Model dựng bằng `npm run build:character` (xem `scripts/characters/README.md`).

| Ảnh | Nội dung |
|---|---|
| `bon-dau.png` | Đầu Kai, Mai, Jerry, Bona: trước, chéo, bên, sau |
| `trang-bi.png` | Trang bị trong cửa hàng mặc lên nhân vật |
| `lobby-*.png` | Sảnh |
| `shop-*.png` | Thử đồ trong cửa hàng, cạnh hình của món |
| `match-*.png` | Trận thật: Kai, Mai (tay trái), Bona, đối thủ áo cam |
| `*so10*.png` | MessBa: sảnh, trận thật, mặc đồ cửa hàng (ảnh trận chụp khi còn tên "Số 10") |
| `*so9*.png` | RoNalđộ: sảnh, chọn trận, trận thật, đối thủ áo cam, mặc đồ cửa hàng |
| `*pewpew*.png` | PewPew: sảnh, chọn trận, trận thật, mặc đồ cửa hàng |
| `*xemesis*.png` | Xemesis: sảnh, chọn trận, trận thật, đứng cạnh Kai, mặc đồ cửa hàng |
| `pewpew-xemesis-doi-cam-va-voi-tay.png` | Hai nhân vật ở đội cam và khi với tay (dựng riêng, không phải trận thật) |
| `chon-nhan-vat.png` | Bảng chọn đủ tám nhân vật |

Kiểm tra bốn nhân vật ngày 26/12/2026: 1732/1733 test qua. Test trượt là `tests/online/gameStore.test.ts`
(kiểm tra quyền file kiểu Linux, không đúng trên Windows). Typecheck, `test:plan` và bản dựng qua.
Chưa đo trên điện thoại thật.

Sau khi thêm MessBa (lúc đó tên "Số 10"): 1734/1736 test qua. Ngoài `gameStore` ở trên, một test của `serverReplay` quá giờ khi máy bận; chạy riêng thì qua.

Sau khi thêm RoNalđộ: 1738/1739 test qua, chỉ trượt `gameStore`. Typecheck (game và server), `test:plan` và bản dựng qua.

Sau khi thêm PewPew và Xemesis: 1754/1756 test qua. Trượt `gameStore` như trên và một test xếp hạng của `serverQueues`.
Test `serverQueues` qua 45/45 trên bản sao của commit 5aea8d1 cộng riêng phần PewPew, nên nguyên nhân nhiều khả năng là
luật "cầu chui dưới lưới" đang sửa dở trong cùng thư mục: trận mẫu đổi người thắng. Typecheck, `test:plan`, bản dựng qua.

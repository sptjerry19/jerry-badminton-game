> Bộ dựng cũ, game không còn dùng. Nhân vật hiện nay dựng bằng [human/](human/README.md). Đừng chạy `build.sh` hay `npm run build:body`: chúng ghi đè model đang dùng.

# Dựng model nhân vật

`build.sh` chạy theo ba bước:

1. `build.py` chạy trong Blender, dựng các bộ phận bằng `heads.py` (đầu Kai, Mai, Jerry, Bona), `so10.py`, `so9.py`, `pewpew.py`, `xemesis.py` (đầu và bộ đồ riêng của MessBa, RoNalđộ, PewPew, Xemesis) và `gear.py` (áo, quần, giày, vợt).
   Bản sửa được bằng tay lưu ở `assets/reference-models/characters.blend`.
2. `assemble.mjs` mặc các bộ phận lên thân chung `assets/reference-models/athlete-body.glb`.
3. Kết quả ghi vào `public/models/athlete.glb` (Kai), `public/models/roster/` và `source-manifest.json`.

Muốn xem thử mà không đổi game: `bash scripts/characters/build.sh <thư mục khác>`.

## Cần giữ khi sửa

- Tên và vị trí các khớp lấy từ thân chung. Khung vợt luôn được co về đúng kích thước cũ, vì game tính mặt vợt từ đó.
- Lưới đầu tiên của `Head` là da trơn, không có màu đỉnh. Băng đầu bán trong cửa hàng ướm theo lưới này.
- Mỗi vùng màu trong `gear.py` có một màu gốc, trùng với danh sách trong `src/wardrobe/GearPaint.ts`.
  Đổi một bên thì đổi cả bên kia; `tests/GearPaint.test.ts` kiểm tra việc này.
- MessBa, RoNalđộ, PewPew và Xemesis có bộ đồ riêng. Màu gốc nằm trong file `.py` cùng tên, và `OWN_KITS` trong `assemble.mjs` phải giống như vậy.
- Xemesis thấp hơn nhờ `stature` trong `OWN_KITS`: `src/player/Stature.ts` chỉ thu nhỏ phần nhìn thấy, hai bàn tay và vợt vẫn ở chỗ cũ.
  Bộ khớp, tầm vợt và điểm chạm cầu giống mọi nhân vật, nên chơi online không lệch với máy chủ.
- File `.blend` chỉ là đầu ra. Sửa tay trong đó sẽ mất ở lần dựng sau, trừ khi đưa thay đổi vào code.
- Đổi hình nhân vật thì chụp lại ảnh đại diện `public/models/roster/*.webp`.

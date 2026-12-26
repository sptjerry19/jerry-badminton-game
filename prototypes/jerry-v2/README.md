<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Jerry v2: thử nâng cấp đầu, mặt và tóc bằng Blender

**Câu hỏi:** dựng đầu nhân vật trong Blender có đẹp hơn hẳn bản tạo bằng code mà vẫn giữ nguyên khớp, đồ dùng chung và dung lượng nhẹ không?

**Trạng thái:** xong bản thử, chờ duyệt hình. Game vẫn dùng `public/models/roster/jerry.glb` cũ.

## Chạy
- Dựng lại model: `bash build.sh` (đặt biến `BLENDER` nếu Blender không nằm ở `E:\blender.exe`).
- So sánh cũ và mới: chạy `npm run dev`, mở `/badminton/prototypes/jerry-v2/index.html`.

## File
- `build_head.py`: dựng đầu trong Blender, ghi `jerry-head.blend` và `head.glb`.
- `assemble.mjs`: ghép đầu mới vào thân Jerry đang dùng, ghi `jerry.glb`.
- `shot-*.png`, `game-*.png`: ảnh so sánh và ảnh trong trận.

`build.sh` ghi đè `jerry-head.blend`. Nếu sửa tay trong Blender, hãy lưu sang tên khác.

## Kết quả
| | Bản cũ | Bản thử |
|---|---|---|
| Tam giác | 30.652 | 34.494 |
| Dung lượng | 820.956 byte | 959.560 byte |
| Số mesh ở đầu | 10 | 3 |

- Mọi bộ phận ngoài đầu giống hệt bản cũ.
- Mesh đầu tiên trong `Head` phải là da trơn, không có màu đỉnh: tủ đồ dựa vào đó để đeo băng đầu.

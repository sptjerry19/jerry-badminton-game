# Trạng thái

| Gate | Kết luận | Bằng chứng |
|---|---|---|
| A | ĐẠT: đã duyệt phong cách A và changeset | brief.md, baseline/ |
| B | ĐẠT | after/clay/, clay-kai-mai-before-after.png |
| C | ĐẠT trên Jerry Outdoor; sân khác chỉ xem bằng đèn của sân (after/courts.jpeg) | compare-*.jpeg |
| D | ĐẠT: 8 GLB trong bản build production trùng SHA-256 với public/models | manifest.md |
| E | CHƯA XÁC MINH: thiếu điện thoại thật, trận online, người duyệt cuối | production/qa/evidence/3d-characters-01/ |

Test: 1914 qua, 2 trượt, đúng hai bài đã trượt trước khi sửa. `serverReplay` chạy riêng thì 8/8 qua.
Đo trên RTX 5060, Chrome, 1280×720: bốn nhân vật có bóng 2,3 ms/khung cả cũ và mới (p95 2,7 → 2,8).
Trong trận 5,6 ms/khung cả hai, bị màn hình 180 Hz giới hạn. Draw calls 193 → 197, tam giác 419k → 475k.

Còn mở: khi phát hành phải build client và máy chủ online cùng lúc.

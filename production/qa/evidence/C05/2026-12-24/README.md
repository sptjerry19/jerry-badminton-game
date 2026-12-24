# C05 · Học viện bài 1–6 · quan sát 2026-12-24

Chrome 158 không giao diện, vẽ bằng GPU thật, điện thoại giả lập 844x390, chạm qua CDP, vào từ menu Học viện.

- `bai-01` … `bai-06`: người chơi tự động chỉ làm đúng điều câu gợi ý trên sân nói, mỗi bài đủ 10 lượt chính thức. Cả sáu bài đạt 10/10.
- `doi-bai.json`, `01`, `02`, `03` (C05-01): phông xong, cầu còn bay thì tạm dừng, về menu, sang bài 4. Bài 3 không ghi lượt nào, bài 4 bắt đầu từ 0 với vùng đích mới. Chơi xong một lượt thì bài 4 là 1/10, bài 3 vẫn 0/10.
- Đúng sai ở mép vùng, mép vạch và sát hạn giờ kiểm bằng `tests/acceptance/AcademyLessons.test.ts`.

**Mảng tam giác sân bị thiếu trong ảnh `2026-12-22/03`** là lỗi của bộ vẽ phần mềm, không phải của trò chơi. `san-thieu-mang.mjs` dựng lại đúng góc máy đó:

| Số điểm ảnh của tam giác bị thiếu | Phần mềm (SwiftShader) | GPU thật |
|---|---|---|
| Mặt sân và nền đất thấp hơn 4 mm | 0 | 53 485 |
| Chỉ mặt sân | 53 499 | 53 485 |
| Xoay máy quay 0,002 rad | 53 511 | 53 500 |

Bộ vẽ phần mềm so độ sâu sai giữa hai mặt gần nhau ở đúng góc máy đó. Không sửa gì trong sân.

**Chạy lại** (từ gốc repo): `node production/qa/evidence/C05/2026-12-24/play.mjs 1 2 3`, `… play.mjs doi-bai`, `… san-thieu-mang.mjs` (thêm `GPU=0` để vẽ bằng phần mềm).

**Giới hạn**
- Điện thoại giả lập, chưa thử máy thật.
- Thời gian chạy bằng `__dev.runSimulation`, không phải thời gian thật. 10/10 là của kịch bản, không cho biết bài khó hay dễ.
- Chỉ so trên một GPU (D3D11). GPU điện thoại chưa thử.

## Chạy lại trên Linux, cùng ngày

Commit c3ba59b, Chrome 158 chạy ẩn, Intel UHD 730, điện thoại giả lập. Ảnh: `bang-linux.jpg`.

- Bài 1–6 đều 10/10, không có lỗi trang.
- C05-01: đổi từ bài 3 sang bài 4 khi cầu đang bay thì bài 4 bắt đầu từ 0, chơi xong một lượt là 1/10, mở lại bài 3 vẫn 0/10.
- C05-02 đến C05-07, gồm các bước sát mép và sát hạn: `AcademyLessons.test.ts` đạt trên Node 22.

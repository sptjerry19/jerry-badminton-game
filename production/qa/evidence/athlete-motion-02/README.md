# Nâng cấp vận động viên, đợt 2, 2027-01-01

**Ba mục FAIL dưới đây đã được sửa tiếp ở `../athlete-motion-03/`.**

So với đợt 1 (`../athlete-motion-01/`). Checklist từng chặng, bảng động tác, nguồn và giấy phép: `docs/athlete-motion-workflow.md`.

**Kết luận: chưa đạt AAA.** Phần làm được trên máy này đã xong. Còn ba mục chưa đạt (FAIL) và ba mục bị chặn (BLOCKED).

## Kết quả từng mục

| Mục | Kết quả | Số đo |
|---|---|---|
| Ngã cứu cầu, điểm tựa trượt ≤ 2 cm | PASS | 25,8–75,8 → 0,1–2,0 cm. Mai đúng ngưỡng 2,0 |
| Bàn tay chống khi ngã ≤ 2 cm | **FAIL** ở Mai | Mai 2,5 cm; bảy người kia ≤ 0,43 cm |
| Chân trụ trượt ≤ 2 cm, 26 động tác còn lại × 8 người | PASS | ≤ 0,2 cm; trong trận thật ≤ 1,6 cm, ở lúc nhấc chân |
| Xuyên sàn ≤ 1 cm | PASS | giày 0 cm; da khi ngã ≤ 0,53 cm |
| Mặt vợt lệch điểm chạm ≤ 2 cm | PASS | 0 cm, 93 cú chạm trong trận thật |
| Xương NaN | PASS | 0 |
| Tay vợt giật trong trận thật (độ đổi tốc độ giữa hai khung hình) | PASS | bắp tay tối đa 132° → 81°, cẳng tay 121° → 80° |
| Tay vợt giật trong bài đo từng động tác | **FAIL** | 42–48° → 55–67° ở bảy người, lớn nhất khi lên lưới; Xemesis 63° → 51° |
| Lối chơi không đổi | PASS | 4 trận cùng hạt giống, 422 cú đánh, 63 pha: thời điểm chạm, điểm rơi, tỷ số giống hệt |
| Chơi mạng, tải lại giữa trận, xem lại | PASS | 0 NaN, 0 xuyên sàn, vào lại được trận |
| Model hợp lệ (bộ kiểm Khronos) | PASS | 8 tệp, 0 lỗi; dựng lại giống từng byte |
| Ba mức chi tiết theo khoảng cách | PASS | trận đôi 761.580 → 546.266 tam giác |
| Ảnh KTX2 cho điện thoại, có dự phòng | PASS | chặn tệp KTX2 hoặc bộ giải nén thì game dùng WebP |
| Máy tính 60 FPS | PASS | đơn 59,4; đôi trung bình 58,2; p50 16,7 ms |
| Điện thoại 30 FPS, **giả lập** | PASS | đơn 52,6; đôi 37,5 |
| Không kém bản cũ ở mọi số hiệu năng | **FAIL** | xem bảng dưới |
| Test | PASS | Linux 1996/1996 |
| iPhone và Android thật | BLOCKED | cần người dùng cầm máy đo |
| Mocap VĐV thật | BLOCKED | chưa có bản quay có quyền dùng; công cụ nhập đã sẵn |
| Duyệt hình và cảm giác đánh | BLOCKED | cần người xem và chơi |

## Hiệu năng, đợt 1 → đợt 2

Chrome, i5-13400F, RTX 5060. Điện thoại là giả lập 844×390, CPU chậm 4 lần. Đủ số: `hieu-nang.json`.

| | Đơn, máy tính | Đôi, máy tính | Đơn, giả lập | Đôi, giả lập |
|---|---|---|---|---|
| FPS | 59,4 → 59,4 | 52,0 → 58,2 | 53,7 → **52,6** | 31,9 → 37,5 |
| Khung hình p95 (ms) | 17,1 → 17,0 | 17,0 → 17,0 | 24,3 → **26,7** | 42,0 → 37,8 |
| CPU mỗi khung (ms) | 1,9 → 2,0 | 2,5 → 2,7 | 12,7 → 12,8 | 19,3 → 19,5 |
| Lệnh vẽ | 162 → 160 | 234 → 230 | 162 → 160 | 234 → 230 |
| Bộ nhớ ảnh trên GPU (MB) | 300 → 266 | 325 → **414** | 410 → 222 | 482 → 234 |
| Bộ nhớ JS (MB) | 28 → 30 | 37 → 41 | 29 → **47** | 38 → **67** |
| Dữ liệu tải (MB) | 7,45 → 7,88 | 11,40 → 11,91 | 7,45 → **8,91** | 11,40 → **13,15** |

- Bộ nhớ ảnh trận đôi trên máy tính dao động 288–414 MB giữa các lần đo.
- Tới sảnh mất khoảng 1,6 giây ở cả hai bản. Thỉnh thoảng thành 3,7–3,9 giây, cũng ở cả hai: bản cũ 3/11 lần, bản mới 4/11.
- Trận đôi bản cũ khựng 1,1–1,25 giây khi đồng đội mờ đi lần đầu. Bản mới không còn.

## Test

- Linux (container `node:22-alpine`): 1996/1996.
- Windows, trong dự án: 1994/1996. `gameStore.test.ts` kiểm quyền tệp kiểu Linux nên luôn hỏng trên Windows. Một ca ping của `serverMatchmaking.test.ts` hỏng khi máy chạy cùng lúc bốn phần test và build; chạy riêng đạt 3/3.
- Kiểm kiểu, build và `test:plan` (235 ca) đạt. Không sửa test cũ. Test mới: `DrawnDive.test.ts`, `FigureDetail.test.ts`.

## Còn thấy trên hình

- Gáy Jerry và MessBa có chỗ tóc thưa; gấu áo phía sau hơi gợn.

## Các tệp

| Tệp | Nội dung |
|---|---|
| `before-after-{turn,face,hand,free}.jpg` | bốn góc, mặt, tay cầm vợt, tay tự do; cùng góc và ánh sáng, hàng trên đợt 1, hàng dưới đợt 2 |
| `video/<id>.mp4`, `<id>.txt` | 27 động tác ở tốc độ thường, rồi 6 động tác chậm bốn lần; trái đợt 1, phải đợt 2; `.txt` là mốc thời gian |
| `so-do-27x8.json` | số đo từng động tác của từng người |
| `kai.blend`, `kai-blender-4-goc.jpg` | Kai trong Blender 5.3.1 |
| `nga-cuu-cau-trong-tran.jpg` | cú ngã trong trận, từng khung hình |
| `muc-chi-tiet.jpg` | model đầy đủ cạnh model giảm tam giác, ở khoảng cách trong trận |
| `dien-thoai-ktx2-va-du-phong.jpg` | sảnh với KTX2, khi chặn KTX2, khi chặn bộ giải nén |
| `online-doi.jpg`, `online-doi-sau-tai-lai.jpg` | trận đôi qua máy chủ, trước và sau khi tải lại trang |
| `gia-lap/`, `nut-do-fps-gia-lap.jpg` | thử nút đo 30 giây trên điện thoại giả lập: 59,1 FPS, không làm chậm CPU |
| `phone/` | kết quả đo trên điện thoại thật sẽ vào đây; hiện chưa có |

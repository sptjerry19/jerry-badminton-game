# Nâng cấp vận động viên, đợt 3, 2027-01-01

Sửa ba mục FAIL của đợt 2 (`../athlete-motion-02/`). Mốc so sánh vẫn là đợt 1 (`../athlete-motion-01/`).

**Kết luận: hai mục đã đạt. Mục thứ ba đạt ở mọi số, trừ bộ nhớ JS.** Chưa gọi là AAA: iPhone thật, mocap và duyệt hình vẫn bị chặn.

## Ba mục đã sửa

| Mục | Đợt 1 | Đợt 2 | Nay | Kết quả |
|---|---|---|---|---|
| Khớp giật nhiều nhất trong bài đo từng động tác, 7 người | 42–48° | 55–67° | 40,6–41,6° | PASS |
| Như trên, Xemesis | 63,4° | 51,2° | 40,6° (có cầu bay tới: 43,2°) | PASS |
| Bàn tay chống của Mai khi ngã, ≤ 2 cm | | 2,5 cm | 0 cm | PASS |
| Hiệu năng điện thoại giả lập không kém đợt 1 | | kém | hơn hoặc bằng, trừ bộ nhớ JS | **FAIL** ở bộ nhớ JS |

Từng động tác riêng: trung bình 27 động tác thấp hơn đợt 1 ở cả tám người (21–24° so với 24–28°). Cú ngã, cú tạt và vài động tác khác vẫn cao hơn chính nó ở đợt 1, nhiều nhất là cú ngã: 19–23° → 41–42°, ở mũi giày và ngón tay.

## Điện thoại giả lập, đợt 1 → nay

Chrome, 844×390, CPU chậm 4 lần, máy rảnh, đo xen kẽ hai bản, ba lần mỗi bản. Số là trung bình.

| | Đơn | Đôi |
|---|---|---|
| FPS | 54,2 → 57,6 | 36,6 → 41,1 |
| Khung hình p95 (ms) | 25,4 → 22,0 | 33,6 → 33,1 |
| CPU mỗi khung (ms) | 12,3 → 11,4 | 17,1 → 17,2 |
| Lệnh vẽ | 162 → 153 | 234 → 223 |
| Dữ liệu tải (MB) | 7,45 → 7,45 | 11,40 → 10,6–10,7 |
| Ảnh trên GPU (MB) | 410 → 204 | 482 → 212 |
| Bộ nhớ JS (MB) | 29 → **37** | 38 → **53** |
| Tổng bộ nhớ các tiến trình Chrome (MB) | 1.349–1.466 → 1.095 | 1.630–1.654 → 1.100–1.113 |

Bộ nhớ JS cao hơn vì ảnh KTX2 được giữ lại cho cả sảnh lẫn trận, và để vẽ lại khi trình duyệt mất GPU. Ảnh WebP cũ nằm ngoài vùng JS nên không được tính vào số này.

Máy tính, đợt 1 → nay: đơn 59,4 → 60 FPS, đôi 52,3 → 58,2 FPS; tải 7,45 → 7,34 và 11,40 → 10,63 MB. Bộ nhớ JS 28 → 31 và 38 → 41 MB. Tới sảnh mất 1,5 giây, thỉnh thoảng 3,5–4,6 giây ở cả hai bản.

## Các mục khác, đo lại trên bản này

| Mục | Kết quả | Số đo |
|---|---|---|
| Chân trụ trượt ≤ 2 cm | PASS | ≤ 0,2 cm |
| Chân trượt khi ngã ≤ 2 cm | PASS | ≤ 0,5 cm; Mai 2,0 → 0,3 |
| Bàn tay chống, cả tám người | PASS | 0 cm |
| Xuyên sàn ≤ 1 cm | PASS | giày 0; da khi ngã ≤ 0,53 cm |
| Mặt vợt lệch điểm chạm ≤ 2 cm | PASS | 0 cm, 67 cú trong trận thật |
| Tay vợt giật trong trận thật | PASS | bắp tay tối đa 132° → 63°, cẳng tay 121° → 54° |
| Lối chơi không đổi | PASS | 4 trận cùng hạt giống giống hệt đợt 1 |
| Model hợp lệ (bộ kiểm Khronos) | PASS | 8 tệp, 0 lỗi; dựng lại giống từng byte |
| Test | PASS | Linux 1996/1996 |
| iPhone và Android thật | BLOCKED | cần người dùng cầm máy đo |
| Mocap VĐV thật | BLOCKED | chưa có bản quay có quyền dùng |
| Duyệt hình và cảm giác đánh | BLOCKED | cần người xem và chơi |

Chơi mạng và xem lại không đo lại trong trình duyệt ở đợt này; các test tự động của hai phần đó đạt.

## Đã đổi gì

- `src/player/motion/Presentation.ts`, `Strokes.ts`: tay vợt vào điểm chạm từ từ hơn, mũi giày và cú giao cao đổi tốc độ chậm hơn.
- `src/player/motion/Dive.ts`: bàn tay mở trước khi chạm sàn và nhấc lên trước khi rời; tay chống và giày đang nằm giữ hướng theo sân khi thân xoay.
- Ảnh KTX2: ảnh mặt 1024, còn lại 512. `HumanTextures.ts` đóng bộ giải nén sau 2 giây rảnh.
- GLB làm tròn tới 0,03 mm. Lần đầu làm tròn cả vợt khiến trận cùng hạt giống khác đi; nay các điểm ngoài cùng của vợt giữ nguyên.
- Vòng ngắm, vạch đánh dấu, vải hàng rào vẽ một lượt thay vì hai, hình không đổi.
- `tests/DrawnDive.test.ts` (test mới của đợt 2): siết ngưỡng bàn tay 3 → 1 cm và giày 2,1 → 1,2 cm.

## Test trên Windows

1994/1996 trong dự án, lúc máy đang quay video. `gameStore.test.ts` kiểm quyền tệp kiểu Linux nên luôn hỏng. Một ca của `serverReplay.test.ts` hỏng vì máy quá tải; chạy riêng đạt 3/3 lần.

## Các tệp

| Tệp | Nội dung |
|---|---|
| `video/<id>.mp4`, `<id>.txt` | 27 động tác, rồi 6 động tác chậm bốn lần; trái đợt 1, phải nay |
| `nga-cuu-cau.jpg` | cú ngã của Kai (hai hàng trên) và Mai (hai hàng dưới); mỗi cặp: trái đợt 1, phải nay |
| `dien-thoai-tran-doi-gia-lap.png` | trận đôi trên điện thoại giả lập |
| `so-do-27x8.json` | số đo từng động tác, khi không có cầu và khi có cầu bay tới |
| `hieu-nang.json` | mọi lần đo hiệu năng và bộ nhớ |
| `phone/` | kết quả đo trên điện thoại thật sẽ vào đây; hiện chưa có |

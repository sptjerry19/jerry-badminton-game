# Chuyển động vận động viên, trước và sau, 2027-01-01

Checklist từng chặng và bảng động tác: `docs/athlete-motion-workflow.md`.

- `truoc-sau-kai-*.jpg`: cùng góc, ánh sáng, thời điểm; hàng trên là bản cũ.
- `video/`: bên trái bản cũ, bên phải bản mới; tốc độ thường rồi chậm bốn lần. Kai đủ 27 động tác, bảy người còn lại có thế chờ, bật nhảy đập, lên lưới, phông cầu.
- `tam-nguoi-*.jpg`, `sanh-*.jpg`, `online-*.jpg`, `xem-lai.jpg`: tám nhân vật, sảnh, chơi mạng, xem lại trận.

## Số đo

| | Bản cũ (Kai) | Bản mới (8 người) | Giới hạn |
|---|---|---|---|
| Chân trụ trượt khi di chuyển và đánh | 15–60 cm | ≤ 0,2 cm, 27 động tác; ≤ 1,0 cm, trận thật | 2 cm |
| Giày xuyên sàn | tới 3,1 cm | 0 cm | 1 cm |
| Mặt vợt lệch điểm chạm | 0 cm | 0 cm | 2 cm |
| Cẳng tay lật trong một khung hình | 138–158° | không còn; khớp đổi tốc độ nhiều nhất 42–48° (Xemesis 63°) | |
| Xương NaN | 0 | 0 | 0 |

Trận thật gồm đơn, đôi, tay trái; đôi qua máy chủ thật kèm tải lại trang giữa trận; xem lại một trận 21–19. Trong trận thật, khớp tay vợt đổi tốc độ tới 94° ngay lúc vung.

Bản cũ đo bằng hai điểm cố định trên xương cổ chân, bản mới đo bằng lưới giày thật.

## Hiệu năng

Bản build của hai phiên bản, Chrome, i5-13400F, RTX 5060. Số đầy đủ: `hieu-nang.json`.

| | FPS | CPU mỗi khung (ms) | Lệnh vẽ | Bộ nhớ JS |
|---|---|---|---|---|
| Đơn 1920×1080 | 59,4 → 59,4 | 1,7 → 1,9 | 164 → 162 | 28 → 28 MB |
| Đôi 1920×1080 | 53,1 → 52,6 | 2,3 → 2,7 | 236 → 234 | 36 → 38 MB |
| Đơn, giả lập điện thoại, CPU chậm 4 lần | 55,7 → 54,4 | 12,1 → 12,8 | 164 → 162 | 29 → 29 MB |

Tải trang tới sảnh: khoảng 1,5 giây ở cả hai bản, 5 lần mỗi bản. Dữ liệu tải tới hết trận đơn: 7,38 → 7,45 MB.

## Test

1979/1980. Ca hỏng `tests/online/gameStore.test.ts` kiểm quyền tệp kiểu Linux, hỏng trên Windows từ trước. Test mới: `PlayerMotion.test.ts`, `AthleteRig.test.ts`. Trong `PlayerMotion.test.ts`, trận cùng hạt giống cho kết quả giống hệt khi có và không có lớp vẽ mới.

## Chưa đạt

- Chưa thử iPhone, Android thật. Số điện thoại ở trên là giả lập trên máy tính.
- Ngã cứu cầu vẫn là động tác cũ, thân lướt 26–76 cm.
- Động tác dựng tay, không có mocap.

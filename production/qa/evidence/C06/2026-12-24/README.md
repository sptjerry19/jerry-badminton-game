# C06 · Học viện bài 7–12 · quan sát 2026-12-24

Chrome 158 không giao diện, vẽ bằng GPU thật, điện thoại giả lập 844x390, chạm qua CDP, vào từ menu Học viện.

| Tệp | Quan sát |
|---|---|
| `bai-07` … `bai-12` | Làm đúng câu gợi ý trên sân, cả sáu bài đạt 10/10 |
| `lo-trinh.json`, `lo-trinh-sau-bai-*` (C06-07) | Khách mới chơi đủ 12 bài: bài 1–6 đúng 6/10, tải lại còn 6 sao, bài 7 mở và bài 8 khóa. Bài 7–12 đúng 8/10, tải lại còn 18 sao, không trỏ tới bài 13 |
| `choi-lai*` (C06-08) | Có sẵn 2 sao, 8/10, 170 km/h. Chơi lại 6/10 thì giữ nguyên kỷ lục. Đạt 10/10 thì lên 3 sao, tổng chỉ tăng 1 |
| `tap-loi*` (C06-09) | Bài 8 đúng 8/10, một quả ngoài tầm bên trái và một quả thật sự không qua lưới. Hiện đúng hai lỗi kèm lời khuyên, tập lại cả hai, hồ sơ lưu không đổi |
| `pc.json` | Bài 7 trên PC: bấm Space cùng E ngay khi cầu bắt đầu rơi, đạt 4/4 |
| `vung-cuoi-san-*` | Vùng cuối sân nhìn từ xa trên cả ba sân, có viền sáng và bốn cột |

**Bài 7, cảm ứng.** Cầu lên tới 5,6 m. Chạm Nhảy ngay lúc cầu bắt đầu rơi thì đáp đất trước cầu. Chạm khi cầu còn dưới 3,25 m thì cầu vào lưới, mà câu gợi ý cũ bảo đợi "gần tới đầu". Câu mới bảo chạm khi cầu rơi được nửa đường tới đầu.

**Chạy lại** (từ gốc repo): `node production/qa/evidence/C06/2026-12-24/play.mjs 7 8 9`, `… lo-trinh.mjs moi 1 2 3` rồi `4 5 6`, `7 8 9`, `10 11 12`, `… lo-trinh.mjs choi-lai`, `… lo-trinh.mjs tap-loi`, `… pc.mjs`.

**Giới hạn**
- Điện thoại giả lập, chưa thử máy thật. Thời gian chạy bằng `__dev.runSimulation`. 10/10 là của kịch bản.
- `tap-loi` tắt "Hỗ trợ khi tập" trong Cài đặt. Khi bật, trò chơi gần như luôn nâng cầu qua lưới, nên lỗi này rất hiếm ở bài 8. Độ tản của cú đánh là ngẫu nhiên: kịch bản cố ý đánh trễ ở các lượt chẵn cho tới khi có một quả vào lưới, nên có lần chạy phải thử lại.
- Kỷ lục tốc độ mới 180 km/h của C06-08 chỉ kiểm bằng test. Trên cảm ứng cú nhanh nhất đo được ở lần này là 129 km/h.
- Ba ảnh `vung-cuoi-san-*` đặt người chơi, điểm ngắm và sân bằng mã để chụp cùng một góc.
- Các bước mép vùng và sát hạn giờ kiểm bằng `tests/acceptance/AcademyLessons7to12.test.ts`.

## Chạy lại trên Linux, cùng ngày

Commit c3ba59b, Chrome 158 chạy ẩn, Intel UHD 730, điện thoại giả lập (`pc.mjs` chạy trên PC). Ảnh: `bang-linux.jpg`.

- Bài 7–12 đều 10/10. Bài 7 trên PC đạt 4/4. Không có lỗi trang.
- C06-07: khách mới đi hết 12 bài. Tải lại sau bài 6 còn 6 sao, bài 7 mở, bài 8 khóa. Tải lại sau bài 12 còn 18 sao, không trỏ tới bài 13.
- C06-08: chơi lại 6/10 giữ kỷ lục 8/10 và 170 km/h; đạt 10/10 thì tổng chỉ tăng 1 sao. Mốc 180 km/h vẫn chỉ kiểm bằng test.
- C06-09: hiện đúng hai lỗi, tập lại cả hai đều đạt, vẫn 8/10 và 2 sao.
- C06-01 đến C06-06, gồm các bước sát mép và sát hạn: `AcademyLessons7to12.test.ts` đạt trên Node 22.

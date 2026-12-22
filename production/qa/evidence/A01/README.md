# A01 · Baseline bản game

- Checkout Windows: `e62413f2eb1b14ae0ab105b6143404642b3dede6`, có thay đổi chưa commit. SHA-256 trước/sau chuỗi typecheck → test → build giống nhau: `81AABC0A9AFA83538FF0F30A5C0CFEFFE899A13FA576FE3BB87A1EA010ADC42B`. Phạm vi fingerprint: tất cả file trong src, tests, public, scripts và package.json, package-lock.json, index.html, vite.config.ts, tsconfig.json; xếp theo đường dẫn, băm từng file sau đó băm danh sách.
- Windows 11 Pro build 26200; i5-13400F, RTX 5060, khoảng 32 GB RAM. Node v24.14.0, npm 11.9.0, Vite 8.4.4, Vitest 5.1.2.
- `baseline.log` ghi lại kết quả quan sát; `test-names.txt` liệt kê từng assertion từ báo cáo JSON của lượt chạy 291/291. `git-status.txt` được ghi ở thời điểm thu thập evidence sau baseline; không coi đây là danh sách preflight của lượt 291 nếu đã có thay đổi A02.
- Typecheck, 43 file / 291 ca (0 bỏ qua), build và preview đều chạy được. Đối chiếu theo nhóm file và thời điểm sửa: 41 file cũ có đúng 271 tên; hai file mới là Gameplay.test.ts (18 ca, 01:10:16) và Practice.test.ts (2 ca, 01:10:37); file cũ sửa gần nhất lúc 00:38:31. Tên trong test-names.txt được tái dựng từ lượt chạy hiện tại, không phải log tên lịch sử độc lập. Không phát hiện ca bị bỏ qua trong lượt 291.
- `npm run test:plan` đọc 207 ca, 44 mục và 7 ID có tham chiếu trong Vitest; đây là kiểm tra cấu trúc, không phải bằng chứng 207 ca đã pass.
- Preview được dựng vào thư mục tạm và phục vụ trên loopback; không ghi đè dist của dự án. Có cảnh báo bundle trên 500 kB, không phải lỗi build. Tái lập trong thư mục trống bằng npm ci --offline theo lockfile, chép đúng nguồn đã đối chiếu SHA và chạy lại typecheck, 291 test, build. SHA-256 JS cuối giống hệt bản preview đã thử.

## Tiến độ kiểm thử

| Mã | Kết quả đã chứng minh |
| --- | --- |
| A01-01 | Typecheck/test/build và menu/in-game trên preview PASS. 271 tên được tái dựng theo mốc file; xem giới hạn nguồn ở trên. |
| A01-02 | Dev: ready=true, có Kai và Mai. Production: kiểm trực tiếp typeof window.__dev trước và sau khi bấm Đấu với máy, giá trị undefined cho những cấu hình được ghi trong production-smoke.json. |
| A01-03 | PASS trên Chrome 158.0.8127.108 và Edge 159.0.4402.55 ở 1366×768 và 1920×1080. Đủ 36 ảnh PNG được kiểm tra kích thước: 4 trạng thái trận + 5 chế độ tập ở mỗi cấu hình. |

Mỗi trận đi từ sảnh tới 0–11 qua giao thật bằng chuột và không đỡ cầu, sau đó bấm Đấu lại và xác nhận 0–0, không còn lớp kết quả. Không ép điểm hoặc dùng dev hook trên production. Năm bài tập đều hiện số lượt/tốc độ và không hiện tỷ số. Lượt Edge 1920×1080 vào tập tự do phải mở trang mới sau timeout ở lần tải lại; lượt thay thế đã qua. Không có pageerror trong các tuyến đã xác nhận. Xem production-smoke.json và screenshots/ để tái kiểm.
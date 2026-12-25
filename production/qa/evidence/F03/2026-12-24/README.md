# F03 · Bảng xếp hạng và hồ sơ, kèm phần ghi điểm của F02 · 24/12/2026

Đo trên Chrome headless, máy Linux có GPU: A trên trang 1280×720, Kai trên trang giả lập cảm ứng 844×390. Máy chủ trận là bản build thật với tệp SQLite thật; giao diện chạy từ mã nguồn qua Vite; API Jbam là bản giả. **Chưa thử trên điện thoại thật, qua nginx hay với API Jbam thật.**

| Tệp | Nội dung |
|---|---|
| `ho-so-minh-1280x720.jpg` | A xem hồ sơ của mình: ảnh, cấp 9, hạng, thống kê, thành tích. |
| `quyen-xem-1280x720.jpg` | A đổi quyền xem thành tích bằng phím; bốn dòng lịch sử. |
| `bang-trang-1-844x390.jpg`, `bang-trang-2-844x390.jpg` | Hai trang của bảng, Kai hạng 25 ở dòng riêng. |
| `ho-so-nguoi-khac-844x390.jpg` | Kai mở hồ sơ A từ bảng. |
| `nguoi-an-ten-844x390.jpg` | Lịch sử công khai của Bình; người đang ẩn lịch sử của họ hiện là "Người chơi ẩn tên". |
| `mua-1-1280x720.jpg` | Mùa cũ. |
| `toc-do-dap-1280x720.jpg` | Bảng đập nhanh nhất, đánh đôi. |
| `chua-co-ban-844x390.jpg`, `jbam-khong-tra-loi-844x390.jpg` | Chưa có bạn; Jbam không trả lời. |
| `bai-hoc-1280x720.jpg` | Bảng bài học khi bật thử công tắc `ACADEMY_BOARD`. |
| `f03.mjs` | Cách chạy lại; in kết quả từng phép kiểm. |

## Kết quả

- **F02-05**: `tests/online/serverRanked.test.ts`: lỗi ở bước ghi phía sau thì không còn dấu vết nào; gửi lại ba lần, hoặc từ hai kết nối tới cùng tệp, chỉ tính một lần, 1516 và 1484.
- **F02-06**: cùng tệp: bot, phòng riêng, đấu thường, câu lạc bộ, giải đấu và trận rank bị hủy không đổi điểm hay sổ. Kết quả bài tập không có đường nào vào điểm xếp hạng.
- **F03-01**: kiểm thử và trình duyệt: 20 người khác nhau trên hai trang, người đạt trước ở hạng 10, tải lại cả hai trang không đổi, Kai hạng 25 không thay ai.
- **F03-02**: kiểm thử và trình duyệt: A, B, C lần lượt đứng đầu; chưa có bạn có lời riêng; kết bạn C thì chỉ có C và mình. D không có vì cơ sở dữ liệu chỉ chứa người chơi của máy chủ này, không có máy chủ Y nào được dựng.
- **F03-03**: kiểm thử và trình duyệt: 170, 215, 230 km/h đúng người dù cùng dùng Kai; hồ sơ A 3/4, 75%, chuỗi 1, tốt nhất 2, đủ bốn dòng.
- **F03-04**: **đạt một phần.** Kỷ lục 10/10 trên máy không lên bảng và vẫn còn trong Học viện; một mã phiên gửi hai lần cho một dòng 8/10. Nhưng Học viện chưa gọi các phiên này, và máy chủ chỉ kiểm được tài khoản, một kết quả mỗi phiên và thời gian, không kiểm được cú đánh. Vì vậy bảng này tắt sẵn.
- **F03-05**: kiểm thử và trình duyệt: phản hồi thô cho người lạ không có lịch sử hay thành tích đã ẩn. Đổi một mục chỉ gửi mục đó, nên máy mở từ trước không mở lại mục máy kia vừa ẩn. Lịch sử công khai của người khác không nêu tên hay mã của ai đang ẩn lịch sử.
- **Bàn phím**: lật trang giữ tiêu điểm ở nút vừa bấm; sau khi lỗi hoặc thử lại, tiêu điểm vẫn ở trong khu online và Escape về sảnh. Kiểm bằng phím trên trang 844×390.

## Giới hạn

- Điểm của 25 người, mùa 1 và cấp 9 do bài thử ghi thẳng vào cơ sở dữ liệu. Bốn trận đôi thường và ba trận đôi xếp hạng đi qua sổ của máy chủ, từ tệp lịch sử, không phải trận chơi thật.
- Phiên bài học được gửi bằng HTTP từ bài thử, giờ bắt đầu được lùi 5 phút.
- "Kết bạn C" là đổi danh sách của Jbam giả.

## Chạy lại

Từ gốc repo, cần `PLAYWRIGHT_CORE` trỏ tới `playwright-core/index.mjs`:

```bash
npm run build:server
```

```bash
PORT=5741 CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" node production/qa/evidence/F03/2026-12-24/f03.mjs
```

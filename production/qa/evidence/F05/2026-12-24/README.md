# F05 · Phụ kiện, hiệu ứng, nhiệm vụ, thư và sự kiện · 24/12/2026

Đo trên Chrome headless, máy Linux có GPU, 1280×720 và giả lập cảm ứng 844×390. Máy chủ trận là bản build thật; API Jbam là bản giả. **Chưa thử trên điện thoại thật, qua nginx hay với API Jbam thật.**

| Tệp | Nội dung |
|---|---|
| `bang-dau-bon-nhan-vat.jpg` | Băng đầu trên bốn nhân vật: trước, hai bên, sau. |
| `bang-tay-va-tat.jpg` | Băng tay ở tay cầm vợt (Mai thuận trái) và tất, nhiều góc. |
| `mau-con-lai.jpg` | Màu thứ hai của ba phụ kiện và dáng cả người. |
| `sau-hieu-ung.jpg` | Hai vệt cầu, hai cú đập, hai kiểu ăn mừng trong phần xem trước. |
| `cua-hang-*.jpg`, `trang-bi-*.jpg`, `sanh-deo-phu-kien-1280x720.jpg` | Xem trước, trang bị, và sảnh khi đã đeo. |
| `sanh-844x390.jpg` | Sảnh khi chưa đăng nhập, nút thư và nút sự kiện đã mở. |
| `dap-va-vet-cau-1280x720.jpg`, `an-mung-1280x720.jpg` | Hiệu ứng trên sân. Cú đập và điểm do bài thử gọi để chụp đúng lúc, không phải pha đấu thật. |
| `nhiem-vu-*.jpg`, `su-kien-dang-mo-844x390.jpg`, `hop-thu-844x390.jpg`, `cai-dat-844x390.jpg` | Ba phần mới của Khu online và ba công tắc hiệu ứng. |
| `f05.mjs`, `items.mjs`, `wiring.mjs` | Kịch bản với máy chủ, ảnh gần từng món, và phép kiểm ai đánh thì hiện hiệu ứng của ai. |

## Kết quả

- **F05-01**: xem trước đúng món, hộp xác nhận đúng tên và giá; hủy cả bốn lần ví không đổi. Mua đủ thì ví về 0, mỗi món một giao dịch, sảnh hiện đủ bốn. Trình duyệt dùng giá thử của danh mục thật (300, 400, 350, 900 xu); giá 10, 20, 30, 40 của ca này ở `tests/online/serverRewards.test.ts`.
- **F05-02**: đồng hồ máy nhanh 7 ngày vẫn thấy kỳ của máy chủ; giờ làm mới là 00:00 UTC theo giờ của máy. Hai mốc Chủ nhật và thứ Hai kiểm bằng đồng hồ giả trong `serverRewards.test.ts`, không phải trong trình duyệt.
- **F05-03**: hai trình duyệt cùng nhận 10, 30 và 100 xu: đúng ba dòng trong sổ, cả hai hiện đã nhận, đăng nhập lại vẫn vậy. Số trận thắng do bài thử ghi thẳng vào cơ sở dữ liệu.
- **F05-04**: nút tham gia tự hiện khi đến giờ, một lần ghi danh, một lần quà. Mốc 09:00, 09:59:59, 10:00 và giờ 16:00–17:00 ở UTC+7 có trong bài kiểm thử.
- **F05-05**: mười pha cùng seed (có đập nhảy, đỡ đập, cứu sát vạch, chạm lưới) cho cùng lúc chạm, người đánh, điểm rơi, phán quyết và tỷ số khi mặc mặc định, mặc đủ mọi món, và tắt hiệu ứng: `tests/acceptance/OutfitEffects.test.ts`. Người đánh là máy, chạy không có hình.
- **Sảnh**: nút thư mở "Hộp thư", nút "Sự kiện" mở mục Nhiệm vụ với phần sự kiện ở trên cùng. Chưa đăng nhập thì cả hai dẫn tới lời mời đăng nhập, đăng nhập xong vào đúng mục. Bấm Esc thì tiêu điểm về nút đã bấm. Cửa sổ dọc 420×800 không có nút nào bị che.
- **Hàng nhãn của kho đồ và cửa hàng**: một hàng cuộn ngang, cao từ 40 px, chữ từ 13 px (trước đó 25,7 px và 8,9 px ở 844×390). Nhãn đang chọn luôn trong khung, đi bằng bàn phím cũng vậy.
- **Quà là món đã có**: thư nói rõ trước khi nhận và không báo là đã nhận món đó. Không đổi thành xu.

## Cách hoạt động

- Băng tay và tất là nhuộm lại bề mặt có sẵn của mẫu: không thêm lượt vẽ và không thể xuyên hình. Băng đầu thêm một lượt vẽ cho nhân vật đang đeo. Hạt của vệt cầu thêm một lượt vẽ khi đang bay; cú đập và ăn mừng dùng chung kho hạt có sẵn.
- Máy chọn giảm chuyển động thì hiệu ứng của món đồ không hiện khi đấu, và cửa hàng nói rõ điều đó.

## Giới hạn

- Trận online chưa gửi trang phục của người khác, nên mỗi người chỉ thấy phụ kiện và hiệu ứng của chính mình.
- Lựa chọn "Xếp hạng · chưa mở" trong Chơi ngay vẫn khóa vì máy chủ chưa có hàng chờ xếp hạng. Bảng xếp hạng xem được trong Khu online.
- Khung thử đồ chỉ có Kai, như trước; ảnh bốn nhân vật ở trên vẽ bằng khung đó.
- Sảnh không có cầu, nên vệt cầu chỉ bay qua một lần khi mở sảnh.
- Giá và phần thưởng là số thử, chờ chủ dự án quyết.

## Chạy lại

Từ gốc repo, cần `PLAYWRIGHT_CORE` trỏ tới `playwright-core/index.mjs`:

```bash
npm run build:server
```

```bash
PORT=5771 CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" node production/qa/evidence/F05/2026-12-24/f05.mjs
```

Thay `f05.mjs` bằng `items.mjs` hoặc `wiring.mjs` để chạy hai kịch bản còn lại; hai kịch bản này không cần máy chủ trận.

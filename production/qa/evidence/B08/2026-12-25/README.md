# B08 · Nghiệm thu bản desktop, 2026-12-25

Chạy lại trên mã đã gộp (`c3f4358`; riêng phần sân của B08-02 cần bản sửa `Game.openCourt` làm sau đó), Windows 11, RTX 5060, 1280×720, trình duyệt chạy ẩn, bản dev của Vite, không có Jbam. Edge 159.0.4402.55 và Chrome 158.0.8127.108.

| Ca | Edge | Chrome |
|---|---|---|
| B08-01 · 12 cặp nhân vật × sân | Đạt 12/12 | Đạt 12/12 |
| B08-02 · Thiếu model Bona | Đạt | Đạt |
| B08-02 · Không mở được Professional Arena | Đạt sau khi sửa | Đạt sau khi sửa |
| B08-03 · Giữ bộ đồ khi đổi người | Đạt | Đạt |

Số liệu: `matrix-*.json`, `recover-*.json`. Ảnh: `edge-*.jpg` (12 ô mỗi bảng: giao, ba biên, nhảy đập, đấu lại), `chrome-12-cap.jpg`, `*-phuc-hoi-va-bo-do.jpg`. Đã xem từng bảng bằng mắt.

## Khác lần 2026-12-24

- Chụp thêm biên phải và biên sau. Chờ máy quay đứng yên rồi mới đo và chụp: trước đây có ảnh chụp khi máy quay còn đang đuổi theo người.
- Đo cắt xuyên ở ba biên. Thân cách vật cảnh gần nhất ít nhất 0,147 m. Vợt vươn qua phía trên bảng quảng cáo khoảng 0,15 m nhưng không chạm. Thử ngược, đẩy người thêm 0,4 m vào bảng, thì phép đo báo lỗi đúng.
- Lúc nhảy đập, vợt của Jerry, Bona, Kai không thấy trong ảnh vì ở trước người 0,9 m và bị đầu che; vợt vẫn được vẽ (`smashView.racket`). Mai thuận tay trái nên thấy vợt.

## Phần sân của B08-02

Sân dựng bằng mã, không có tệp bắt buộc: chặn mọi tệp mang tên Professional Arena thì trận vẫn mở đúng sân. Vì vậy `san-loi.mjs` ép bước dựng sân ném lỗi thay cho việc làm thiếu tệp.

Lần chạy đầu trượt: game im lặng đứng ở sảnh, không báo gì. Đã sửa: `Game.openCourt` dựng sân trước khi đụng tới trận, hỏng thì về sảnh và báo "Không mở được sân … Bấm Chơi ngay để thử lại, hoặc chọn sân khác" (`edge-san-loi.jpg`). Chạy lại trên Edge và Chrome (`san-loi-*.json`):

- Lúc hỏng: ở sảnh, không mở trận, sân cũ còn nguyên, tỉ số 0–0.
- Bấm Chơi ngay lại: đúng một trận trên Professional Arena.
- Đổi sang Jerry Outdoor: đúng một trận trên sân đó.
- Hỏng ngay sau màn tải nhân vật: cũng về sảnh kèm thông báo.

## Giới hạn

- Phím, chuột và nút là của trình duyệt thật; nhịp mô phỏng, cầu bổng cho cú đập và tỉ số 10–6 do kịch bản đặt.
- Đo che khuất ở lúc giao, trong pha cầu và ba biên, không quét mọi góc máy. Ở biên phải của Jerry Outdoor và Professional Arena, khán giả gần chiếm khoảng một phần tư khung hình nhưng không che người hay cầu.

## Chạy lại

Từ gốc repo, Node ≥ 22.12, đặt `PLAYWRIGHT_CORE`; `CHANNEL=msedge` hoặc `chrome`; `SHOTS=<thư mục>/edge` (`edge-r` cho `recover.mjs`, tương tự với `chrome`); `REPORT=matrix-edge.json`. Rồi `node matrix.mjs`, `node recover.mjs`, `node san-loi.mjs`, `python sheets.py <thư mục> <thư mục này>` (cần Pillow). Đặt `JBAM_API_TARGET` vào cổng trống để không chạm Jbam đang chạy.

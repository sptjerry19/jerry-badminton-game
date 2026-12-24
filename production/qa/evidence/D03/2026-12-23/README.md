# Máy chủ nhiều tiến trình (2026-12-23)

> Kết quả này đo trên máy chủ nhiều tiến trình ở commit `e5dcd97` (nhánh `feature/play-online`). Khi gộp, dự án dùng máy chủ nối với Jbam trong `server/`, nên mã và lệnh nhắc dưới đây chỉ có ở commit đó.

Chạy `npm run server` và `npm run dev`, hai trang Chrome tự chơi qua `d03.html`.

- `waiting.png`: mã phòng và liên kết mời. `player-a.png`, `player-b.png`: hai bên sau pha đầu, cùng tỷ số và người giao.
- Người thứ ba bị từ chối, mã sai được báo, một bên rời thì bên kia được báo. Không có lỗi console.

Tải trên i3-14100 (4 nhân, 8 luồng), 3 tiến trình, người chơi giả lập chạy cùng máy, mỗi lượt đo 8 giây:

| Phòng | Người | Khoảng cách snapshot p95 | p99 | CPU mỗi tiến trình trận | RAM mỗi tiến trình |
|---|---|---|---|---|---|
| 80 | 160 | 55 ms | 60–61 ms | khoảng 64% một nhân | – |
| 120 | 240 | 58 ms | 62–68 ms | khoảng 68% một nhân | khoảng 133 MB |

Chuẩn là 50 ms. Không có kết nối nào rớt và không có cảnh báo quá tải. Chưa thử mạng thật, chưa chạy nhiều giờ, chưa đo trên laptop.

## Phím E và hỗ trợ đỡ cầu cho phía B

- `SwingSystem` và `TimingCue` giờ dùng cùng một luật cho hai phía. Các ca liên quan trong `tests/SwingSystem.test.ts` và `tests/RallyStroke.test.ts` chạy trên cả hai phía.
- Trình duyệt: phía B bấm phím E thật, trận ghi nhận `halfSmash` và `jumpSmash` của B (`player-b-smash.png`).
- Hai người chơi máy giống nhau, 1.974 pha không giao diện: A thắng 1.005, B thắng 969 (50,9%, sai số chuẩn 1,1%). Không thấy lệch phía. Chưa đo với người chơi thật.

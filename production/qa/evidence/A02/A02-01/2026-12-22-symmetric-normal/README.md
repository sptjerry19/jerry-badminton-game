# A02 · Bot Vừa đối xứng và ép góc (2026-12-22)

**Kết quả: ĐẠT, sát ngưỡng.** `scripts/benchmark-normal-rally.mjs`, Chromium headless, Node 22.22.1, Linux. Seed 314159, 180 giây, 21.600 tick. Ba lượt giống hệt nhau: 15 pha kết thúc, cả 15 pha có từ 4 chạm. Mốc trước: 2/25.

- Số chạm: 5 × 7 pha, 6 × 3, 7 × 1, 8 × 1, 9 × 2, 10 × 1. Kết thúc: 14 `in`, 1 `body`. Không còn pha dưới 4 chạm nên không có nhóm lỗi để phân loại ở A02-02.
- Seed khác, mô phỏng không giao diện (seed không dùng khi chỉnh): 42807 và 75521 đạt 18, 201–208 đạt 16–18.
- `hitRadius` .20, `reachX` .35, `reachY` .30, `reachZ` .25 không đổi.

## Nguyên nhân

1. Bên `near` của autoplayer chạy logic cũ, bên `far` chạy `rallyAssist`. Logic cũ lao người vào giao ngắn, chạm sớm khoảng 190 ms rồi đánh ra ngoài. 20/25 pha kết thúc do `near`.
2. Khi cả hai bên dùng `rallyAssist`, bot Vừa chỉ trả cầu an toàn, không pha nào kết thúc trong 180 giây.

## Thay đổi

`BotBrain` tính theo hệ quy chiếu của người đánh nên chạy được ở cả hai bên. Sau một cú dựng cầu, bot Vừa tạt (90%) hoặc bỏ ngắn (10%) vào góc trống. Thông số ở `config.bot.rallyAssist.pressure`.

## Giới hạn

- Benchmark là bot đấu bot. Chưa có người chơi thử để đánh giá độ khó mới của bot Vừa.
- Với cùng đối thủ giả lập (bot logic cũ, 8 seed), bên đó thắng 31% điểm trước bot Dễ, 20% trước bot Vừa và 11% trước bot Khó. Trước thay đổi: Vừa 33%, Khó 30%.

## Sửa bot Khó (cùng ngày)

- `halfSmash` vướng lưới: bot dự tính chạm cầu ở 1,62 m nhưng chạm thật ở 1,38 m. `computeOutcome` giờ nâng cú đập đứng qua mép lưới cho cả bot có hỗ trợ, như với người chơi.
- Bỏ lỡ cầu bổng: bot Khó dùng chung trần độ cao 1,5 m với bot Vừa, thay cho 1,65 m.
- Bot Vừa thắng bot Khó 60/154 điểm (38%, 8 seed). Trước khi sửa là 112/121 (93%). Benchmark A02 không đổi.

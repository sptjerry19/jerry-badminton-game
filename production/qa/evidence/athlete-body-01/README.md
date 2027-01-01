# Thân hình, dáng đứng và tay vợt, 2027-01-01

- `poses-before-after.jpg`: hàng 1 trước, hàng 2 sau, hàng 3 mặc Áo Nắng Hè. Cùng camera và tư thế; riêng cột 1 là dáng đứng ở sảnh, trước và sau khác nhau.
- `lobby-before-after.jpg`: sảnh, trái trước, phải sau. `lobby.jpg`, `match.jpg`: chụp từ game trong dự án sau khi áp dụng.
- `roster-front.jpg`, `roster-smash.jpg`, `portraits.jpg`: cả tám nhân vật.
- Cẳng tay xoay nhiều nhất trong một khung hình (60 Hz): đập, phông cầu, bỏ nhỏ 134,5° → khoảng 35°; tạt cầu 32° → 39°, tạt trái tay 34° → 47°.
- Test: 1930/1932. `tests/online/gameStore.test.ts` hỏng vì quyền tệp kiểu POSIX trên Windows, có từ trước. `tests/online/serverReplay.test.ts` quá 30 giây khi chạy cả bộ song song; chạy riêng thì đạt 8/8.
- Còn lại: vệt trắng rất nhỏ gần nách khi bỏ nhỏ. Chưa đo thời gian khung hình; số tam giác gần như không đổi.

# D09 · Bot thay người khi tìm trận · 27–28/12/2026

Kết luận: chín ca đều đạt trong môi trường dưới đây. **Chưa thử với người thật, điện thoại thật, mạng thật hay trên máy chủ đang chạy.**

Chrome headless trên Windows, bốn trang cùng lúc, mỗi trang một tài khoản tìm một mình ở một hàng chờ. Jbam là backend thật (nhánh `feature/badminton-bots`) trên MySQL tạm. Máy chủ trận là bản build thật, client chạy từ máy chủ phát triển của Vite. Nhân vật của người chơi do `AutoPlayer` điều khiển qua đúng đường gửi lệnh của người chơi.

| Tệp | Nội dung |
|---|---|
| `d09.mjs`, `d09.json` | Kịch bản và kết quả lượt cuối: 33/33 mục đạt, 559 giây. |
| `nhan-tran-*.jpg`, `trong-tran-*.jpg`, `ket-qua-*.jpg` | Nhận trận, trong trận và kết quả: đơn 1280×720, đôi 844×390. |
| `lich-su-1280x720.jpg` | Hồ sơ online sau trận. Ảnh chụp trước khi sửa dòng "Chỉ tính trận online đã xong giữa người với người" (xem cuối trang). |

## Kết quả từng ca

"Tự động" là Vitest: máy chủ, phiên và client thật, đồng hồ và mạng giả lập.

| Ca | Tự động | Trong Chrome hoặc đo riêng |
|---|---|---|
| D09-01 · bốn hàng chờ | Đạt | Đạt. Có đề nghị sau 11,1–20,1 giây ở lượt cuối. Bốn trận đánh tới điểm cuối, lịch sử có trận đúng một lần. |
| D09-02 · người thật trước | Đạt | Chỉ tự động. |
| D09-03 · hai người bạn | Đạt | Chỉ tự động. |
| D09-04 · điểm hạng | Đạt | Chỉ người thật đổi điểm; bốn bảng không có bot. Jbam trả XP và xu cho trận đơn. Bảng thưởng mùa chỉ kiểm tự động. |
| D09-05 · không lộ bot | Đạt, gồm cả bản xem lại | Đạt với mọi tin máy chủ gửi. Bản build client không có tên cấu hình, bảng mức hay số liệu về bot online. |
| D09-06 · thứ tự mười mức | Offline: các trận seed cố định giống hệt trước khi sửa | Đạt, xem dưới. |
| D09-07 · theo kịp người chơi | Đạt | Đạt, xem dưới. |
| D09-08 · đấu lại, hết chỗ, tắt | Đạt | Thiếu tệp thì máy chủ không khởi động và nói rõ. Tắt bot thì 24 giây không có đề nghị. |
| D09-09 · tạo tài khoản | PHPUnit 43/43 | Chạy hai lần vẫn 60 tài khoản, đăng nhập bị từ chối (401), thẻ người chơi cùng các trường như người thật. |

## Sức bot, đo bằng `scripts/measure-bots.mjs`

- **Mức trên thắng mức dưới (D09-06):** đơn 62–100% của 60 trận mỗi cặp; đôi 79–100% của 24 trận, riêng cặp mức 2–1 có 15 trận xong trong giới hạn thời gian.
- **Mức 10 với bot Khó:** đơn 95% của 60 trận, đôi 67% của 200 trận. Lượt đầu 24 trận đôi chỉ được 58%, nên đã đo lại với 200.
- **Người chơi sức mức 2–9, sau 20 trận làm quen (D09-07):** đơn thắng 46% của 480 trận, từng người 40–53%. Đôi thắng 44% của 480 trận, từng người 35–50%. Người 53% là mức 9 với 40 trận, sai số khoảng ±8.
- **20 trận đầu:** người yếu thắng 25–30%, người giỏi 55–65%, vì tài khoản mới nào cũng bắt đầu ở 1500 điểm.

Lần đo đầu, người yếu nhất đánh đôi chỉ thắng 30% (249 trận), dưới mức 35% của ca. Đã sửa hai chỗ trong `server/Bots.ts`: gặp lại bot cũ khi bot khác lệch sức, và tăng mức bù phong độ từ 75 lên 125. Sau khi sửa: trận 21–40 thắng 34% của 200 trận, về lâu dài 42% của 1562 trận.

## Giới hạn

- "Người chơi" trong phép đo là bot có sức cố định. Người thật đánh khác, nên cần xem lại sau khi mở.
- Ai mạnh hơn mức 10 vẫn thắng nhiều hơn 50%.
- Trận đôi giữa những người rất yếu có thể kéo dài hơn 15 phút, vì ít ai ghi được điểm. Phép đo tính bên đang dẫn ở giây 900 là thắng.
- Trận đôi không có XP và xu, như khi toàn người thật.
- Một bài Vitest không đạt trên Windows, có từ trước: `gameStore.test.ts` kiểm tra quyền tệp kiểu Linux. 1915 bài còn lại đạt.

## Chạy lại

```bash
docker run -d --rm --name jb-qa-mysql -p 127.0.0.1:3399:3306 -e MYSQL_ROOT_PASSWORD=qa-only --tmpfs /var/lib/mysql mysql:8.4
npm run build:server
JBAM_BACKEND=<thư mục backend> PLAYWRIGHT_CORE=<.../playwright-core/index.mjs> OUT=<thư mục ra> node production/qa/evidence/D09/2026-12-27/d09.mjs
```

Trong Git Bash trên Windows, thêm `MSYS_NO_PATHCONV=1` trước `docker run`.

## Sửa sau lượt Chrome cuối

Dòng ghi chú ở hồ sơ nói chỉ tính trận "giữa người với người", không còn đúng khi có bot. Đã đổi thành "Chỉ tính trận online đã xong. Phòng riêng có Máy không tính." Chỉ đổi chữ, đã qua kiểm tra kiểu dữ liệu và toàn bộ Vitest.

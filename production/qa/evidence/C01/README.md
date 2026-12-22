# C01: thử điều khiển cảm ứng

**Trạng thái: mẫu chạy cục bộ. Chưa nghiệm thu trên Android Chrome và iPhone Safari thật.**

- Mở riêng trên Vite: `/prototypes/touch-controls/` để xem lệnh, hoặc `/prototypes/touch-controls/?play=1&drill=serve` để vào sân tập. Bài tập: `serve`, `smash`, `defense`, `net`, `free`. Trang chính và sảnh B01 vẫn dùng bàn phím/chuột như cũ.
- Chromium dùng CDP phát thao tác cảm ứng nhiều điểm có `PointerEvent.isTrusted=true`. Đây là kiểm thử trình duyệt trên Windows ở kích thước giả lập điện thoại ngang, không phải bằng chứng phần cứng điện thoại.
- Ảnh `court.png` chụp sân thật ở bản tích hợp. `input-lab.png` chụp bảng kiểm tra lệnh tách riêng.

| Ca | Đã quan sát | Còn thiếu |
|---|---|---|
| C01-01 | Joystick 33 px đi bộ, 35 px chạy với ngưỡng 34 px. Đổi ngắm ở ngón thứ hai dịch điểm đến (0.476, −3.48); Kai vẫn chạy thẳng (vx=0, vz≈−4.281 m/s). Nhả hết về 0, không khóa chuột/không cuộn trang. Kiểm thử adapter độc lập xác nhận nhả riêng ngón ngắm và hủy ngón giữ lực không ngắt joystick. | Nhả từng ngón trên điện thoại thật và đo khoảng cách/nút bằng thao tác tay. |
| C01-02 | Sân thử, Chrome giả lập: 8/8 tổ hợp (A/B × ô chéo trái/phải × ngắn/dài) có đúng một lần chạm vợt và rơi trong ô chéo. Các đích z=−2.5 và −5.5 m cho rơi trong khoảng z=−2.48…−2.53 và z=−5.59…−5.63 m. Bấm đến lúc nhả mới phát lệnh. | Cả kiểu A và B, cả ngắn/dài, cả hai ô giao trên Android Chrome *và* iPhone Safari, ghi số lần chỉnh ngắm và tỷ lệ giao đúng. |
| C01-03 | Ba điểm chạm có isTrusted trong Chromium giữ chạy và nạp lực khi nhảy; chân cao 0,460 m lúc nhả, đúng một cú jumpSmash, sau đó chạm đất và vận tốc về 0. Dùng cầu đầu vào cố định cho lần thử này. | Lặp lại tay thật trên hai điện thoại với bài máy bắn cầu, không dùng cầu fixture. |
| C01-04 | Hai tình huống thử trên sân phát cú trả `lift` từ nút Đỡ thấp và Cứu ngoài tầm đứng. | Kiểm trên hai thiết bị, đo lần trừ thể lực, qua lưới, hết động tác hồi phục và điều khiển lại được. |
| C01-05 | Cùng dữ liệu cầu/điểm ngắm (0,0,−1.5), cảm ứng Bỏ nhỏ và chuột trái đều sinh đúng một `drop` ở tick 26, vận tốc giống hệt (−0.397518, 3.439366, −8.809094) m/s, cùng rơi ở (0.096607, 0.0125, −1.400448) m. Sự kiện chuột tương thích không tạo cú phụ. | Không suy rộng kết quả sang Safari thật. |

Hủy chạm: thao tác Chrome `pointercancel` và `lostpointercapture` xóa giữ lực mà không phát nhả; adapter bỏ qua nhả muộn, xóa lệnh khi rời phiên, và chấp nhận chạm mới khi trở lại. Không đổi vật lý, vùng chạm, luật giao hay điều kiện A05.

Hồi quy PC: tạo hồ sơ khách, tải lại, chọn hồ sơ đã lưu; vào sân tập và khóa chuột thật, phím D điều khiển Kai. Dấu vết A05 7.900 tick, 10 pha, giữ nguyên SHA-256 `2116EB4C33A27A5E906C107903CB3284D5484B2DF13EE50769F2CB063CE593ED`. 291 bài kiểm thử hiện có và kiểm tra kiểu đã qua.
### ID cục bộ khi thử qua HTTP

Chromium chạy cùng mã ở loopback và địa chỉ HTTP giả lập do trình duyệt chặn/định tuyến về loopback; không mở LAN hay HTTPS và không gửi yêu cầu ngoài. HTTP giả lập có `isSecureContext=false` và không có `randomUUID`; 130 UUID v4 đều hợp lệ, khác nhau trong mẫu, dùng `crypto.getRandomValues`. Loại API này trong phiên thử thì tạo ID báo lỗi, không rơi về nguồn ngẫu nhiên yếu. Loopback giữ đúng đường gọi `randomUUID` (130 lần). Cả hai đều vào trận, hoàn tất từ điểm cuối đã chuẩn bị sẵn và đọc lại đúng hồ sơ/trận sau tải lại. Typecheck qua; đây không phải bằng chứng điện thoại/LAN thật. Không đổi tài khoản, cookie, xác thực hay firewall.

### Chọn ô giao ở sân tập, không cần chỉnh điểm

Đường dẫn thử khi đã mở máy chủ cục bộ: `/prototypes/touch-controls/?play=1&drill=serve` (không thêm `qa=1`). Trên thanh trên cùng, chọn **Ô giao → Phải/Trái**, chọn Kiểu ngắm A/B, sau đó chọn đích và chạm Giao cầu. Trọng tài báo **Đúng ô** trên vị trí cầu chạm đất; không tính điểm. Bộ chọn khóa lúc tung cầu và suốt đường bay.

Chromium sau tích hợp: cả 8 tổ hợp A/B × Phải/Trái × ngắn/dài, dùng bộ chọn hiển thị và thao tác cảm ứng được Chromium xác nhận. Mỗi tổ hợp có đúng một lần vợt chạm, cầu rơi vào đúng ô, bộ chọn từ chối đổi trong lúc đang giao, tỷ số vẫn 0–0. Bài tân thủ, giao thi đấu và tập PC không hiện bộ chọn và giữ quy tắc hiện có. Android và iOS thật chưa thử.

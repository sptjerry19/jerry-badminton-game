# Kiểm thử V1: Task 7–17 (19/12/2026)

## Cấu hình kiểm thử
- Windows, Chrome qua Playwright; dùng Vite dev cho test có DevHooks và production preview cho kiểm tra bản build.
- Kiểm tra TypeScript, 37 tệp Vitest, 173/173 ca đạt. Vite build thành công; cảnh báo bundle chính khoảng 801 kB chưa nén.
- Build production mở được menu và vào trận, không thấy lỗi console. Không có window.__dev trong production.
- Không sửa rule/skill hay tạo commit. Giữ các thay đổi có sẵn trong working tree.

## Đối chiếu checklist
| Mục | Kết quả thực tế |
|---|---|
| 3 phút autoplayer Normal | **Chưa đạt**: 180 giây thời gian mô phỏng trong Chrome, 24 pha kết thúc, 0 pha có trên 3 lượt chạm; yêu cầu ít nhất 15. Điểm sau từng lô khớp kết quả các pha, có 18 trong / 4 lỗi giao / 2 chạm lưới, không có lỗi console. |
| Đập nhảy | Autoplayer ghi nhận 2 cú, cao nhất 155,6 km/h; không coi đó là đã xác nhận một cú hoàn hảo trong trận. Trong ca vật lý cô lập chạy ở Chrome, từ y=2,7 m, z=3 m: perfect 187,2 km/h, không vướng lưới, rơi z≈−3,54 trong sân far. |
| Bỏ nhỏ muộn 80 ms | 5/5 ca vật lý cô lập chạm lưới với y tiếp xúc 1,04–1,19 m. Autoplayer có 2 điểm gọi chạm lưới; không gán cả hai điểm đó cho ca bỏ nhỏ này. |
| Ngắm và rơi ngoài sân | Vòng ngắm không hợp lệ với đích ngoài; pha bơm cầu ngoài biên cho điểm Mai. |
| Điểm quyết định và đấu lại | Đặt 20–19, chốt 21–19; trình duyệt hiện Kết quả, nút Đấu lại đặt về 0–0. |
| Tạm dừng | 5 giây thực: vị trí cầu và Mai không đổi. |
| 1080p | 30,0 giây production preview headless, khoảng 150,3 FPS requestAnimationFrame ở máy chạy bài test. Mẫu dev đọc 239 draw call. Không suy rộng ra trình duyệt hoặc GPU khác. |
| Tập luyện | Mở bài tập, bấm T, xác nhận feeder đưa cầu vào sân. |
| Kiểm ảnh động tác | Mô hình hiển thị trong Chrome; chưa duyệt đủ bộ ảnh 6 dáng di chuyển và 4 họ động tác tại pha 0,5. |

## Tinh chỉnh và lỗi đã sửa
- Đặt lại trạng thái giao trước khi đọc input của lượt mới. Trước đó một kết quả giao cũ có thể đưa trận sang rally trong khi cầu lại đang được cầm.
- Căn vợt theo vị trí mặt vợt trên rig thật và giới hạn với tay có sẵn. Khi trả cầu, ưu tiên tư thế thật sự gần cầu hơn trong giới hạn; không tăng hitRadius hay đụng điều khiển của người chơi.
- Độ lệch ngang lúc tung cầu 0,29 → 0,16 m để mặt vợt với được. Bot tính lúc nhả theo mô phỏng phần rơi của quả tung thay cho mốc 0,47 s cố định; nhiễu giao bằng 0,45 lần mức chọn cú. Bot đứng đón theo hệ trục nhân vật thay vì dịch một khoảng cố định theo trục sân.
- Bài tiếp theo nên tập trung vào lập kế hoạch vị trí và thời điểm trả cầu của BotBrain; chưa đạt tiêu chí rally dài, chưa khẳng định bot Dễ thua được trước autoplayer.

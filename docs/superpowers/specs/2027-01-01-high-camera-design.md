# Góc nhìn từ trên cao và kéo để chỉnh điểm rơi · Thiết kế

Chủ dự án duyệt ngày 2027-01-01, chọn khung hình "dưới bên trái" trong ảnh so sánh và yêu cầu có nút đổi góc, không ghi đè góc cũ.

## Mục đích

Khi tự chạy (tắt hỗ trợ di chuyển), góc sau lưng quá gần: khó thấy chỗ đứng và khó đặt điểm rơi. Người chơi muốn thao tác như Badminton 27: một tay chạy, tay kia nhấn giữ nút đánh rồi kéo.

## Luật

1. **Hai góc nhìn.** "Từ trên cao" đứng yên sau vạch cuối sân nhà, thấy trọn sân, là góc mặc định. Chỉ khi nhân vật lùi hẳn sau vạch cuối, máy quay mới nghiêng xuống để giữ họ trong khung hình. "Sau lưng" là góc cũ, giữ nguyên mọi thứ.
2. **Đổi góc trong trận:** nút máy quay dưới nút tạm dừng, phím V, nút Y (△) trên tay cầm. Cũng có trong Cài đặt > Điều khiển. Lựa chọn được lưu theo hồ sơ.
3. **Kéo để chỉnh điểm rơi** ở cả ba nút Đánh, Đập, Cứu cầu. Đánh và Đập ra cú khi thả tay. Cứu cầu lao ngay khi nhấn; điểm rơi còn chỉnh được tới lúc vợt chạm cầu. Trên PC, chuột cũng chỉnh được điểm rơi trong lúc nhoài. Bot không đổi.
4. **Di chuyển theo sân.** Ở góc từ trên cao, WASD và cần trái đi thẳng theo sân, không xoay theo hướng ngắm. Góc sau lưng như cũ.
5. **Vòng ngắm** ở góc từ trên cao to hơn, có viền tối để nổi trên mặt sân xanh. Thông báo nằm bên phải để không che sân đối thủ; vòng canh nhịp đi theo nhân vật.

Áp dụng cho đánh đơn, đánh đôi, tập luyện và online. Màn hình dọc có hỗ trợ di chuyển vẫn dùng camera riêng (C10), khi đó nút đổi góc ẩn đi.

**Không làm:** camera chạy theo người, camera thẳng đứng, gộp ba nút đánh thành một, đổi vật lý hay tầm với.

## Cách làm đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **Máy quay đứng yên sau vạch cuối sân** (đã chọn) | Sân không trôi khi ngắm, đoán được độ cao cầu | Nhân vật nhỏ hơn |
| Kéo xa góc sau lưng, vẫn bám người | Ít sửa | Sân trôi, vòng ngắm vẫn dẹt |
| Nhìn thẳng từ trên xuống | Ngắm chính xác nhất | Không thấy độ cao cầu, khó canh cú đập |

## Việc cần làm

- [x] `src/camera/highView.ts`: `highView(aspect, side)`, số liệu ở `config.camera.high`. Test: bốn góc sân đôi nằm trong khung ở 844×390, 1366×768, 1024×768 và cả hai phía sân.
- [x] `CameraController.offset`: rung camera dùng được cho góc cố định; bộ rung luôn chạy để đổi góc không bị giật.
- [x] `courtMove(x, y, side, yaw)` trong `src/player/Movement.ts`, `TouchInput` dùng chung. Test: đẩy tiến luôn ra hướng lưới với mọi yaw, hai phía sân.
- [x] Nút Cứu cầu kéo được (`TouchInput`), điểm ngắm sống trong lúc nhoài (`SwingSystem.update`, trừ bot). Test: kéo sau khi nhấn làm cầu rơi chỗ mới; bot giữ điểm cũ.
- [x] Setting `cameraView: 'high' | 'low'`, mặc định `high`. Test: hồ sơ cũ và giá trị hỏng về mặc định, lưu được `low`.
- [x] Nút trên HUD, phím V, nút Y, bảng phím, vòng ngắm.
- [x] Chụp ảnh và đo: 8 sân, điện thoại, PC, đánh đôi, phía xa online; số tam giác và lệnh vẽ của hai góc. Ảnh ở `production/qa/evidence/high-camera/`.

Online cần phát hành client và máy chủ trận đấu cùng lúc: máy chủ cũ vẫn chơi được nhưng chốt điểm rơi lúc nhấn Cứu cầu.

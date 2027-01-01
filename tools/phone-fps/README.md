# Đo FPS trên điện thoại thật

Cho điện thoại cùng mạng Wi-Fi mở một bản build, có thêm nút "Đo FPS 30 giây". Chỉ chơi với máy, không chơi mạng.

1. Build ra một thư mục riêng: `npx vite build --outDir .scratch/phone --emptyOutDir`.
2. Chạy `node tools/phone-fps/serve.mjs .scratch/phone <IP máy tính> 5185 <thư mục kết quả>`. Xem IP bằng `ipconfig`.
3. Trên điện thoại, mở `http://<IP máy tính>:5185/badminton/`, xoay ngang, vào trận.
4. Bấm "Đo FPS 30 giây" rồi chơi bình thường đến khi hiện kết quả.

Mỗi lần đo lưu một tệp JSON: FPS, khung hình p50 và p95, kích thước màn hình, loại máy. Bộ đo đếm số khung hình game vẽ ra, không đếm nhịp quét của màn hình. Nếu điện thoại không mở được trang, cho phép Node.js qua tường lửa Windows ở loại mạng đang dùng. Tắt chế độ tiết kiệm pin trước khi đo, vì iPhone sẽ giới hạn 30 FPS.

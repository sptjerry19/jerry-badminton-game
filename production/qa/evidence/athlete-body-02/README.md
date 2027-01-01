# Cân đối thân, tay chân theo khớp của game, nhạc nền, ảnh tải, 2027-01-01

- `poses-old-before-after.jpg`: cùng tư thế ở bản hoạt hình cũ, bản trước và bản mới. `roster.jpg`: tám nhân vật.
- `loading.jpg`, `loading-phone.jpg`, `lobby.jpg`, `match-*.jpg`, `settings-music.jpg`: chụp từ game. `loading-phone.jpg` chụp trước khi thay nhân vật.
- Khuỷu tay lúc đập: khớp game 26°, trước 81°, nay 26°. Tạt trái tay: 39°, trước 80°, nay 39°. Gối lệch nhiều nhất 3°. Tay chân co giãn nhiều nhất 8%.
- Nhạc nền `src/core/MenuMusic.ts` tự soạn, tạo bằng Web Audio; phát sau lần bấm đầu tiên, tắt khi vào trận. Chưa ai nghe duyệt.
- Test cả bộ trên bản đã ghép: 1956/1961. `gameStore.test.ts` hỏng vì quyền tệp trên Windows, có từ trước. Bốn test quá giờ lúc máy tải nặng; bốn file đó chạy riêng thì đạt 29/29.
- Còn lại: cổ tay gập nhiều hơn khi đánh trên đầu (trung bình 21° → 26°); vệt sáng nhỏ ở nách áo Jerry; áo khoác Xemesis nhăn ở nách.

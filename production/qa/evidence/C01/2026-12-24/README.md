# C01 · chạy lại 2026-12-24

Chrome trên PC giả lập điện thoại 844×390, chạm bằng ngón tay của trình duyệt (CDP). **Chưa thử trên Android/iPhone thật**, nên C01-02, 03, 04 chưa được đánh dấu đạt.

Chạy từ gốc repo: `PLAYWRIGHT_CORE=<playwright-core/index.mjs> node production/qa/evidence/C01/2026-12-24/c01.mjs` (và `notice.mjs`). Mô phỏng đứng yên giữa các lần chạm, nên mỗi lệnh rơi đúng tick đã định. Số liệu: `c01.json`, `notice.json`.

| Ca | Kết quả |
|---|---|
| C01-01 | Kéo nửa cần 1,71 m/s, kéo hết 4 m/s, không có lệnh chạy nhanh. Vuốt ngắm bằng ngón hai không đổi hướng chạy; nhả cần thì dừng. |
| C01-02 | Ngắm bằng vuốt: 4/4 cú giao (hai ô × ngắn, dài) rơi đúng ô, mỗi cú một lần vuốt. Ô giao được đổi bằng lệnh của game, không bằng nút. Kiểu ngắm B chỉ có ở `prototypes/touch-controls`, không đo lại. |
| C01-03 | Chạy + giữ Đập + Nhảy rồi nhả: 11/16 thời điểm nhảy ra đúng một cú nhảy đập; 5 lần nhảy sớm nhất không chạm cầu. |
| C01-04 | Đỡ: 5/5 qua lưới, chạm cầu thấp thì ra cú nâng. Cứu cầu: 5/5 qua lưới, mỗi lần trừ 35 thể lực một lần, sau đó di chuyển lại được. |
| C01-05 | Bỏ nhỏ bằng nút Đánh và bằng chuột trái: cùng tick, cùng vận tốc, cùng điểm rơi. |
| Thông báo cũ | "TRƯỢT" của trận trước không còn hiện ở trận mới; tắt phần sửa thì nó hiện lại. |

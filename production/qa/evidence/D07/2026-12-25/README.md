# D07 · Chữ tự do, tin riêng, gõ tiếng Việt, kênh chung (2026-12-25)

Chạy trên Jbam thật (mã backend, MySQL tạm, Reverb), máy chủ trận thật và game trong Chrome không giao diện. Tài khoản A, B, C, Admin tạo riêng cho lần thử.

| Ca | Kết quả | Ở đâu |
|---|---|---|
| D07-01 | Đạt. C không nhận P-01, tự gửi thẳng vào máy chủ cũng bị từ chối; B rời phòng rồi không nhận P-02 | `ket-qua-match.json` |
| D07-02 | Đạt. Tắt âm bằng một lần bấm, tải lại trang vẫn tắt; chặn rồi thì không có tin, không tiếng, không dấu tin mới. Người bị chặn chỉ thấy "Không thể gửi tin trong cuộc trò chuyện này" | `ket-qua-social.json` |
| D07-03 | Đạt với bộ gõ mô phỏng. Vị trí A trước, trong và sau khi gõ giống hệt nhau; máy chủ chỉ nhận lệnh "thả hết phím"; B nhận đúng câu một lần, C không nhận; giữ rồi thả W thì chạy và dừng một lần | `ket-qua-match.json`, `ket-qua-phone.json` |
| D07-04 | Phần tự động còn đạt (phím số, chạm nút trên điện thoại giả lập). Ca thủ công trên điện thoại thật chưa làm lại | như trên |
| D07-05 | Đạt. Chữ tự do và Quick Chat dùng chung 3 tin mỗi 10 giây | `ket-qua-match.json` |
| D07-06 | Đạt. Nhóm thử, báo cáo, duyệt, rồi mở cho mọi người | `ket-qua-social.json` |

Ảnh: `phong-va-tran-1280x720.jpg`, `dien-thoai-844x390.jpg`, `tin-nhan-va-kenh-1280x720.jpg`. Màn kết quả 11–7 là trạng thái dựng tay trong trang, chỉ để xem bố cục.

## Chạy lại

`JBAM_BACKEND=<thư mục backend> PLAYWRIGHT_CORE=<index.mjs của playwright-core> node production/qa/evidence/D07/2026-12-25/d07.mjs match` (hoặc `phone`, `social`). Cần MySQL tạm, xem đầu tệp `scripts/jbam-stack.mjs`. `OUT` là thư mục ghi ảnh rời.

`npx vitest run --maxWorkers=2 tests/online/serverChat.test.ts tests/online/serverSwitches.test.ts tests/social`; ở backend: `php vendor/bin/phpunit tests/Feature/Badminton`.

## Giới hạn

- Mọi thứ chạy trên một máy tính. Admin trong trận của C là một kịch bản đứng yên.
- Bộ gõ được mô phỏng: phím thật cho "WASD Q E", ghép chữ (`isComposing`, mã phím 229) và kiểu xóa rồi chèn của UniKey. Chưa thử UniKey, Telex của Windows hay bàn phím điện thoại thật.
- Điện thoại là giả lập 844×390. Còn phải làm trên Android và iPhone thật: chạm "Viết tin" có bật bàn phím không, bàn phím có che ô nhập không, gõ "WASD Q E bỏ nhỏ" rồi "Gửi", và ca D07-04.
- Âm báo được đếm theo số tiếng trình duyệt phát, không nghe bằng tai.
- Trong ca D07-02, B chặn A bằng lệnh gọi thẳng API vì nút Chặn thuộc nhánh `close/friends`; bỏ chặn thì bấm nút thật.

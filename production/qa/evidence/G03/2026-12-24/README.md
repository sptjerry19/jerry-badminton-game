# G03 · Câu lạc bộ, kênh câu lạc bộ và kênh chung · 24/12/2026

Đo trên Chrome headless, máy Linux có GPU: trang 1280×720 và trang giả lập cảm ứng 844×390, bốn tài khoản giả. Máy chủ trận là bản build thật với tệp SQLite thật; giao diện chạy từ mã nguồn qua Vite; API Jbam là bản giả. **Chưa thử trên điện thoại thật, qua nginx hay với API Jbam thật.**

**Chưa đối chiếu với đặc tả.** Người làm phần này không đọc được mục G03, G04, D07 trong `docs/jerry-roadmap.md` và `docs/jerry-testcases.md` (lệnh đọc bị chế độ tự động từ chối). Kết quả dưới đây theo bản giao việc và một lượt rà soát độc lập, nên không ghi "đạt" cho từng mã G03-01, G03-02, G03-03, G03-05.

| Tệp | Nội dung |
|---|---|
| `xin-vao-844x390.jpg` | Tìm không phân biệt hoa thường, đã gửi yêu cầu. |
| `duyet-1280x720.jpg` | Chủ thấy một yêu cầu. |
| `kenh-844x390.jpg` | Kênh câu lạc bộ; thẻ HTML hiện là chữ. |
| `bao-cao-844x390.jpg` | Ẩn lời hoặc báo cáo một tin. |
| `hoi-lai-1280x720.jpg` | Hỏi lại trước khi đưa một người ra. |
| `bi-dua-ra-844x390.jpg` | Người bị đưa ra khi đang mở kênh. |
| `hang-doi-1280x720.jpg`, `da-xu-ly-1280x720.jpg` | Hàng đợi báo cáo và báo cáo đã xử lý. |
| `ngoai-nhom-844x390.jpg` | Người ngoài nhóm thử kênh chung. |
| `g03.mjs` | Cách chạy lại; in kết quả từng phép kiểm. |

## Kết quả

- **Tạo, tìm, xin vào, duyệt** (kiểm thử qua HTTP và trình duyệt): tên trùng không kể hoa thường bị từ chối, dấu được giữ. Chữ trông giống chữ khác (`Ðội`, `Ɖội`, `Hanoı`) bị từ chối. Tìm không cần gõ dấu. Tên bị từ chối vẫn còn trong ô. Gửi lại yêu cầu hay duyệt lại không đổi gì. Hai nơi cùng duyệt một người: chỉ một nơi được.
- **Vai trò và chuyển quyền** (kiểm thử): quyền xét lại trong từng lần ghi. Cơ sở dữ liệu tự từ chối câu lạc bộ không có chủ hoặc có chủ không phải thành viên. Hai lần chuyển quyền cùng lúc: một chủ.
- **Rời, bị đưa ra** (kiểm thử và trình duyệt): lần hỏi sau nhận 404. Kênh đang mở đóng lại, nội dung mất khỏi màn hình và có lý do.
- **Giải tán** (kiểm thử và trình duyệt): hủy thì không đổi gì. Giải tán xong không tìm được, kênh mất, lập lại cùng tên không trả lại quyền cũ.
- **Người ngoài** (kiểm thử và trình duyệt): câu trả lời giống hệt như với câu lạc bộ không tồn tại.
- **Tự cập nhật** (kiểm thử và trình duyệt): chủ đang viết trong kênh thấy yêu cầu mới, người vừa thành quản lý thấy mục yêu cầu, chữ, tiêu điểm và chỗ của ô không đổi.
- **Kênh chung** (kiểm thử và trình duyệt): người ngoài nhóm thử không thấy mục này trong menu. Tắt kênh khi đang gõ thì kênh đóng, phím không tới trò chơi, Escape vẫn rời được.
- **Báo cáo** (kiểm thử và trình duyệt): người vận hành bỏ cấm được trước hạn; giờ hết cấm hiện ra là giờ thật. Không tự xử lý báo cáo về mình khi còn người vận hành khác. Báo cáo đã xử lý bị xóa sau 180 ngày.
- **Kênh** (kiểm thử và trình duyệt): mất câu trả lời rồi gửi lại chỉ có một tin; người vào sau không thấy tin trước đó; phím gõ trong kênh không tới trò chơi; trang ẩn thì thôi hỏi máy chủ.

## Giới hạn

- G03-04 (giao hữu giữa các câu lạc bộ) thuộc phần việc sau.
- Chưa có lời mời vào câu lạc bộ.
- Người đang chờ duyệt phải bấm "Làm mới" để biết đã được vào. Danh sách thành viên không tự đổi khi có người rời.
- Chưa thử với bộ gõ tiếng Việt thật; phím Enter chốt chữ là phím giả lập mang mã 229.

## Chạy lại

Từ gốc repo, cần `PLAYWRIGHT_CORE` trỏ tới `playwright-core/index.mjs`:

```bash
npx vitest run --maxWorkers=3 tests/online/serverClubs.test.ts tests/online/serverChannels.test.ts
```

```bash
npm run build:server
```

```bash
PORT=5751 CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" node production/qa/evidence/G03/2026-12-24/g03.mjs
```

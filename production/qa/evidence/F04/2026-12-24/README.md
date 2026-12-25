# F04 · Kho đồ trực tuyến và phần thưởng · 24/12/2026

Đo trên Chrome headless, máy Linux có GPU: một trang 1280×720 và một trang giả lập cảm ứng 844×390, cùng một tài khoản. Máy chủ trận là bản build thật với tệp SQLite thật; API Jbam là bản giả. **Chưa thử trên điện thoại thật, qua nginx hay với API Jbam thật.**

| Tệp | Nội dung |
|---|---|
| `nhap-do-khach-1280x720.jpg` | Bộ đồ khách vừa liên kết: vợt B, quần B được giữ, áo đã mua bằng ví khách về mặc định. Dòng ghi chú vẫn còn sau khi tải lại trang, và hết sau lần mở kho đồ đầu tiên. |
| `xac-nhan-mua-1280x720.jpg` | Hộp xác nhận mua, mở bằng phím. |
| `da-mua-844x390.jpg` | Máy thứ hai cùng xác nhận một món: báo đã sở hữu, số dư mới. |
| `thieu-xu-1280x720.jpg` | Máy chủ từ chối vì thiếu xu. |
| `luu-bo-y-1280x720.jpg`, `kho-do-844x390.jpg` | Lưu bộ Y trên máy tính, thấy và mặc lại trên điện thoại. |
| `sanh-bo-y-844x390.jpg`, `tran-bo-y-844x390.jpg` | Bộ Y ở sảnh và trong trận với máy trên điện thoại. |
| `mat-may-chu-844x390.jpg` | Máy chủ ngừng: còn bộ đồ gần nhất, không mua được. |
| `f04.mjs` | Cách chạy lại; in kết quả từng phép kiểm. |

## Kết quả

- **F04-01**: `tests/online/serverWallet.test.ts` gửi cùng phiếu đồng thời qua HTTP thật, gửi lại sau khi khởi động lại, phiếu mới cho món đã có. Trên trình duyệt, hai máy cùng xác nhận một món: trừ một lần, máy kia báo đã sở hữu.
- **F04-02**: kiểm thử cùng tệp với 299 xu và hai món 200 xu. Trên trình duyệt: nút "Thiếu xu", và khi máy còn thấy số dư cũ thì máy chủ từ chối, số dư được sửa ngay.
- **F04-03**: kiểm thử với danh mục thử có món đã ngừng. Trên trình duyệt: liên kết hồ sơ khách, máy thứ hai cùng bộ đồ, sổ không có dòng nào.
- **F04-04**: đủ hai bước trên hai trang. Bộ đồ được đọc từ vật liệu của mẫu 3D đang vẽ ở cả bốn ô, không chỉ từ dữ liệu.
- **F04-05**: kiểm thử với tệp thật, khởi động lại rồi gửi lại trận M, và một trận hủy.
- **Đổi tài khoản khi hộp xác nhận mua đang mở** (thẻ khác đăng nhập tài khoản B, rồi đăng xuất): hộp đóng lại, không tài khoản nào và cả ví khách bị trừ.

## Luật thưởng (số thử, trong `walletConfig`)

- 50 XP và 20 xu cho mỗi người, khi hai bên có tổng cộng ít nhất 5 điểm và **mỗi bên có ít nhất một người thật**.
- Ai bỏ trận hoặc hết giờ quay lại thì không có thưởng; những người còn lại vẫn có.
- Mỗi tài khoản có tối đa **30** trận được thưởng mỗi ngày UTC, trong đó phòng riêng và câu lạc bộ tối đa 10.

## Giới hạn

- Xu trong bài này do bài thử ghi thẳng vào sổ, không phải kiếm từ trận online.
- Trận ở đây là trận với máy. Đối thủ online vẫn thấy bộ mặc định vì phòng đấu chưa gửi bộ đồ.
- Máy kia thấy thay đổi khi mở sảnh, kho đồ hoặc trận, không phải ngay lập tức.

## Chạy lại

Từ gốc repo, cần `PLAYWRIGHT_CORE` trỏ tới `playwright-core/index.mjs`:

```bash
npm run build:server
```

```bash
PORT=5721 CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" node production/qa/evidence/F04/2026-12-24/f04.mjs
```

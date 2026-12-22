# C03-03, C03-04, C03-05: cài được và chơi khi mất mạng

Đo ngày 2026-12-22 trên Chrome 158 không giao diện, máy Linux, máy chủ 127.0.0.1. **Chưa thử trên điện thoại thật**: thêm vào màn hình chính và mở từ biểu tượng trên Android, iPhone cần người làm.

## Dữ liệu sân

Ba sân được dựng bằng mã nằm trong gói JS. Tệp riêng duy nhất của mỗi sân là ảnh xem trước `courts/<sân>.webp` ở menu. Vì vậy không có trạng thái "sân chưa tải nên không mở được". Dữ liệu tải lúc chạy là mô hình nhân vật, mô hình cầu và ảnh giao diện. Service worker lưu cả bản dựng (23 tệp, khoảng 11 MB).

## Kết quả

| Ca | Quan sát | Tệp |
|---|---|---|
| C03-03 | Báo "Đã lưu xong…" sau khi tải đủ 23/23 tệp. Chrome không báo lỗi cài đặt. Đóng Chrome, tắt máy chủ, mở lại: vào sảnh, sân tập bắn cầu và đánh trúng, trận với máy Kai có tính điểm. | `c03-03.json` |
| C03-04 | Đứt mạng khi mới lưu Jerry Outdoor: Professional Arena vẫn mở được sau khoảng 2 giây, không phải chờ. Có mạng lại thì chỉ tải phần thiếu. Xóa tệp khỏi kho rồi mất mạng: hiện "Cần có mạng để tải dữ liệu chưa lưu…", sân khác vẫn chơi. Mạng treo: báo lỗi sau 21 giây. | `c03-04.json` |
| C03-05 | Tải bản B bị đứt ở GLB: bản A giữ nguyên. B tải xong thì đứng chờ, trận đang chơi vẫn dùng A, không mất điểm, phím vẫn chạy. Mở lại sau trận: cả 23 tệp thuộc B, hồ sơ và bộ đồ còn nguyên. | `c03-05.json` |

`dev.mjs`: bản phát triển không đăng ký service worker nào.

## Cách đo

- Bản dựng đo dùng đúng `vite.config.ts`, thêm một dòng đưa đối tượng game ra `window.__qa` để đọc trạng thái.
- Điểm số được chạy nhanh bằng `Game.step` với máy đánh cả hai bên. Cú đánh ở sân tập do kịch bản vung vợt.
- Ở C03-05, kịch bản tự gọi kiểm tra bản mới giữa trận. Bình thường trình duyệt kiểm tra khi mở trang.
- Bản B là bản A đổi manifest, `athlete.glb`, `bona.glb` và JS.

```bash
export PLAYWRIGHT_CORE=<đường dẫn playwright-core/index.mjs> BUILDS=<thư mục tạm>
node production/qa/evidence/C03/2026-12-22/build.mjs $BUILDS
node production/qa/evidence/C03/2026-12-22/c03-03.mjs   # tương tự c03-04.mjs, c03-05.mjs, dev.mjs
```

# E02 · Bốn người và camera · 2026-12-24

Chrome không giao diện (GPU thật, D3D11), máy chủ dev Vite. Cả bốn ghế chọn Kai. Chạy lại: mở máy chủ dev, đặt `URL_GAME`, rồi `node ../../E03/2026-12-24/play.mjs seats` và thêm `touch` cho 844×390.

| Ca | Quan sát | Tệp |
|---|---|---|
| E02-01 tới E02-04 | Kiểm bằng `tests/acceptance/DoublesContact.test.ts`, chạy qua | — |
| E02-05 bước 1 | Ở 0–0 người giao là s1, ở 0–1 là s4. Từ cả bốn ghế đều thấy người giao: vòng vàng dưới chân, thêm mũi tên vàng trên đầu. Đồng đội có vòng xanh lá. | `truoc-s*.png`, `sau-s*.png`, bản `-touch` |
| E02-05 bước 2 | Đồng đội đứng giữa camera và cầu thì mờ đi, ra khỏi tầm che thì hiện lại | `che.png`, `roi.png`, bản `-touch` |

**Đã sửa:** thân người xem che vòng chân của người giao đứng thẳng phía bên kia lưới (thấy rõ từ ghế s4), nên thêm mũi tên trên đầu người giao. Chính người giao không thấy mũi tên này.

**Giới hạn**
- Ghế s2, s3, s4 xem bằng công cụ dev đổi góc nhìn. Dòng nhắc giao cầu và vòng ngắm trong các ảnh đó vẫn là của s1. Vòng ngắm cũng màu xanh lá nên trong ảnh từ ghế s3 nó đè lên vòng chân của s3.
- Điện thoại là giả lập, chưa thử máy thật.

## Chạy lại trên Linux, cùng ngày

Commit c3ba59b, Chrome 158 chạy ẩn, Intel UHD 730, 1280×720 và giả lập 844×390. Ảnh: `bang-linux.jpg`.

- E02-01 đến E02-04: `DoublesContact.test.ts` đạt trên Node 22.
- E02-05: người giao là s1 ở 0–0 và s4 ở 0–1, thấy được từ cả bốn ghế. Đồng đội che cầu thì mờ đi, ra khỏi tầm che thì hiện lại.

Ghế s2, s3, s4 vẫn xem bằng công cụ dev đổi góc nhìn.

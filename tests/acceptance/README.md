# Kiểm thử theo kế hoạch Jerry Badminton

Mở [kế hoạch](../../docs/jerry-roadmap.md), [bảng tương tác](../../docs/jerry-roadmap.html) hoặc [danh mục ca](../../docs/jerry-testcases.md). Mỗi việc có một mã như E01. Mỗi ca có một mã ổn định như E01-02. Phần sau dấu gạch ngang là số thứ tự, không biểu thị độ ưu tiên.

## Tra theo chức năng

| Nhóm | Mã việc chính | Ca cần chạy lại khi có ảnh hưởng chéo |
|---|---|---|
| Sảnh, phòng chờ, hồ sơ | B01–B03, D02, D04 | A01, A04, A06, C07, E04 |
| Đấu đơn, bot, thường, bạn bè, rank, đôi | A01–A06, D01–D06, D08, E01–E05, F01–F02 | B03, C02, D07, F03, F06 |
| Mobile và PWA | C01–C03, C07 | B01, B03, D08, E05, G01 |
| Tay cầm | C08 | A03, B01, C01–C02, C05, D03, E02 |
| Xếp hạng, mùa và thống kê | F01–F03, F06 | A04, D06, D08, F05 |
| Vợt, giày, quần, áo, kho và cửa hàng | B06, B08, F04–F05 | B02, B04–B05, F06 |
| Kai, Jerry, Bona, Mai | A04, B04–B05, B08 | A05–A06, B03, B06, E02 |
| Sân trong nhà và ngoài trời | B07–B08, G01 | A03, C03, E01, F02 |
| Tin nhắn chung, trận, phòng, đội và riêng tư | D07, E04 | D04, D08, G03 |
| Tập nhanh, hướng dẫn và 12 bài Academy | A06, C04–C07 | B02, C02, E05, F03 |
| Replay, CLB và giải cộng đồng | G02–G04 | D06–D07, E04, F05–F06 |

## Quy trình cho mỗi mã việc

1. Chạy `npm run plan:case -- E01` hoặc `npm run plan:case -- E01-02` từ gốc dự án. Đối chiếu yêu cầu, điều kiện chuẩn bị và kết quả từng bước. Kiểm tra mã phụ thuộc trong plan. Ưu tiên P0 trước P1 và P2.
2. Viết ca tự động có mã trong tên `describe` hoặc `it` khi hành vi có thể kiểm tra bằng mã. Tái hiện lỗi trước khi sửa. Với chức năng chưa có, giữ đặc tả và trạng thái chưa chạy. Không tạo test rỗng hoặc coi kiểm tra JSON là chạy tính năng.
3. Triển khai, chạy lại bộ liên quan và ghi nhận các bước trên trình duyệt hoặc thiết bị thật nếu ca yêu cầu. Một ca có nhiều tổ hợp chỉ đạt khi tất cả tổ hợp đạt. Dùng tài khoản, phòng, xu và dữ liệu thử trên môi trường thử.
4. Lưu bằng chứng theo mẫu bên dưới, kiểm tra các ca hồi quy có liên quan và điều kiện chung trong mục 6 của plan. Khi một ca thất bại, lưu đầu vào gây lỗi trước khi chạy lại. Chỉ đánh dấu hoàn tất khi các kết quả đều đạt.
5. Nếu có thay đổi thiết kế, cập nhật cả yêu cầu và JSON nguồn, ghi lý do. Giữ mã cũ nếu hành vi vẫn giữ nguyên. Không tái sử dụng mã đã bỏ cho hành vi mới.

## Lệnh kiểm tra

| Lệnh | Phạm vi |
|---|---|
| `npm run test:plan` | Kiểm tra mã duy nhất, tiêu đề, cặp bước và kết quả, đủ việc, 12 bài, liên kết Vitest và đồng bộ hai bản plan. |
| `npm test -- tests/acceptance` | Chạy các tệp Vitest trong thư mục này. |
| `npm test -- tests/acceptance -t A03-03` | Ví dụ lọc các biến thể tự động của một ca đã có mã chạy. Luôn xác nhận số test thực chạy lớn hơn 0. |
| `npm run typecheck`, `npm test`, `npm run build` | Kiểm tra toàn dự án trước khi bàn giao. |
| `npm run plan:sync` | Sinh lại danh mục và liên kết trong kế hoạch sau khi đổi ca. Kiểm tra thay đổi rồi chạy lại `npm run test:plan`. |

### Nguồn có thể chỉnh sửa

[core.json](./core.json) chứa A, [alpha.json](./alpha.json) chứa B–C, [online.json](./online.json) chứa D–E và [release.json](./release.json) chứa F–G. Mỗi bản ghi có `id`, `title`, `priority`, `type`, `pre`, `steps`, `expected` và `tags`. Phần tử thứ i của `expected` là kết quả cho bước thứ i. Loại kiểm thử mô tả cách kiểm tra dự kiến, không ghi nhận trạng thái đã chạy.

[Gameplay.test.ts](./Gameplay.test.ts) kiểm tra luật, phản hồi nhịp và vật lý. [Practice.test.ts](./Practice.test.ts) kiểm tra đổi bài và thống kê. Test logic không thay thế thao tác thật trên giao diện. Ví dụ A03-07 vẫn cần kiểm tra số thông báo hiện trên HUD, A06-04 cần xem đúng số liệu trên màn hình.

### Mẫu bằng chứng cho từng lần chạy

Lưu vào `production/qa/evidence/<mã-việc>/<mã-ca>/<mã-bản-dựng>/` cùng ảnh hoặc log liên quan. Không ghi thông tin đăng nhập và dữ liệu riêng của người chơi.

| Mã ca | Phiên bản, thiết bị, cấu hình | Bước | Kết quả thực tế | Trạng thái | Bằng chứng hoặc mã lỗi |
|---|---|---|---|---|---|
| E01-02 | Điền khi thử | 1 | — | Chưa chạy | — |
| E01-02 | Điền khi thử | 2 | — | Chưa chạy | — |

Dùng bốn trạng thái **Chưa chạy**, **Bị chặn**, **Không đạt**, **Đạt**. Nêu điều kiện còn thiếu với ca bị chặn. Mỗi lần thử lại cần giữ được kết quả cũ để đối chiếu.

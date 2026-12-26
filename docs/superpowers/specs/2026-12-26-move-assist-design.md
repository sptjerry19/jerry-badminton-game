# Hỗ trợ di chuyển và màn hình dọc · Thiết kế

Việc **C09** và **C10** trong [roadmap](../../jerry-roadmap.md). Ca nghiệm thu: [C09](../../jerry-testcases.md#task-C09), [C10](../../jerry-testcases.md#task-C10). Chủ dự án duyệt hướng làm ngày 2026-12-26.

## Mục đích

Người mới và người chơi điện thoại đang phải vừa chạy, vừa ngắm, vừa chọn cú. Chế độ này bỏ phần chạy: nhân vật tự tới chỗ đón cầu, người chơi chỉ chọn cú và hướng. Trên điện thoại, chơi được bằng một ngón khi cầm dọc. Đổi lại, chế độ này có ít kỹ năng hơn.

## Chủ dự án đã quyết

- Có setting để bật. Khi bật, nhân vật tự di chuyển, không cần WASD.
- Chỉ còn hai cú: bỏ nhỏ và phông.
- Điện thoại dùng màn hình dọc và vuốt: nhẹ sang trái/phải là bỏ nhỏ trái/phải, mạnh là phông.
- Không cho chọn trong đấu rank. Các chế độ còn lại được dùng.

## Luật chơi

| Thao tác | Điện thoại | PC | Tay cầm |
|---|---|---|---|
| Di chuyển | Tự động | Tự động | Tự động |
| Bỏ nhỏ | Vuốt nhẹ | Chuột phải | LT |
| Phông | Vuốt mạnh | Chuột trái | RT |
| Trái/phải | Hướng vuốt | Tâm ngắm ở nửa sân nào | Như PC |
| Giao ngắn/dài | Vuốt nhẹ/mạnh | Chuột phải/trái | LT/RT |

1. **Tự chạy.** Sau khi đối thủ chạm cầu 0,25 giây, nhân vật đi bộ tới chỗ đón. Đánh xong thì về giữa sân. Không chạy nhanh, nhảy, nhoài. Cầu rơi ngoài biên hơn 30 cm thì không đuổi.
2. **Ra lệnh.** Không ra lệnh thì không vung. Lệnh có thể ra ngay khi cầu còn bay tới; vợt tự vung khi cầu vào tầm. Lệnh ra trước cú chạm của đối thủ tối đa 0,5 giây vẫn được giữ. Lệnh sau thay lệnh trước.
3. **Bỏ nhỏ** nhắm cách lưới 1,2 m. **Phông** nhắm cách lưới 5,6 m; nếu cầu ngang vai hoặc thấp thì thành cú nâng. Cả hai nhắm lệch 1,6 m sang bên đã chọn.
4. **Thể lực** không đổi. Chế độ này không có thao tác nào tốn thể lực.
5. **Vuốt.** Dưới 8% cạnh ngắn màn hình là chạm, không ra lệnh. Vuốt xuống không ra lệnh. Mạnh hay nhẹ tính theo tốc độ ngón trong 80 ms cuối. Vuốt thẳng đứng lấy hướng theo nửa màn hình nơi ngón nhấc lên.

## Phạm vi

| Chế độ | Hỗ trợ |
|---|---|
| Đơn với bot, tập tự do và bài tập nhanh | Có |
| Phòng bạn bè, đấu thường, giao hữu CLB, giải đấu (đơn) | Có |
| Đấu xếp hạng | **Không**; ô setting bị khóa trong trận và có lời báo |
| Đánh đôi | Chưa có ở bản đầu |
| Bài học Học viện và bài tân thủ | Không, vì các bài này chấm di chuyển và nhiều loại cú |

Setting lưu theo hồ sơ, mặc định tắt. Tắt setting thì mọi thứ như hiện nay. Vào trận không được dùng hỗ trợ không làm đổi lựa chọn đã lưu.

**Không làm:** đánh đôi có hỗ trợ, màn hình dọc khi tắt hỗ trợ, thanh chỉnh lực vuốt, bot chơi thay cú đánh, đổi luật rank.

## Kết quả đo trước khi thiết kế

Bản thử nằm ngoài repo, chạy bằng mô phỏng thật (`HeadlessSingles`). Người chơi giả lập ra lệnh sau 0,35 giây, chọn ngẫu nhiên cú và hướng. Mẫu nhỏ, mỗi dòng dưới đây chỉ có 3–19 pha, nên chỉ dùng để chọn giá trị khởi điểm.

| Cấu hình | Bot | Thắng–thua | Đón được cầu trong sân |
|---|---|---:|---:|
| Chạy nhanh, không trễ | Vừa | 11–3 | 97% |
| Chạy nhanh, không trễ | Khó | 7–1 | 100% |
| Đi bộ, không trễ | Vừa | 11–3 | 97% |
| Đi bộ, không trễ | Khó | 3–0 | 100% |
| **Đi bộ, trễ 0,25 giây** | Vừa | 9–10 | 83% |
| **Đi bộ, trễ 0,25 giây** | Khó | 5–6 | 89% |
| **Đi bộ, trễ 0,25 giây** | Dễ | 16–0 | 100% |

- Chạy thẳng tới chỗ đón mà không có độ trễ thì quá mạnh. Vì vậy chọn đi bộ và trễ 0,25 giây; ca C09-05 giữ mức này.
- Ra lệnh chậm vẫn bị phạt: ở cấu hình chạy nhanh, chờ 0,9 giây thì chỉ đón được 62%.
- Với cách chọn cú hiện tại, khoảng 13–27% cú phông thành tạt khi đấu bot Vừa và Khó, vì cầu ngang vai. Sửa luật chọn cú như ở mục Kiến trúc thì không còn cú tạt nào.
- Camera hiện tại khi cầm dọc chỉ thấy khoảng 4,3 m bề ngang ở lưới, trong khi sân đơn rộng 5,18 m. Camera cao 11,3 m sau vạch cuối thấy đủ bốn góc ở 390×844, sân chiếm khoảng 60% chiều cao.

## Các hướng đã cân nhắc

1. **Tạo lệnh ngay trên máy người chơi (đã chọn).** Bộ hỗ trợ sinh ra cùng loại lệnh như bàn phím và cảm ứng. Mô phỏng, dự đoán mạng và máy chủ dùng nguyên. Hạn chế: máy chủ không biết ai đang bật hỗ trợ.
2. **Máy chủ tự di chuyển nhân vật.** Kiểm soát được trong rank, nhưng phải đổi giao thức và dự đoán mạng, còn chơi offline vẫn cần bản riêng.
3. **Cho bot chơi thay phần di chuyển.** Tái dùng nhiều nhất, nhưng bot gắn việc chạy với ngắm, chọn cú và sai số ngẫu nhiên; tách ra rủi ro hơn viết phần chạy nhỏ riêng. Bài mẫu của Học viện cũng đã chạy theo điểm rơi bằng cách tương tự.

## Kiến trúc

```
chuột / tay cầm ─┐
                 ├─> AssistControl ──> PlayerIntent ──> mô phỏng hoặc máy chủ
SwipeInput ──────┘        │
                      AutoRun
```

- `src/assist/AutoRun.ts`: từ cầu và người chơi tính hướng đi. Không đọc DOM, không ngẫu nhiên.
- `src/assist/AssistControl.ts`: giữ lệnh đang chờ, ghép với `AutoRun`, ghi đè `PlayerIntent`.
- `src/assist/assistRules.ts`: một hàm trả lời "trận này có được dùng không".
- `src/core/SwipeInput.ts`: đổi đường đi của ngón tay thành lệnh. Không đọc DOM, nhận thời gian từ ngoài.
- `src/camera/portraitView.ts`: vị trí camera dọc cho từng phía và tỷ lệ màn hình.
- Số chỉnh được nằm trong `config.assist`.

**Luật chọn cú.** `SwingSystem` đã có lệnh gộp `autoStroke`: ngắm gần thì bỏ nhỏ, ngắm sâu thì phông, tạt hoặc nâng theo tầm cầu. Nút dưới đi cùng `autoStroke` hiện không nguồn nào gửi, nên dùng tổ hợp đó cho hỗ trợ: ngắm sâu chỉ còn phông hoặc nâng. Hai cờ này đã có trên đường truyền, vì vậy không tăng `PROTOCOL_VERSION`. Máy khách và máy chủ phải phát hành cùng nhau; máy chủ cũ sẽ hiểu cú phông ngang vai là tạt.

**Điện thoại.** Khi hỗ trợ bật, cần di chuyển và các nút đánh ẩn đi, vùng vuốt phủ sân, chừa thanh trên và 24 px hai mép để không đụng thao tác quay lại của trình duyệt. Cầm ngang vẫn vuốt được với camera hiện tại. Tỷ lệ rộng/cao từ 0,75 trở xuống thì dùng camera dọc. Khóa ngang khi toàn màn hình được bỏ nếu hỗ trợ bật; `manifest` đổi sang cho phép mọi chiều.

## Giới hạn đã biết

- Khóa rank nằm ở máy khách. Người sửa máy khách vẫn có thể tự chạy, giống như họ có thể viết công cụ tự chơi hiện nay.
- Ngưỡng vuốt nhẹ/mạnh là giá trị thử. Chỉ chốt sau khi đo trên Android và iPhone thật (C10-05).
- Bật hỗ trợ trong phòng bạn bè hoặc giải đấu không báo cho đối thủ.

## Phần tự quyết khi viết tài liệu này

Chủ dự án xem lại nếu muốn khác: chỉ đi bộ và trễ 0,25 giây để cân bằng; tắt hỗ trợ trong bài học; cho dùng trong giải đấu và giao hữu CLB vì chỉ rank bị cấm; tay cầm dùng RT/LT; vuốt thẳng đứng lấy hướng theo nửa màn hình.

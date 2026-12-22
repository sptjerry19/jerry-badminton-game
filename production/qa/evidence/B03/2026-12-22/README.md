# B03 · Dựng sảnh 3D và luồng vào trận (2026-12-22)

**Kết quả lần đo đầu: CHƯA ĐẠT.** Trượt B03-01 bước 1, B03-02 bước 1 (thiếu tóm tắt) và cả hai bước của B03-04. B03-03 đạt với tài nguyên thay thế. Bốn lỗi 1–4 đã sửa trong ngày, xem "Sau khi sửa" ở cuối. Ca B03-02 và B03-03 đã được người dùng duyệt viết lại cho khớp game. Cả bốn ca đạt trên Chrome; **B03 chưa đóng** vì còn chờ B01.

Môi trường: Linux, Node 22.22.1, Chrome 158 ẩn, dựng hình bằng phần mềm (chậm hơn máy có GPU). Mã đo là bản chụp cây làm việc lúc 13:59, không phải cây đang sửa. Không có `pageerror` hay lỗi console trong các lượt đã ghi.

| Ca · bước | Kết quả | Quan sát | Bằng chứng |
|---|---|---|---|
| B03-01 · 1 | **Không đạt** | Logo và thẻ tên đọc được. Kai mặc định là ảnh phẳng `/ui/kai.png`: kéo ngang đổi 0 điểm ảnh, cả chuột và cảm ứng. Kai và Mai đều không có chuyển động chờ: 11 ảnh trong 5 giây trùng khít. | `lobby.json`, `lobby-*-kai*.png` |
| B03-01 · 2 | Đạt | Thẻ tên và mẫu 3D là Mai, kéo chỉ đổi vùng mẫu. Thả ngoài vùng thì mẫu ngừng xoay, lựa chọn giữ nguyên, nút Chọn sân bấm được ngay. | `lobby.json`, `lobby-*-mai*.png`, `lobby-*-after-release.png` |
| B03-02 · 1 | **Không đạt phần tóm tắt** | Không có bước hay thẻ tóm tắt; cấu hình chỉ hiện ở bảng chọn của sảnh. Phần còn lại đạt với chuột, phím, cảm ứng: sân Professional Arena, Khó, 11 điểm, kết quả "Mai 11 : 9 Kai". | `match-*.json`, `match-*-lobby.png`, `-start.png`, `-result.png` |
| B03-02 · 2 | Đạt | Đấu lại từ 0–0, cùng sân, cặp nhân vật, điểm, độ khó, thể lực 100. Về sảnh: HUD ẩn, cấu hình giữ nguyên, đổi điểm và nhân vật được. Cả ba phương thức. | `match-*.json`, `match-*-rematch.png`, `-back.png` |
| B03-03 · 1 | Đạt với tài nguyên thay thế | Giữ `bona.glb`, chọn Training Center, hủy khi chưa có phản hồi: sảnh mở lại, chỉ một trận Jerry Outdoor. Nút hủy ghi "Về menu", không phải "Hủy"; Esc cũng hủy. | `load.json`, `load-*-loading.png` |
| B03-03 · 2 | Đạt với tài nguyên thay thế | Phản hồi trả sau khi đã vào trận: sân, nhân vật, số phiên, HUD, AudioContext và số âm phát không đổi. Ở lại sảnh thì không có trận tự mở. | `load.json`, `load-*-after-late.png` |
| B03-04 · 1 | **Không đạt** | Mục khóa không tạo trận, không gửi yêu cầu. Nhưng Đánh đôi, Phòng bạn bè, Đấu thường, Xếp hạng, Sự kiện, Bạn bè, Tin nhắn không có lời giải thích; chạm vào không hiện gì. Chỉ hộp thư có nhãn "chưa mở", dành cho trình đọc màn hình. | `guard-locked.json`, `locked-*.png` |
| B03-04 · 2 | **Không đạt với phím Enter** | Enter hai lần cách 60, 120, 200 ms tạo hai phiên; 400 ms tạo một. Vẫn một HUD và một cặp người chơi. Chuột, cảm ứng và Space tạo một phiên. | `guard-*.json`, `double-enter.json`, `double-*.png` |

## Lỗi và cách sửa đề xuất (lúc đo lần đầu)

1. **Kai không xoay được.** `src/ui/MainMenu.ts:49` thoát sớm khi Kai mặc đồ mặc định nên không dựng mẫu 3D. Sửa: bỏ dòng 49.
2. **Không có chuyển động chờ.** `src/ui/FittingViewer.ts:48` đặt tư thế một lần; `draw()` (dòng 64) chỉ chạy khi tải, kéo, đổi đồ hoặc đổi cỡ. Sửa: vòng `requestAnimationFrame` thêm nhịp thở nhỏ khi canvas đang hiện, dừng khi ẩn hoặc `dispose()`. Lớp này cũng dùng ở màn Trang bị.
3. **Enter hai lần tạo hai phiên.** `src/ui/MainMenu.ts:24` ẩn màn nhưng nút vẫn giữ tiêu điểm tới lần dựng hình kế tiếp (đo được 322–2249 ms), nên Enter thứ hai bấm vào nút đã ẩn. Sửa: trong `hide()`, bỏ tiêu điểm nếu nó nằm trong màn đang ẩn. Đã thử trên bản sao tạm: 5/5 lượt một phiên (`double-enter-with-fix.json`). Máy có GPU nhanh sẽ khó gặp hơn; chưa đo.
4. **Mục khóa không giải thích.** `src/ui/MainMenu.ts:103,105,106,150`. Sửa: thêm chữ "chưa mở" vào nhãn các mục này.
5. **Thiếu tóm tắt.** Cần người duyệt chọn: thêm thẻ tóm tắt trước khi vào trận, hoặc sửa ca B03-02 để công nhận bảng cấu hình ở sảnh.

## Tiền đề của B03-03 không khớp mã

Sân dựng bằng mã, đổi đồng bộ trong `CourtScene.switchTo` (`src/court/CourtRegistry.ts`). Đổi cả ba sân: 0 yêu cầu mạng sau khi xác nhận, không qua màn tải. Vì vậy không thể giữ phản hồi của Training Center; chỉ mẫu nhân vật `.glb` có trạng thái tải. Ca này cần viết lại.

## Giới hạn

- Cảm ứng là giả lập của Chrome (844×390), không phải điện thoại thật.
- Danh sách `<select>` gốc nằm ngoài trang: chuột và chạm chỉ mở được, mục bên trong chọn bằng phím. Sân, nhân vật và các nút dùng đúng chuột hoặc chạm.
- Trận 11–9 là kịch bản: autoplayer dev và bot giao cầu thật, sau đó cầu được đặt rơi trong hoặc ngoài ô nhận. Trọng tài và luật của game tính cả 20 điểm; không gọi `setScore`. Không phải trận người chơi.
- Phản hồi bị giữ hơn 10 giây, tới khi trận mới đã mở, thay vì đúng 5 giây.
- Âm thanh kiểm bằng bộ đếm, không nghe. Chưa thử màn tải lỗi và nút Thử lại.
- `isolated-chromium/` là bằng chứng của menu cũ, không dùng cho kết luận này.

## Chạy lại

Từ gốc repo, đặt `PLAYWRIGHT_CORE=<đường dẫn playwright-core/index.mjs>` và, nếu cần, `ROOT=<cây mã>`, rồi chạy `node production/qa/evidence/B03/2026-12-22/<tệp>`: `lobby.mjs`, `match.mjs mouse|keyboard|touch`, `load.mjs`, `guard.mjs locked|mouse|keys|touch`, `double-enter.mjs`.

## Sau khi sửa (cùng ngày, đo trên cây làm việc)

Kết quả trong `sau-khi-sua/`. Không có lỗi trang.

| Ca · bước | Kết quả | Quan sát |
|---|---|---|
| B03-01 · 1 | Đạt | Kai và Mai là mẫu 3D có nhịp thở: 11/11 ảnh trong 5 giây khác nhau. Kéo ngang đổi vùng mẫu, 0 điểm ảnh đổi ở phần còn lại. Chuột và cảm ứng giả lập. |
| B03-01 · 2 | Đạt | Thả ngoài vùng: 0 điểm ảnh đổi sau khi thả, nút kế tiếp bấm được. Đo với "giảm chuyển động" để nhịp thở không lẫn vào phép đo. |
| B03-04 · 1 | Đạt | Mọi mục khóa ghi "Chưa mở". Không tạo trận, không gửi yêu cầu. |
| B03-04 · 2 | Đạt | Enter hai lần cách 0, 60, 120, 200, 400 ms và Space: luôn một phiên, một HUD. |

- `idle-loop.json`: vòng thở dừng khi vào trận (0 lần vẽ/giây), chạy lại khi về sảnh; màn Trang bị cũng có nhịp thở.
- Máy bật "giảm chuyển động" thì mẫu đứng yên, vẫn xoay được.
- Chuột và chạm hai lần (B03-04 · 2) không đo lại; lần đầu đã đạt.
- Chưa đo trên điện thoại thật.

### B03-02 và B03-03 theo nội dung mới

Người dùng duyệt sửa hai ca. B03-02: bảng chọn và thẻ tên ở sảnh là phần tóm tắt. B03-03: giữ phản hồi mẫu nhân vật thay cho sân, vì sân không tải riêng. Chạy lại cả hai trên cây làm việc sau khi sửa.

| Ca | Kết quả | Quan sát |
|---|---|---|
| B03-02 | Đạt | Chuột, phím, cảm ứng giả lập: sảnh hiện Mai, Kai, Khó, 11 điểm, Professional Arena; trận mở đúng các lựa chọn đó. Kết quả "Mai 11 : 9 Kai" theo kịch bản. Đấu lại từ 0–0, về sảnh thao tác được. |
| B03-03 | Đạt | Về menu khi mẫu Bona đang tải; một trận Jerry Outdoor. Phản hồi về sau 11 và 21 giây: sân, nhân vật, HUD, số phiên, âm thanh không đổi. |

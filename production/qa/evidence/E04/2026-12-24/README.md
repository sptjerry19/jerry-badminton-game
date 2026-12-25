# E04 · Phòng đôi, đổi chỗ và chat đội · 24/12/2026

Đo trên một Chrome headless với bốn trang (bốn tài khoản giả), máy Linux có GPU: 1280×720, giả lập cảm ứng 844×390 và hai trang 960×540. Máy chủ trận là bản build thật, API Jbam là bản giả, client chạy từ máy chủ phát triển của Vite. Trong trận, bốn nhân vật do chương trình `AutoPlayer` điều khiển qua đúng đường gửi lệnh của người chơi. Lần chạy ghi trong `e04.json` dùng một bản chụp của mã nguồn lúc gần 0 giờ ngày 25/12, sau vòng sửa thứ nhất, để không lẫn mã người khác đang viết dở. **Chưa thử trên điện thoại thật, mạng thật, qua nginx hay với API Jbam thật.**

| Tệp | Nội dung |
|---|---|
| `phong-cho-xin-doi-cho-1280x720.jpg`, `phong-cho-844x390.jpg` | Phòng chờ có máy, chỗ trống và một lời xin đổi chỗ, nhìn từ người được hỏi và người hỏi. |
| `phong-cho-du-bon-nguoi.jpg` | Đủ bốn người, chat phòng, chữ giống HTML vẫn là chữ. |
| `phong-cho-chat-844x390.jpg` | Chủ phòng còn chờ người, cửa sổ thấp: tin mới nằm trong tầm mắt. |
| `ba-dong-dai-*.jpg` | Ba dòng chat dài trong trận, không đè nút gọi đồng đội. |
| `go-chat-trong-tran-*.jpg` | Ô chat mở trong trận, bàn phím và cảm ứng. |
| `tran-doi-*.jpg`, `ba-nguoi-mot-may.jpg` | Trận bốn người, và trận ba người với một máy. |
| `ket-qua-*.jpg` | Kết quả trận đôi; `ket-qua-don-844x390.jpg` là trận đơn. |
| `cho-dong-doi-844x390.jpg`, `sau-khi-mat-nguoi-1280x720.jpg` | Chờ người mất kết nối, rồi về phòng chờ khi hết giờ. |
| `xem-lai-tran-doi.jpg` | Xem lại trận đôi online từ lịch sử. |
| `phong-don-1280x720.jpg` | Phòng đơn như trước, thêm ô chat. |
| `e04.json`, `e04.mjs` | Kết quả từng phép kiểm và cách chạy lại. |

## Kết quả

Cả 41 phép kiểm trong Chrome đều đạt.

"Tự động" là `tests/online/serverDoubles.test.ts`: máy chủ, phiên và client thật, đồng hồ và mạng giả lập, không có hình.

- **E04-01, 02, 03, 04**: cả bốn cách xếp người đều đánh tới hết trận 11 điểm trong phần tự động: 1+3 là 11–5, 2+2 là 11–6, 3+1 là 9–11, 4+0 là 7–11. Mọi máy cùng tỷ số, người thắng và thứ tự giao, sau đó giữ đúng chỗ. Một kết quả cho mỗi trận, loại `private`, không có rank. Trong Chrome, trận 4+0 đánh tới hết (tỷ số trong `e04.json`), 3+1 chỉ thử lúc vào trận, 1+3 và 2+2 chưa thử.
- **E04-01**: máy chỉ vào ghế khi chủ phòng bảo. Người vào sau nhận chỗ trống trước, rồi mới tới chỗ của máy.
- **Đổi chỗ**: chỗ trống hay chỗ của máy nhận ngay, chỗ của người khác phải được đồng ý trong 20 giây. Đổi xong không ai còn sẵn sàng.
- **E04-05**: tin đội chỉ tới đội lúc gửi, đổi đội không nhận tin cũ (tự động). Trong Chrome, tin đội gửi giữa trận chỉ tới đúng hai người.
- **E04-06**: vào lại sau 25 giây thì đúng chỗ, đúng tỷ số và người giao, không có người thứ năm (tự động). Trong Chrome mỗi máy có đủ bốn nhân vật và chỉ điều khiển chỗ của mình.
- **Mất người**: ba người còn lại đọc được ai mất kết nối. Hết 30 giây thì đội người đó thua, ba người về phòng chờ, chỗ trống không tự thành máy.
- **E05-02**: hai đồng đội chạm cách nhau 2 ms thì người chạm trước đánh trúng, lệnh nào tới trước cũng vậy, bốn máy nhận cùng một quỹ đạo (tự động, ở cả hai sân; cú vung và chỗ chạm được đặt sẵn, không phải do người chơi bấm). Phần điện thoại và camera chưa thử.
- **E05-03**: mất mạng 5 giây giữa pha và mất mạng ngay sau điểm cuối đều về đúng trạng thái, chỉ một kết quả (tự động).
- **Xem lại**: mở trận đôi từ lịch sử thấy bốn người và đúng tỷ số cuối.
- **Trận đơn**: đánh tới hết trong Chrome, hai máy cùng tỷ số. Dữ liệu gửi xuống không đổi so với trước: khoảng 13,5 kB mỗi giây cho mỗi máy. Trận đôi khoảng 17,2 kB xuống và 4 kB lên.
- **Menu online khi chưa đăng nhập**: từ "Đăng nhập" sang "Hồ sơ khách trên máy này" rồi bấm được "Quay lại".

## Lỗi mà phép thử này tìm ra, đã sửa

- Trận đơn online không vào được sân ("Lỗi tải sân") vì phần chọn nhân vật cho trận đôi cần hai người mỗi bên. Có thêm bài thử trong `tests/online/clientSeatView.test.ts`.
- Trên màn 844×390, ô chat mới đẩy nút "Đấu lại" ra ngoài màn hình. Nay hàng nút luôn nằm trong tầm mắt.

## Sau vòng xem lại thứ nhất

Phần máy chủ kiểm bằng `tests/online/serverFairness.test.ts`, phần màn hình bằng Chrome; các phép kiểm này đều hỏng trên bản cũ.

- Điểm cuối đã ghi thì trận tính theo tỷ số, dù người thắng rời hay mất mạng trước khi kết quả hiện ra (đơn, 2+2, 1+3).
- Vào lại liên tục không còn giữ trận đứng mãi: thời gian cả phòng phải chờ trừ vào 90 giây của người đó, mỗi lần vào lại trừ thêm 2 giây, hết thì thua. Tải lại trang hay đổi máy vài lần vẫn chơi tiếp.
- Chủ phòng rời thì người đang có mặt lên thay. Người khác đổi luật không kéo dài thời gian chờ người vắng. Lời từ chối đổi chỗ giữ nguyên đủ thời gian.
- Chat bỏ các chữ không nhìn thấy và chồng dấu; tiếng Việt viết bằng dấu rời vẫn nguyên vẹn.
- Danh sách chat luôn mở ở tin mới nhất. Trên màn 844×390 tin mới nằm trên các câu có sẵn nên đọc được ngay. Trong trận mỗi dòng tối đa hai hàng, màn cảm ứng hiện hai dòng cuối.

## Giới hạn

- Bộ gõ tiếng Việt được thử bằng sự kiện ghép chữ giả lập của Chrome, không phải Unikey, ibus hay bàn phím điện thoại.
- Chưa có tổ đội và hàng đợi đôi (E05, F02).
- Cần chạy lại khi phần đồ mới (D04) xong, vì phần đó còn đang sửa.
- Chat trong bảng tạm dừng dùng cùng cách sửa nhưng chưa xem riêng.
- Chưa đo tải máy chủ và GPU của trận đôi so với trận đơn (E05-04).

## Chạy lại

Từ gốc repo, cần `PLAYWRIGHT_CORE` trỏ tới `playwright-core/index.mjs`. Chạy đủ mất khoảng bảy phút; `PARTS=guest,singles` chạy riêng vài phần (`guest`, `room`, `typing`, `match`, `lost`, `singles`).

```bash
npm run build:server
```

```bash
PORT=5711 CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" node production/qa/evidence/E04/2026-12-24/e04.mjs
```

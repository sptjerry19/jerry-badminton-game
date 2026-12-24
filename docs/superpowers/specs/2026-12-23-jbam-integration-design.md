# Nối game vào Jbam: tài khoản, bạn bè, tin nhắn chung

Ngày: 2026-12-23 · Trạng thái: chờ duyệt

Các repo liên quan: game (repo này), web Jbam (`D:\jerry\jerryBadminton\frontend`), API Jbam (`D:\jerry\jerryBadminton\backend`).

## 1. Mục đích

Thành viên Jbam mở game là chơi được bằng tài khoản sẵn có, thấy đúng bạn bè và tin nhắn của mình. Lý do này do Claude suy ra từ yêu cầu; người dùng đã được hỏi và không sửa.

**Mục tiêu**
1. Một tài khoản, một lần đăng nhập cho cả web Jbam và game.
2. Bạn bè và tin nhắn trong game là chính dữ liệu của Jbam, không có bản sao.
3. Chơi khách và chơi khi mất mạng vẫn như hiện nay.

**Không làm đợt này**
- Trạng thái online, mời bạn vào trận, phòng online, chat trong trận.
- Đồng bộ sao Học viện, trang phục, xu, lịch sử trận lên tài khoản. Chúng vẫn nằm trên máy.
- Gửi ảnh hoặc video, bài viết, story, quên mật khẩu trong game (dẫn sang web Jbam).

**Coi như thất bại nếu**
- Jbam lỗi làm game không vào trận được.
- Mở game làm người dùng bị đăng xuất khỏi Jbam.
- Khung chat che sân hoặc phím gõ chat điều khiển nhân vật.

## 2. Các cách đã xét

| Cách | Đánh đổi |
|---|---|
| **A. `jbam.id.vn/badminton/`** (người dùng chọn) | Chung phiên đăng nhập, API và realtime. Phải sửa đường dẫn và chế độ offline |
| B. Tên miền phụ | Ít sửa đường dẫn, nhưng trình duyệt không chia sẻ phiên; cần thêm bước chuyển phiên ở backend |
| C. Nhúng iframe | Dễ vướng khóa chuột, toàn màn hình, cảm ứng; vẫn phải làm gần hết việc của A |

## 3. Người chơi thấy gì

**Góc hồ sơ ở sảnh**
- Chưa đăng nhập: như hiện nay, thêm nút "Đăng nhập Jbam".
- Đã đăng nhập: tên và avatar Jbam, nút "Đăng xuất". Đăng xuất ở đây là đăng xuất cả web Jbam.
- Form trong game gồm đăng nhập và đăng ký. "Quên mật khẩu" mở trang `/forgot-password` của Jbam.

**Ngăn "Bạn bè"**
- *Bạn bè*: danh sách; mỗi người có nút "Nhắn tin" và "Hủy kết bạn" (hỏi lại trước khi hủy).
- *Lời mời*: "Đồng ý" / "Từ chối".
- *Tìm bạn*: tìm theo tên hoặc username, nút "Kết bạn". Đổi chữ gợi ý hiện tại, vì API không tìm theo ID.

**Ngăn "Tin nhắn"**
- *Tất cả* / *Chưa đọc*, bấm vào để mở cuộc trò chuyện, kéo lên để xem tin cũ.
- Gửi tin chữ tối đa 5.000 ký tự. Gửi lỗi thì giữ lại nội dung và có nút "Gửi lại".
- Tin có ảnh hoặc video hiện là "[Ảnh/Video]" kèm liên kết mở Jbam.
- Người lạ: theo luật Jbam, chỉ gửi được một tin cho tới khi người kia chấp nhận.

**Trong trận**: không mở khung chat. Số tin chưa đọc hiện ở menu tạm dừng và ở sảnh.

**Trạng thái phải có ở mỗi ngăn**: chưa đăng nhập, đang tải, trống, lỗi kèm "Thử lại", mất mạng.

## 4. Phần việc trong game

- **`src/social/JbamClient.ts`**: gọi `/api`, bóc lớp `{success, message, data}`, trả lỗi có kiểu. Nhận `fetch` và kho lưu trữ từ ngoài để test được.
- **`src/social/JbamSession.ts`**: phiên đăng nhập.
- **`src/social/JbamRealtime.ts`**: nhận tin mới. Dùng `pusher-js`, thư viện duy nhất thêm vào, chỉ tải sau khi đăng nhập.
- **`src/ui/CommunityPanel.ts`**: tách ngăn Bạn bè/Tin nhắn ra khỏi `MainMenu.ts`. Ngăn "Sự kiện" giữ nguyên.
- Tên, tin nhắn và mọi dữ liệu từ server chỉ đưa vào trang bằng `textContent`, không dùng `innerHTML`: game và Jbam chung phiên, nên lỗi chèn mã ở game sẽ lộ tài khoản Jbam.
- Ô nhập trong ngăn chặn `keydown`/`keyup` lan ra ngoài, như `GuestProfileMenu` đang làm.
- Hồ sơ khách trên máy giữ nguyên và không gắn với tài khoản. Tài khoản chỉ đổi tên và avatar hiển thị.

### API dùng lại, không thêm endpoint

| Việc | Endpoint (dưới `/api`) |
|---|---|
| Đăng nhập, đăng ký, đăng xuất, gia hạn, thông tin | `POST /login`, `/register`, `/logout`, `/refresh`; `GET /me` |
| Danh sách bạn, lời mời | `GET /profiles/{id}/people/friends`, `/people/requests` |
| Tìm người | `GET /people?search=` |
| Kết bạn, đồng ý, từ chối, hủy | `POST /profiles/{id}/relationship` với `action` = `request`, `accept`, `reject`, `unfriend` |
| Cuộc trò chuyện | `GET/POST /conversations`, `PUT /conversations/{id}/accept`, `/read` |
| Tin nhắn | `GET/POST /conversations/{id}/messages`; mỗi tin gửi kèm `client_message_id` (UUID), gửi lại dùng cùng UUID nên không bị trùng |
| Số chưa đọc | `GET /me/social-counts` |
| Realtime | kênh `private-users.{id}`, xác thực qua `POST /broadcasting/auth`; sự kiện `MessageSent`, `MessageRead`, `ConversationChanged`, `NotificationChanged` |

Sự kiện realtime chỉ mang mã, nên game nhận xong sẽ gọi API lấy nội dung. Từ chối lời mời và hủy kết bạn không phát sự kiện, nên danh sách bạn được tải lại mỗi khi mở ngăn. Khi realtime không nối được, game hỏi số chưa đọc mỗi 30 giây lúc ở sảnh, và dừng khi đang trong trận.

### Phiên đăng nhập

- Dùng đúng hai khóa của web Jbam trong `localStorage`: `bm_token` và `bm_user`. Đọc lại `bm_token` trước mỗi lần gọi và nghe sự kiện `storage` để theo kịp tab khác.
- Web Jbam gia hạn 60 giây trước khi hết hạn. Game gia hạn sớm hơn: 5 phút trước hạn, hoặc còn 20% thời hạn nếu phiên ngắn hơn 25 phút. Nhiều tab game dùng Web Locks để chỉ một tab gia hạn.
- Gặp lỗi 401: nếu token trong kho đã khác token vừa gửi thì thử lại một lần; nếu không thì xóa phiên và về chế độ khách. Mất mạng không xóa phiên.
- Giới hạn có sẵn của Jbam: phiên hết hạn hẳn thì không gia hạn được. Mặc định trong code là 60 phút; giá trị trên server thật chưa kiểm tra. Đóng hết tab quá thời gian đó thì phải đăng nhập lại.

## 5. Đưa game về `/badminton/`

- `vite.config.ts`: `base: '/badminton/'`. Các đường dẫn bắt đầu bằng `/models`, `/icons`, `/ui`... trong TypeScript chuyển sang `import.meta.env.BASE_URL`. Kiểm cả CSS, `index.html` và manifest.
- Manifest: `id`, `start_url`, `scope` là `/badminton/`.
- Offline: đăng ký `/badminton/sw.js`, phạm vi `/badminton/`; danh sách file có tiền tố này. Service worker chỉ trả file của bản build, không đụng `/api` hay trang Jbam. Bài test offline hiện có phải vẫn qua mà không sửa.
- Game chạy trong container nginx riêng trên mạng `jb_net`, nên phát hành game và web độc lập. `index.html` và `sw.js` gửi kèm `no-cache`. Khóa Reverb công khai được truyền lúc build.
- Dữ liệu khách lưu ở địa chỉ khác không tự chuyển sang `jbam.id.vn`.

## 6. Phần việc trong web Jbam

Backend không đổi. Web cần:
1. **`docker/nginx.conf`, `docker/nginx.http.conf`**: thêm `location ^~ /badminton/` chuyển tới container game, và chuyển `/badminton` sang `/badminton/`. Dùng `resolver` với biến như phần Reverb, để Jbam vẫn chạy khi game tắt.
2. **`src/api/client.js`**: khi gặp 401, chỉ xóa phiên nếu token bị từ chối vẫn là token đang lưu.
3. **`src/composables/useAuth.js`**: nghe sự kiện `storage`, để đổi tài khoản trong game thì tab Jbam cập nhật theo, tránh hiện người này mà thao tác bằng tài khoản người kia.
4. **`vite.config.js`**: khi phát triển, chuyển `/badminton` sang cổng 5181 để thử chung phiên trên một địa chỉ.
5. Thêm liên kết vào game ở trang `/games`.

Repo web đang có thay đổi chưa commit của việc khác. Mục 1 đến 4 không trùng các file đó; mục 5 kiểm lại trước khi sửa.

## 7. Kiểm chứng

**Unit test (Vitest)**: bóc dữ liệu và lỗi API; 401 với token cũ và token hiện tại; thời điểm gia hạn; đổi tài khoản từ tab khác; gửi lại giữ nguyên UUID; dự phòng khi mất realtime.

**Trên trình duyệt, với Jbam chạy cục bộ và hai tài khoản thử**
1. Đăng nhập ở Jbam, mở game thấy đúng tên; đăng xuất ở game thì Jbam cũng đăng xuất.
2. A gửi lời mời trong game, B đồng ý trên web, cả hai thấy nhau trong danh sách.
3. Nhắn qua lại giữa game và web, tin mới tự hiện, số chưa đọc đúng.
4. Mở cả hai tab qua một lần gia hạn (đặt thời hạn ngắn), không tab nào bị đăng xuất.
5. Tắt API: vẫn vào và chơi hết trận với máy.
6. Mất mạng: mở lại `/badminton/` vẫn chơi được, và trang Jbam không bị ảnh hưởng.
7. Gõ "WASD" và phím cách trong chat không làm nhân vật cử động.
8. Ảnh chụp từng ngăn ở máy tính và điện thoại ngang, lưu trong `production/qa/evidence/`.

Cuối cùng chạy toàn bộ test hiện có và `npm run build`.

## 8. Thứ tự làm

1. Đưa game về `/badminton/`, offline vẫn chạy.
2. Đăng nhập chung, kèm mục 2 đến 4 của web Jbam.
3. Bạn bè.
4. Tin nhắn và realtime.
5. nginx, container, liên kết từ Jbam. Chỉ đưa lên server khi người dùng yêu cầu.

## 9. Lỗ hổng cần xử lý trước khi phát hành

`POST /api/forgot-password` của Jbam trả thẳng `reset_token` cho người gọi (`AuthController::forgotPassword`, `AuthService::forgotPassword`), và trang quên mật khẩu dùng luôn mã đó. Theo code, ai biết email của một thành viên cũng đặt lại được mật khẩu của người đó. Cách sửa là gửi mã qua email và luôn trả cùng một câu trả lời, dù email có tồn tại hay không. Việc này nằm ngoài phạm vi nối game, cần người dùng quyết định riêng.

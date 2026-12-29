# Đề xuất API cho Jbam: quà/thư và báo cáo trận

> **Đây là đề xuất của phía game cầu lông. Nhóm backend Jbam CHƯA đồng ý, và chưa có API nào dưới đây ở Jbam** (trừ `match-reports` cho đấu đơn đang dùng). Phía game mới chỉ thử với Jbam giả.

Cả hai lời gọi đi từ máy chủ trận sang Jbam, không đi từ trình duyệt. Ví xu, XP và hộp thư là của Jbam; máy chủ trận chỉ báo việc đã xảy ra.

## Chữ ký (chung cho cả hai)

- Header `x-badminton-signature`: HMAC-SHA256 (hex, chữ thường) của **đúng chuỗi byte trong thân yêu cầu**, khóa là `BADMINTON_SERVER_KEY` (đã dùng cho `match-reports`).
- Kiểm chữ ký trước khi đọc JSON, so sánh theo thời gian hằng. Không cần token người chơi.
- Máy chủ trận không đi theo chuyển hướng (redirect), chờ tối đa 5 giây mỗi lần.

## 1. Quà và thư: `POST <API>/badminton/gifts`

Thưởng mùa, thưởng giải đấu (có xu) và thông báo của giải đấu, trận giao hữu (0 xu).

```json
{ "v": 1, "id": "9f3a01c7:12:season:1:singles", "account": 12,
  "title": "Thưởng Mùa 1", "text": "Bạn đứng hạng 1 bảng đơn của Mùa 1 với 1614 điểm. …",
  "coins": 100, "at": "2027-01-01T12:00:00.000Z", "until": "2028-01-01T12:00:00.000Z" }
```

| Trường | Ý nghĩa |
|---|---|
| `id` | Mã cố định của món quà, `<mã cơ sở dữ liệu game>:<account>:<lý do>`, không quá 100 ký tự. Gửi lại, khởi động lại hay khôi phục bản sao lưu đều ra đúng mã này. |
| `account` | Mã tài khoản Jbam. |
| `title`, `text` | Tiếng Việt, chữ thuần (không HTML). |
| `coins` | Số nguyên ≥ 0. Đề nghị Jbam đặt trần cho một lần và từ chối (422) nếu vượt. |
| `at`, `until` | Lúc giành được, và hạn của thư (ISO 8601). Món có xu có thể đến **sau** `until` nếu việc gửi bị tắt lâu; đề nghị Jbam vẫn trả xu và đặt hạn thư mới. |

### Lặp lại an toàn (idempotency)

Jbam lưu `id` là khóa duy nhất, ghi cùng giao dịch với xu và thư. Nhận lại `id` đã xử lý thì **trả 200 và không làm gì thêm**. Máy chủ trận chắc chắn sẽ gửi lặp khi mất câu trả lời.

Phần đầu của `id` được tạo ngẫu nhiên một lần cho mỗi cơ sở dữ liệu game. Nếu cơ sở dữ liệu bị làm lại từ đầu, mã mùa và mã giải đếm lại từ 1 nhưng `id` vẫn không trùng mã cũ. Bản phục hồi từ sao lưu giữ nguyên mã này.

### Trả lời và máy chủ trận làm gì

| Jbam trả | Ý nghĩa | Máy chủ trận |
|---|---|---|
| 200/201 | Đã nhận (mới hoặc đã có) | Đánh dấu đã gửi. |
| 422 | Món này sẽ không bao giờ được nhận (tài khoản không tồn tại, `coins` ngoài hạn mức, sai dữ liệu) | Đánh dấu bị từ chối, không gửi lại, ghi nhật ký `gift-refused`, người vận hành thấy số đếm. |
| 401/403 | Sai chữ ký | Giữ lại, thử lại sau. |
| 429, 5xx, lỗi mạng, mã khác | Tạm thời | Giữ lại, xếp xuống cuối hàng, thử lại sau 1, 2, 4… giây, tối đa 5 phút. |

Gửi từng món một. Chỉ bật khi `JBAM_GIFTS=on` và có khóa; trong lúc tắt, quà nằm chờ trong cơ sở dữ liệu game.

## 2. Báo cáo trận: mở rộng `POST <API>/badminton/match-reports`

Đang gửi (`v: 1`): `match`, `kind`, `points`, `court`, `end`, `winner`, `gone`, `players[]` (`id`, `side`, `character`, `score`, `smashKmh`), `longestRally`, `seconds`, `startedAt`, `endedAt`. Chỉ trận đúng hai người; `kind` chỉ có `private` và `quick` (trận `ranked` gửi thành `quick`, `club` và `tournament` gửi thành `private`). **Trận đôi không được gửi, nên người chơi đôi không nhận XP và xu.** Trận `end: "service"` không gửi.

Đề xuất `v: 2`:

```json
{ "v": 2, "match": "uuid", "kind": "tournament", "event": "tournament:3:1", "points": 21, "court": "jerry-outdoor",
  "end": "score", "won": "near", "winner": null, "gone": null,
  "players": [ { "id": 1, "seat": "s1", "side": "near", "character": "kai", "score": 21, "smashKmh": 180 },
               { "id": 2, "seat": "s2", "side": "near", "character": "mai", "score": 21, "smashKmh": 150 },
               { "id": 3, "seat": "s3", "side": "far", "character": "kai", "score": 17, "smashKmh": 170 },
               { "id": 0, "seat": "s4", "side": "far", "bot": true, "character": "mai", "score": 17, "smashKmh": 160 } ],
  "longestRally": 14, "seconds": 640, "startedAt": "…", "endedAt": "…" }
```

- `players`: 2 hoặc 4, chia đều hai bên. `id: 0` kèm `bot: true` là máy, không trả thưởng.
- `won` (`near`/`far`) quyết định ai thắng; `winner` chỉ có ở trận đơn.
- `kind`: `private`, `quick`, `ranked`, `club`, `tournament`. `event` chỉ có ở trận trong phòng đặt trước (`friendly:<id>`, `tournament:<id>:<trận>`).
- Jbam quyết định mức XP/xu cho từng loại. Vẫn trả đúng một lần theo `match`.
- Trả lời như hiện nay: 2xx là đã nhận (kể cả lặp), 422 là bỏ hẳn, còn lại thử lại.

Máy chủ trận đã gửi được `v: 2`, nhưng mặc định vẫn gửi `v: 1`. Đặt `JBAM_REPORTS_V2=on` sau khi Jbam xác nhận đã đọc được nó. Đừng bật sớm: Jbam hiện nay trả 422 cho trận đôi, tức là bỏ hẳn. Trận đôi đánh trong lúc còn tắt không được giữ lại để trả sau.

## Cần Jbam trả lời

1. Có nhận hai API này không, đường dẫn và tên trường có cần đổi không?
2. Trần xu cho một món quà, và cách xử lý món đến sau `until`?
3. Trận đôi, giải đấu, giao hữu được trả XP/xu thế nào?

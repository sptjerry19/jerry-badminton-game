# E05 · Nghiệm thu đánh đôi, 25/12/2026

Chạy trên commit `162f737` cộng hàng chờ F02 và các sửa lỗi sau review. E05-01 và phần trình duyệt của E05-04 chạy trước ba sửa cuối ở câu chữ và menu online (`texts.ts`, `OnlineMenu.ts`, `OnlineSession.end`), máy chủ thì không đổi. Phần máy chủ của E05-04 đo trên đúng `162f737`; mã mô phỏng không đổi từ đó. Máy i3-14100, Node 22.22.1, Chrome 158.0.8127.107, Intel UHD 730.

| Tệp | Là gì |
|---|---|
| `tests/online/doublesAcceptance.test.ts` | E05-02, E05-03, phần online của E05-05: bốn phiên online thật, máy chủ thật, mạng giả lập |
| `tests/acceptance/SinglesAfterDoubles.test.ts` | E05-05: biên và ô giao của trận đơn, rồi các mẫu của 12 bài, sau một trận đôi trong cùng tiến trình |
| `server-load.mjs`, `.json` | E05-04: thời gian một bước mô phỏng của máy chủ, mười lần đổi thể thức |
| `client-load.mjs`, `.json`, `don-do-hoa-thap.jpg`, `doi-do-hoa-thap.jpg` | E05-04: khung hình, lần vẽ, tam giác, bộ nhớ trong Chrome |
| `singles-after.mjs`, `.json`, `dang-danh-doi.jpg`, `don-ngay-sau-doi.jpg`, `bai-12-sau-doi.jpg` | E05-05 trong một trang Chrome không tải lại, với máy chủ trận đã build |
| `queue-doubles.mjs`, `queue-doubles.json` | E05-01: mười trận qua hàng chờ, bốn máy so với máy chủ. `queue-doubles-thu.json` là lần thử kịch bản trước đó, bằng mã phòng |
| `players.mjs`, `fast-clock.mjs` | Dùng chung: API Jbam giả, người chơi tự động, đồng hồ chạy nhanh |

## Kết quả

| Ca | Kết quả |
|---|---|
| E05-01 | Đạt với người chơi tự động: 10/10 trận qua hàng chờ, 10 mã khác nhau; chỗ ngồi, người giao và điểm từng pha, tỷ số, người thắng ở bốn máy đều như máy chủ. Hai đội mời nhau luôn cùng phía ở cả 5 trận; bốn người lẻ do máy chủ chia, người 1 và 2 bị tách ở 3/5 trận. Lời mời đầu không được dùng thì không có đội. Xong không còn ai trong hàng hay phòng |
| E05-02 | Đạt trong mô phỏng ở RTT 40 và 100 ms, cả hai cách chia máy. Lỗi tìm thấy lúc đầu (cầu vẽ không ghi ghế vừa đánh, nên vệt cầu của tủ đồ không hiện trong trận đôi online) đã được sửa, kiểm tra của nó nay đạt; vệt cầu chưa được nhìn lại trong Chrome |
| E05-03 | Đạt trong mô phỏng: B2 mất mạng 5 s và 29 s giữa pha, A1 mất mạng sau điểm cuối rồi về sau 25 s |
| E05-04, máy chủ | Đạt: p95 của một bước 0,030 ms (đơn) và 0,053 ms (đôi), lâu nhất 1,04 ms; mười lần đổi thể thức lâu nhất 1,38 ms; ngân sách 8,33 ms |
| E05-04, trình duyệt | Đạt, đo lúc máy rảnh (tải 0,7–1,2): p95 16,8 ms cả hai; dưới 34 ms: 100 % cả hai; lần vẽ trung bình 123 và 186; tam giác 78 và 140 nghìn; bộ nhớ JS 25,6 và 28,7 MB; sau hai lượt mười lần đổi luôn chỉ hiện hai người ở trận đơn, trong cảnh không quá bốn (hai đồng đội được ẩn để dùng lại) |
| E05-05 | Đạt: đúng hai người, không tin đội cũ, biên x = 2,80 m ngoài ở đơn và trong ở đôi, các mẫu của 12 bài chấm đúng |

## Giới hạn

- Không có điện thoại thật, mạng thật hay Jbam thật. "Điện thoại" là cách bấm của màn cảm ứng và 60 khung mỗi giây.
- E05-04 chơi một phút mỗi thể thức thay vì mười phút. Khung hình bị khóa theo màn hình 60 Hz, nên p95 không cho biết còn dư bao nhiêu. Không đo thời gian GPU. Máy chủ được đo qua mã nguồn nạp bằng Vite, không phải bản đã build.
- `queue-doubles.mjs` mặc định chạy đồng hồ của máy chủ và người chơi nhanh gấp 6; mã máy chủ không đổi. `NHANH=1` là thời gian thật. Game không có nút từ chối lời mời, nên "từ chối" ở đây là không dùng mã.
- `singles-after.mjs`: hai đối thủ chỉ giao cầu, để trận 11 điểm xong nhanh. Tin trên sân được giữ 10 phút thay vì 6 giây, để tin đội cũ chỉ có thể mất vì đổi trận.

## Chạy lại (từ gốc repo)

```bash
export PLAYWRIGHT_CORE=<thư mục playwright-core>/index.mjs CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist"
E=production/qa/evidence/E05/2026-12-25
npx vitest run tests/online/doublesAcceptance.test.ts tests/acceptance/SinglesAfterDoubles.test.ts
node --expose-gc $E/server-load.mjs 10
PORT=5741 GIAY=60 node $E/client-load.mjs
npx vite build --config vite.server.config.ts --outDir <thư mục máy chủ>
PORT=5745 MAY_CHU=<thư mục máy chủ> node $E/singles-after.mjs
PORT=5761 MAY_CHU=<thư mục máy chủ> node $E/queue-doubles.mjs               # E05-01, qua hàng chờ, khoảng 2,5 phút
PORT=5761 MAY_CHU=<thư mục máy chủ> CACH=phong node $E/queue-doubles.mjs    # chỉ thử kịch bản
```

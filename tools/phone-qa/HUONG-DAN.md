# Kiểm thử trên điện thoại thật

Trang trên điện thoại tự hướng dẫn từng ca, tự nhận ra khi bạn làm đúng, tự đo và tự gửi kết quả về máy tính.
Kết quả nằm ở `production/qa/evidence/phones/`, mỗi điện thoại một thư mục, bảng chung là `TONG-HOP.md`.

## Chuẩn bị

- Một Android (Chrome) và một iPhone (Safari), ít nhất một máy có tai thỏ hoặc lỗ camera. Sạc đầy, tắt tiết kiệm pin.
- Điện thoại và máy tính cùng một mạng Wi-Fi ở nhà.
- Docker đang mở, chỉ cần cho phần 3 (D08-01).

## 1. Trên máy tính

Mở terminal ở thư mục gốc của game:

```
node tools/phone-qa/run.mjs --lan --https
```

`--lan` mở trang cho các máy trong mạng Wi-Fi của bạn. Windows có thể hỏi cho phép Node.js: chọn mạng riêng (Private).
Lệnh in ra địa chỉ cho từng máy, có mã 6 ký tự ở cuối. Giữ cửa sổ này mở; `Ctrl+C` để dừng.

## 2. Trên mỗi điện thoại (30 phút chơi, rồi 90 phút để máy tự đo)

**Kết nối an toàn, làm một lần.** Chơi khi mất mạng (C03-03) chỉ chạy trên địa chỉ an toàn.

| Android | iPhone |
|---|---|
| 1. Mở `chrome://flags/#unsafely-treat-insecure-origin-as-secure` | 1. Mở bằng Safari địa chỉ kết thúc bằng `/ca`, chọn Cho phép |
| 2. Dán địa chỉ Android đến hết số cổng (bỏ `/` và mã), chọn Enabled, Relaunch | 2. Cài đặt → Đã tải về hồ sơ → Cài đặt |
| 3. Mở địa chỉ Android mà lệnh in ra | 3. Cài đặt → Cài đặt chung → Giới thiệu → Cài đặt tin cậy chứng nhận → bật "Jerry Badminton thu nghiem" |
| | 4. Mở địa chỉ `https://…` của iPhone |

**Chơi các ca.** Tắt khóa xoay màn hình. Bấm nút xanh **Tiếp** và làm theo dòng chữ dưới màn hình. Bấm sai thì chọn Làm lại; nút ☰ để bỏ qua.
Tải lại trang, khóa máy hay hết pin đều không mất kết quả: mở lại đúng địa chỉ đó là đi tiếp.
Ca C10-05 cầm máy dọc; các ca khác cầm ngang. Nếu ca này không đạt, bảng kết quả có tốc độ của từng cú vuốt để chỉnh ngưỡng `config.assist.swipe.strong`.
Ca cuối, C03-03, chỉ cách cài game lên màn hình chính. Từ lúc đó mở game bằng biểu tượng vừa cài.

**Tự đo.** Bấm **Tiếp: đo tự động**, cắm sạc, đặt máy nằm ngang và đi làm việc khác. Hai điện thoại đo cùng lúc được.
Nếu màn hình tự tắt giữa chừng, đặt tự khóa thành Không bao giờ; chỉ sân đang đo phải chạy lại.

## 3. Mười trận với máy tính (D08-01, 20–25 phút mỗi điện thoại)

Dừng lệnh ở phần 1, chạy lại có thêm Jbam thử nghiệm. Đây là tài khoản tạm trên cơ sở dữ liệu tạm, xóa khi dừng. Dòng đầu bỏ qua nếu `docker ps` đã có `jb-qa-mysql`:

```
docker run -d --rm --name jb-qa-mysql -p 127.0.0.1:3399:3306 -e MYSQL_ROOT_PASSWORD=qa-only --tmpfs /var/lib/mysql mysql:8.4
node tools/phone-qa/run.mjs --lan --https --online --backend=<thư mục mã nguồn backend Jbam>
```

1. Mở địa chỉ `D08-01` mà lệnh in ra bằng Chrome trên máy tính, để cửa sổ luôn hiện. Máy tính tự chơi phần của nó.
2. Trên điện thoại chọn **D08-01** và đánh. Từng điện thoại một. Tải lại trang hay mất Wi-Fi thì tự đi tiếp; dừng lệnh trên máy tính thì mười trận chơi lại từ đầu.

## Xong thì đóng được gì

`node tools/phone-qa/run.mjs --report` in lại bảng còn thiếu gì.

| Ca | Cần |
|---|---|
| C01-02, C01-03, C01-04, C02-02, C02-04, C10-05, C03-01, C03-03, G01-04, D08-01 | Đạt trên cả Android và iPhone |
| B01-01, C04-01, C03-02, G01-01, G01-03 | Đạt trên một máy; làm trên Android |

- C01, C02, C03 đóng được khi mọi dòng của chúng đạt. G01, B01, C04 và D08 còn các ca không cần điện thoại, xem trong roadmap.
- Bộ này không đo pin, độ nóng và thời gian mở lần đầu qua 4G.
- Kết quả từ trình duyệt giả lập nằm ở thư mục khác và không bao giờ được tính là đạt.

## Dọn sau khi thử

- Android: trả cờ Chrome về Default. iPhone: Cài đặt → Cài đặt chung → VPN & Quản lý thiết bị → xóa "Jerry Badminton thu nghiem".
- Xóa biểu tượng game vừa cài. Máy tính: `docker stop jb-qa-mysql`.

Chứng chỉ chỉ dùng cho địa chỉ máy tính của bạn, hết hạn sau 7 ngày; khóa ký nó bị bỏ ngay khi tạo xong. Máy tính không cài chứng chỉ nào.

# Gộp bản Jbam vào chơi online · 25/12/2026

Đo trên Chrome headless, máy Linux có GPU, trang 1280×720 và trang giả lập cảm ứng 844×390. Jbam là máy chủ giả giữ ví trong bộ nhớ; **chưa chạy với backend Jbam thật** và chưa thử điện thoại thật.

| Tệp | Nội dung |
|---|---|
| `sanh-*.jpg` | Sảnh của thành viên: xu, thư, sự kiện của Jbam và nút Khu online. |
| `nhiem-vu-1280x720.jpg` | Nhiệm vụ, sự kiện, hộp thư của bản Jbam. |
| `cua-hang-844x390.jpg` | Cửa hàng của bản Jbam. |
| `ho-so-1280x720.jpg`, `bao-cao-1280x720.jpg` | Khu online: hồ sơ, hàng đợi báo cáo của người vận hành. |
| `khu-online-khong-may-chu-844x390.jpg` | Máy chủ trận không trả lời. Tên "Thành viên" ở sảnh là do Jbam giả không trả tên. |
| `lobby.mjs` | Cách chạy lại phần sảnh; in kết quả từng phép kiểm. |

`../../E04`, `../../F03` và `../../G03` ngày 24/12/2026: kịch bản đã sửa theo bản gộp (không còn cấp, xu riêng và kênh chung; tin trong phòng tối đa 100 ký tự). Ảnh và README ở đó vẫn là của lần đo trước khi gộp.

Lỗi tìm thấy khi xem ảnh và đã sửa: chấm "đang online" của danh sách bạn bè dùng chung tên lớp `jb-online` với khung online, làm khung lệch sang trái và mất nền mờ. Nay tên lớp là `jb-presence`.

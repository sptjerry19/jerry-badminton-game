# Thử bộ kiểm thử điện thoại · 2026-12-25

**Mọi kết quả ở đây là GIẢ LẬP.** Trình duyệt trên máy tính đóng vai điện thoại để thử bộ công cụ `tools/phone-qa/`. Không ca nào trong `docs/jerry-testcases.md` được tính là đạt nhờ các lượt này.

Hai máy giả lập, ngón chạm thật của trình duyệt (CDP), vùng khuyết 47 px: Chrome 844×390 (vai Android) và Edge 667×375 (vai iPhone).

| Ca | Chrome | Edge | Ghi chú |
|---|---|---|---|
| B01-01, C04-01, C01-02, C01-03, C01-04, C02-02, C02-04, G01-01, G01-03 | chạy hết | chạy hết | Người máy làm theo đúng dòng chữ trên màn hình |
| C03-02, phần nhìn ba mức đồ họa | chạy hết | chạy hết | |
| C03-03 | chạy hết | chạy hết | Tắt hẳn máy chủ rồi mở lại. Vai iPhone: ứng dụng có bộ nhớ riêng, trống, vẫn đi tiếp cùng một lượt |
| C03-01, C03-02, đo 10 phút | chạy hết | chưa chạy | Đúng 600 giây trên sân nặng nhất, phát lại 69.791 bước ở 30 FPS giống hệt |
| G01-04, bảy sân còn lại | chỉ bản rút ngắn 4 giây | chưa chạy | Cùng đoạn mã với lượt 600 giây |
| D08-01 | chạy hết: 10 trận phòng riêng, 5 trận 11 và 5 trận 21 điểm, đổi bên, 24 phút | chạy hết: 10 trận thường, cắt mạng ở trận 5 và nối lại, 20 phút | Jbam thật trên cơ sở dữ liệu tạm; cả hai phía do máy đánh, điện thoại tải lại trang giữa trận 3. Ba bản ghi khớp 20/20 trận |

Đã thử thêm:

- **Ca không đạt**: bấm "Không làm được", hiện báo lỗi, làm lại; lần hỏng vẫn nằm trong bản tóm tắt.
- **Tải lại trang giữa ca và giữa lúc đo**: đi tiếp, giữ các sân đã xong, chỉ sân đang đo chạy lại. Màn hình tắt khi đang đo cũng vậy.
- **Không thể nhầm với máy thật**: 82 phép thử tự động trong `tests/phone-qa/kit.test.ts`. Máy tính tự quyết định thật hay giả, và ghi hai loại vào hai thư mục khác nhau.
- **Bản game thường không có gì của bộ kiểm thử**: `node tools/phone-qa/check.mjs`.
- **HTTPS**: trang, service worker và tệp cài đặt tải được khi tin chứng chỉ tạm, bị từ chối khi không tin. Thử bằng Node, không cài chứng chỉ nào vào máy tính.

Lỗi của game tìm thấy và đã sửa (`src/ui/match.css`): lời nhắc xoay ngang đè lên chữ "Tạm dừng" ở màn 375×667; hàng nút bài tập đè lên dòng hướng dẫn ở cả hai cỡ màn ngang. `ca.mjs` kiểm tra cả hai.

![Các màn hình, đều là giả lập](gia-lap-cac-ca.jpg)

## Chạy lại

```
export PLAYWRIGHT_CORE=<playwright-core/index.mjs> WORK=<thư mục tạm> SHOTS=<thư mục ảnh>
node gia-lap.mjs chrome|edge [ca...]        # các ca chơi tay, khoảng 4 phút
node cai-dat.mjs chrome|edge                # C03-03
node do-that.mjs chrome                     # đo đúng 10 phút, khoảng 13 phút
node dau-10-tran.mjs chrome|edge <backend>  # D08-01, cần container jb-qa-mysql
```

## Chỉ điện thoại thật mới chứng minh được

- Số khung hình, độ nóng và hành vi tiết kiệm pin.
- Cài đặt thật từ Chrome Android qua cờ, và từ Safari qua chứng chỉ tạm. "Mở từ biểu tượng" ở đây là giả.
- Cảm giác ngón tay, cử chỉ hệ thống của máy, vùng khuyết thật, xoay máy và chuyển ứng dụng thật.
- Mạng Wi-Fi giữa hai máy trong D08-01.

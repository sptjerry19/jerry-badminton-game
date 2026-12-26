# C09 · Hỗ trợ di chuyển · 26/12/2026

Đo trên bản production, Chrome 158, Windows 11, 1366×768. "Tự động" là Vitest: `tests/assist/`, `tests/acceptance/MoveAssist.test.ts`, `tests/online/assistMatch.test.ts`.

| Ca | Kết quả | Bằng chứng |
|---|---|---|
| C09-01 · tự chạy tới chỗ đón cầu | Đạt | Tự động: cả hai phía, tay trái và phải, cầu ra ngoài biên thì không đuổi. |
| C09-02 · chỉ có bỏ nhỏ và phông | Đạt | Tự động, và `cai-dat.json`: phím và nút tay cầm không có tác dụng; không ra lệnh thì không vung, mất điểm. Bỏ nhỏ dưới 2,5 m: 100%; phông trên 4,5 m: 99–100%; đúng bên từ 99,5%. |
| C09-03 · tắt trong xếp hạng, đánh đôi, bài học | Đạt | `online-rank.json`: trận xếp hạng thật với hai tài khoản đều đã bật hỗ trợ. Không bấm gì thì nhân vật đứng yên; phím D và Space chạy và nhảy được. Ảnh `tim-tran-xep-hang`, `dau-tran-xep-hang`, `cai-dat-xep-hang`, `danh-doi`, `hoc-vien`. Sau trận xếp hạng, hỗ trợ tự có lại. |
| C09-04 · bật tắt và lưu | Đạt | `cai-dat.json`: mặc định tắt, tải lại vẫn giữ, đổi giữa trận có hiệu lực ngay. Lưu riêng từng hồ sơ chỉ kiểm bằng test tự động, chưa bấm đổi hồ sơ trên trình duyệt. |
| C09-05 · không quá mạnh | Đạt | Bảng dưới. Bước 2 giảm 5–8 điểm phần trăm số cầu đón được, ít hơn mức 10 điểm của bản kế hoạch; chủ dự án chấp nhận mức này ngày 27/12/2026. |
| C09-06 · hết ván chỉ bằng chuột | Đạt | `chuot.json`: thắng 11–2, 11 cú giao đúng loại, đúng ô, đúng bên, không phím nào, không lỗi trang. |
| C09-07 · online thường, trễ 80 ms | Đạt | `online-gan.json` (đấu thường, A ở phía gần), `online-xa.json` (phòng bạn bè, A ở phía xa): mỗi trận 10 pha, hai màn hình cùng tỷ số, mất mạng 2 giây rồi nối lại không còn lệnh cũ. |

## Cân bằng (24 hạt giống, mỗi hạt giống 100 giây)

| Bot | Ra lệnh sau 0,35 giây | Ra lệnh sau 0,9 giây |
|---|---|---|
| Dễ | thắng 100% của 196 pha, đón 98,6% | |
| Vừa | thắng 50% của 216 pha, đón 82,6% | thắng 32,7%, đón 77,7% |
| Khó | thắng 30,6% của 157 pha, đón 84,8% | thắng 14,4%, đón 76,9% |

## Điều cần biết

- Khóa xếp hạng nằm ở máy người chơi. Máy chủ không phân biệt được người tự chạy và người có hỗ trợ, nên bản client bị sửa vẫn có thể bật.
- Client và máy chủ trận phải lên cùng lúc: cú nâng thay cho cú tạt nằm trong phần mô phỏng chung.
- Khi máy chủ chỉnh vị trí, nhân vật bị vẽ lệch một nhịp, tối đa khoảng 0,5 m. Người chơi không bật hỗ trợ cũng bị (`jumps` trong hai tệp online). Lỗi có từ trước, tách thành việc riêng.
- Chạy `online.mjs gan` và `online.mjs xa` từng luồng một, lúc máy rảnh. Khi máy bận, máy chủ thử bị đứng và cả hai người chơi bị kéo xa hơn 1 m.

## Chạy lại

Cần `PLAYWRIGHT_CORE`. `chuot.mjs`, `cai-dat.mjs` cần `GAME_URL` tới bản production; `online.mjs rank|gan|xa` cần `DIST` và `SERVER_DIR` là hai thư mục đã build. Cân bằng: `node scripts/measure-assist.mjs normal 0.35`.

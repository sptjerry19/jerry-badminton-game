# Nâng cấp vận động viên: quy trình và checklist

Cập nhật 2027-01-01. Tệp này đứng riêng, không thay roadmap hay testcase gốc. Bằng chứng: đợt 1 `production/qa/evidence/athlete-motion-01/`, đợt 2 `production/qa/evidence/athlete-motion-02/`, đợt 3 `production/qa/evidence/athlete-motion-03/` (số đo mới nhất, PASS/BLOCKED).

Ký hiệu: ✔ xong và đã đo · ◐ xong một phần · ✘ chưa làm.

## Tình trạng từng chặng

| Chặng | Tình trạng | Đã có | Còn thiếu |
|---|---|---|---|
| 0. Khảo sát | ✔ | Số đo và ảnh bản cũ, bản sao dự án lúc bắt đầu, kết quả bộ test cũ | |
| 1. Tạo hình | ◐ | Tỷ lệ riêng tám người; mặt, tai, bàn tay chia mịn; ảnh mặt, chân tóc, lông mày, môi riêng từng người; sợi tóc; vải, giày | Ảnh VĐV thật có quyền dùng; người duyệt hình; gáy Jerry và MessBa còn chỗ tóc thưa, gấu áo sau hơi gợn |
| 2. Khung xương | ✔ | 61 xương: 12 xương phụ giữ thể tích, 30 xương ngón tay, tay nắm cán vợt; trọng số chuẩn hóa | Dùng xương phụ thay cho corrective shape key |
| 3. Thư viện động tác | ◐ | 17 clip trong bảng dưới, thế chờ, nhún tách chân, bước chân tự sinh, cú ngã cứu cầu mới (`Dive.ts`) | Không có mocap. Công cụ nhập đã sẵn, chưa có bản quay |
| 4. Chạy trong game | ✔ | Đơn, đôi, tay trái, bot, chơi mạng, tải lại giữa trận, xem lại, khung điện thoại | |
| 5. Hiệu năng | ◐ | Ba mức chi tiết theo khoảng cách; ảnh KTX2 cho điện thoại, có dự phòng WebP; GLB 0 lỗi; `.blend` dựng lại được | Bộ nhớ JS cao hơn đợt 1 8–15 MB, dù tổng bộ nhớ thấp hơn; chưa đo trên điện thoại thật |
| 6. Kiểm tra | ◐ | Bộ test đạt hết trên Linux; ảnh và video trước/sau đủ 27 động tác × 8 người | iPhone và Android thật; người chơi đánh giá cảm giác |
| 7. Áp dụng cho tám người | ✔ | Kai trước, sau đó bảy người còn lại | |

Chưa gọi là "chất lượng AAA". Động tác dựng tay, không có dữ liệu quay chuyển động thật, và chưa thử trên điện thoại thật.

## Từng nhân vật

Đo trên 27 động tác mỗi người, bằng lưới giày thật. Đơn vị cm; khớp đổi tốc độ nhiều nhất giữa hai khung hình tính bằng độ, ở 60 khung hình một giây.

| Nhân vật | Đủ 27 động tác | Chân trụ trượt (≤ 2) | Giày xuyên sàn (≤ 1) | Mặt vợt lệch điểm chạm (≤ 2) | Khớp đổi tốc độ, đợt 1 → nay | Trượt khi ngã cứu cầu, đợt 1 → nay |
|---|---|---|---|---|---|---|
| Kai | ✔ | 0,1 | 0 | 0 | 47,6 → 40,6 | 69,4 → 0,4 |
| Jerry | ✔ | 0,1 | 0 | 0 | 45,5 → 40,6 | 69,5 → 0 |
| Mai (tay trái) | ✔ | 0,2 | 0 | 0 | 42,2 → 41,6 | 75,8 → 0,3 |
| BonA | ✔ | 0,2 | 0 | 0 | 45 → 40,6 | 70,7 → 0,5 |
| MessBa (`so10`) | ✔ | 0,1 | 0 | 0 | 45,5 → 40,6 | 41,4 → 0 |
| RoNalđộ (`so9`) | ✔ | 0,2 | 0 | 0 | 45,5 → 40,6 | 70,5 → 0 |
| PewPew | ✔ | 0,1 | 0 | 0 | 45,5 → 40,6 | 62 → 0,1 |
| Xemesis | ✔ | 0,2 | 0 | 0 | 63,4 → 40,6 | 25,8 → 0 |

Trượt khi ngã đo ở điểm tựa: mũi giày đẩy, mũi giày lúc nằm, chân lúc đứng dậy; bàn tay chống trượt 0 cm. Khớp đổi tốc độ nhiều nhất giờ thấp hơn đợt 1 ở cả tám người, kể cả khi có cầu thật bay tới vợt. Riêng cú ngã và cú tạt, mức lớn nhất vẫn cao hơn chính động tác đó ở đợt 1; ở cú ngã là mũi giày và ngón tay. Trong trận thật, bắp tay đổi tối đa 63° (đợt 1: 132°), cẳng tay 54° (121°).

## Bảng động tác

Nguồn của mọi clip: tự dựng khung hình chính trong `src/player/motion/Strokes.ts` (cú ngã: `Dive.ts`), không lấy từ video, mocap hay game khác. Mọi clip tại chỗ (in-place), game quyết định vị trí. Clip viết cho tay phải, Mai dùng bản đối xứng. Tốc độ chuẩn 1×. Thời gian tính bằng giây, mốc 0 là lúc vợt chạm cầu; với thắng/thua là lúc hết pha.

| Clip | Động tác | Thời gian | Khung chính | Chạm cầu | Chân |
|---|---|---|---|---|---|
| `win` | Thắng điểm | +0,00 → +2,00 | 7 | không | theo bộ bước chân |
| `lose` | Thua điểm | +0,00 → +2,40 | 6 | không | theo bộ bước chân |
| `punch` | Phông cầu ngang vai | -0,44 → +0,46 | 7 | 0,00 | đứng trụ -0,30 → +0,18 |
| `clear` | Phông cầu | -0,46 → +0,64 | 8 | 0,00 | đứng trụ -0,34 → +0,20 |
| `drop` | Bỏ nhỏ từ cuối sân | -0,46 → +0,64 | 8 | 0,00 | đứng trụ -0,34 → +0,20 |
| `smash` | Đập | -0,46 → +0,64 | 8 | 0,00 | đứng trụ -0,34 → +0,20 |
| `jumpSmash` | Bật nhảy đập | -0,46 → +0,64 | 8 | 0,00 | trên không |
| `drive` | Tạt thuận tay | -0,36 → +0,36 | 5 | 0,00 | đứng trụ -0,22 → +0,16 |
| `driveBack` | Tạt trái tay | -0,36 → +0,36 | 5 | 0,00 | đứng trụ -0,22 → +0,16 |
| `net` | Đặt lưới thuận tay | -0,42 → +0,55 | 6 | 0,00 | đứng trụ -0,30 → +0,17 |
| `netBack` | Đặt lưới trái tay | -0,42 → +0,55 | 6 | 0,00 | đứng trụ -0,30 → +0,17 |
| `lift` | Móc cầu thuận tay | -0,42 → +0,55 | 6 | 0,00 | đứng trụ -0,30 → +0,17 |
| `liftBack` | Móc cầu trái tay | -0,42 → +0,55 | 6 | 0,00 | đứng trụ -0,30 → +0,17 |
| `block` | Chặn thuận tay | -0,36 → +0,36 | 5 | 0,00 | đứng trụ -0,22 → +0,16 |
| `blockBack` | Chặn trái tay | -0,36 → +0,36 | 5 | 0,00 | đứng trụ -0,22 → +0,16 |
| `serveLow` | Giao cầu thấp | -0,30 → +0,50 | 4 | 0,00 | theo bộ bước chân |
| `serveHigh` | Giao cầu cao | -0,30 → +0,62 | 7 | 0,00 | theo bộ bước chân |

Không phải clip: thế chờ, nhịp thở, nhún tách chân và bước di chuyển tám hướng do `Footwork.ts` và `Presentation.ts` tính theo tốc độ thật. Thế chờ ở sảnh là `readyStance` trong `Reactions.ts`.

## Cách hoạt động

- Game tính điểm chạm, hitbox, luật và gói tin trên khung khớp cũ. Lớp `src/player/motion/` chỉ đọc kết quả rồi vẽ. Nó không ghi gì trở lại.
- `Footwork.ts` giữ chân trụ đứng yên trên sân và đặt bước kế tiếp. `Presentation.ts` ghép chân, hông, thân, tay, đầu. `MatchPresenter.ts` nhìn trước đường cầu để đưa vợt lên.
- Quanh lúc chạm cầu, mặt vợt vẽ ra trùng mặt vợt của game.

- `Dive.ts` vẽ cú ngã cứu cầu: đạp, bay, tay chống, nằm, đứng dậy từng chân. Game vẫn giữ nguyên vị trí, thời điểm và vùng chạm cầu.
- `FarDetail.ts` giảm tam giác khi người nhỏ trên màn hình: dưới 50 % chiều cao còn 34 %, dưới 24 % còn 15 %. Các mức tạo lúc chạy bằng meshoptimizer; không nạp được thì giữ mức đầy đủ.

## Nguồn và giấy phép

| Thứ dùng | Nguồn | Giấy phép |
|---|---|---|
| Thân, da, mẫu áo quần, tóc gốc | MakeHuman và gói `makehuman_system_assets_cc0` | CC0 |
| Ảnh mặt, sợi tóc, vợt, động tác | tự vẽ, tự dựng trong kho mã này | của dự án |
| Giải nén KTX2 (Basis Universal) | kèm trong three.js | Apache-2.0 |
| Bộ nén KTX2 `ktx2-encoder` 0.6.0, chỉ dùng khi dựng ảnh | npm | MIT |
| Ảnh, video, mocap của VĐV thật | không có | chưa có quyền dùng |

## Làm lại hoặc sửa tiếp

1. Sửa clip trong `Strokes.ts`, nhịp bước trong `gait` của `Footwork.ts`.
2. Mở `/badminton/scripts/motion-lab.html` khi `npm run dev` đang chạy. Trong console: `film({who:'kai',name:'smash',times:[.7,.8,.9],views:[60]})` để xem, `measure('kai','smash')` để đo. Đặt `window.SHUTTLE = true` trước để có cầu bay tới vợt như trong trận.
3. Chạy `tests/PlayerMotion.test.ts`, `tests/AthleteRig.test.ts`, `tests/DrawnDive.test.ts`, `tests/FigureDetail.test.ts`.
4. Đổi model thì chạy `npm run build:character`; các bước còn lại ở `scripts/characters/human/README.md`.
5. Đo trên điện thoại thật: `tools/phone-fps/README.md`.

## Việc tiếp theo

- [ ] Đo trên iPhone và Android thật bằng `tools/phone-fps`.
- [ ] Người chơi xem video và chấm cảm giác từng cú đánh.
- [x] Dựng lại cú ngã cứu cầu.
- [x] Giảm độ giật của cú lên lưới trong bài đo từng động tác: 65–67° → 31–41°.
- [ ] Cú tạt và ngón tay lúc bắt đầu ngã còn đổi tốc độ nhiều hơn đợt 1.
- [ ] Tóc gáy của Jerry và MessBa; gấu áo phía sau.
- [ ] Quyết định có mua hoặc quay mocap không. Cần thì phải có chi phí và quyền sử dụng.
- [ ] Build lại `dist` cho cổng 5183.

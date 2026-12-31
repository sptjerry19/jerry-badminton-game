# Jerry Badminton · Kế hoạch phát triển từ bản hiện tại đến mùa giải đầu tiên

**Mục tiêu gần nhất** là để người mới mở game trên PC hoặc điện thoại, học cách giao cầu, chọn nhân vật và chơi hết một trận mà không cần người hướng dẫn. **Mục tiêu phát hành** là đánh đơn và đôi ổn định với bot, bạn bè hoặc người lạ, có chế độ thường, rank, trò chuyện và lưu tiến độ.

[Mở bảng công việc tương tác](./jerry-roadmap.html) · [Xem 12 bài tập](#academy) · [Xem điều kiện phát hành](#qa) · [Đến danh sách công việc](#backlog)

**Chuẩn triển khai** — [Bộ ca nghiệm thu](./jerry-testcases.md) quy định kết quả mong đợi cho từng việc. Mở ca ngay dưới mã việc hoặc chạy `npm run plan:case -- E01` trước khi sửa mã. Đọc cả ca lỗi, điều kiện biên và dữ liệu đầu vào. Các thông số ghi là đề xuất hoặc dùng thử là mốc kiểm tra cho bản thử.

1. Chọn việc đã đủ điều kiện phụ thuộc. Dùng đúng mã ca trong tên test tự động hoặc biên bản thao tác. Viết test cho hành vi cần sửa, kiểm tra nguyên nhân chưa đạt rồi triển khai.
2. Đối chiếu từng bước với kết quả tương ứng. Khi một ca có nhiều cấu hình phải chạy đủ các cấu hình. Không đổi kết quả mong đợi chỉ để mã hiện tại vượt qua. Nếu thay đổi yêu cầu, cập nhật kế hoạch và ca nguồn cùng lúc, ghi lý do và chạy lại nhóm liên quan.
3. Chạy `npm run test:plan`, `npm run typecheck`, `npm test` và kiểm tra bản dựng theo mục 6. Ghi kết quả thực tế, môi trường, phiên bản và bằng chứng theo mã ca. Trạng thái **Chưa chạy**, **Bị chặn** hay **Không đạt** vẫn để mở việc. Chỉ đánh dấu khi tất cả ca liên kết và tiêu chí nghiệm thu đều đạt.

Đây là kế hoạch đề xuất. Các mục chưa đánh dấu là việc cần thực hiện hoặc kiểm tra lại. Phạm vi này mở rộng [brief cũ](../design/game-brief.md) vốn giới hạn ở đánh đơn trên máy tính. Các mốc V1.0–V1.5 là nhãn lộ trình, không phản ánh trạng thái đã phát hành của gói npm.

## 1. Điểm xuất phát

| Bằng chứng từ repo | Tận dụng và hành động tiếp |
|---|---|
| [Menu](../src/ui/MainMenu.ts), [điều phối trận](../src/game/Game.ts), [luật](../src/match/MatchRules.ts) | Đã có 1vs1 với bot Dễ/Vừa/Khó, 11/21 điểm, tạm dừng, kết quả và đấu lại. Giữ đường vào trận nhanh trong sảnh mới. |
| [Kiểu dữ liệu](../src/game/types.ts), [sự kiện](../src/game/GameEvents.ts), [thống kê](../src/match/MatchFlow.ts) | Đang định danh Kai/Mai và hai phía near/far. Cần tách người, đội, ngoại hình và góc nhìn. Tốc độ đập cao nhất hiện tính chung cả trận, chưa thể dùng làm kỷ lục cá nhân. |
| [Nạp nhân vật](../src/player/CharacterLoader.ts), [kiểm thử model](../tests/CharacterAsset.test.ts) | Game tải athlete.glb cho hai bên, đổi màu Jacket. Chọn Kai nhìn thấy trong game làm chuẩn, giữ nguyên các GLB gốc để so sánh. |
| [Môi trường](../src/court/Environment.ts), [nhà thi đấu](../src/court/Hall.ts), [kích thước sân](../src/court/CourtGeometry.ts) | Dùng cảnh công viên hiện có. Nhà thi đấu cần ghép vào luồng chọn sân. Đã có hằng số sân đôi, hàm vùng giao hiện dùng sân đơn. |
| [Điều khiển](../src/core/InputManager.ts), [cài đặt](../src/ui/SettingsMenu.ts) | Bàn phím, chuột và khóa con trỏ. Đã lưu cài đặt trình duyệt. Bổ sung cảm ứng, hồ sơ khách và đồng bộ tài khoản. |
| [Tập luyện](../src/training/TrainingManager.ts), [đích](../src/training/TargetZones.ts), [thống kê](../src/training/TrainingStats.ts) | Có 5 chế độ, 6 vùng đích, độ lệch thời điểm và bộ đếm. Cần chấm theo từng lượt, phân biệt sớm/muộn, bắt lỗi bỏ cầu và lưu tiến độ. |
| [Biên bản QA trước đây](./superpowers/plans/2026-12-19-badminton-v1.ledger.md), [cấu hình mới](../src/game/GameConfig.ts) | Lần đo cũ ghi 0/15 pha dài yêu cầu. Bot đã có rallyAssist, cần đo lại. Lần kiểm tra mã gần nhất đạt typecheck và 271/271 test trong 41 tệp. Chưa có kết quả mới cho bài 180 giây hoặc thiết bị thật. |

## 2. Phạm vi và công sức

Ước lượng theo **ngày công tập trung của một người**, gồm lập trình, tài sản 3D đơn giản trên rig sẵn có và kiểm thử từng hạng mục. Cận thấp giả định tái dùng tốt. Cận cao dành cho chỉnh thao tác, model và đồng bộ mạng. Chưa tính thời gian chờ thiết bị, duyệt hình ảnh, vận hành dài hạn hay làm lại toàn bộ art. Chưa có thông tin về đội ngũ và ngân sách nên chưa chốt lịch.

| Mốc | Bản chơi được sau mốc | Việc | Ngày công | Cộng dồn |
|---|---|---:|---:|---:|
| A · V1.0 | Đánh đơn ổn định, mô phỏng chạy độc lập | 6 | 13–25 | 13–25 |
| B · V1.1 | Sảnh desktop, 4 nhân vật, 4 ô trang bị, 3 sân | 8 | 24–46 | 37–71 |
| C · V1.2 | Alpha PC/mobile, PWA, hướng dẫn, 12 bài, tay cầm, hỗ trợ di chuyển và màn hình dọc | 10 | 33–57 | 70–128 |
| D · V1.3 | Tài khoản, phòng bạn bè, đấu thường 1vs1, chat | 9 | 31–54 | 101–182 |
| E · V1.4 | Đánh đôi với bot, tổ đội và 4 người online | 5 | 18–31 | 119–213 |
| F · V1.5 | Hai hàng đợi rank, bảng xếp hạng, mùa, nhiệm vụ, shop | 6 | 20–35 | 139–248 |
| G · Mở rộng | Đủ 8 sân, replay, CLB và giải đấu | 4 | 22–41 | 161–289 |

Một người có 5 ngày công/tuần cần khoảng **14–26 tuần đến Alpha**, **28–50 tuần đến mùa đầu**, **33–58 tuần cho toàn bộ** nếu làm tuần tự, làm tròn lên. Khi lập lịch thực tế nên dự phòng thêm 20% sau khi đo A05, C01, D01. Nếu thử C01 và D01 sớm, chuyển công sức tương ứng lên trước và chỉ tính một lần.

### Thứ tự thực hiện

- **Tuần đầu dự kiến** làm A01, A02, bắt đầu A03 nếu còn công. Nộp báo cáo đo bot, một video hoặc chuỗi ảnh từ giao cầu đến chốt điểm và danh sách lỗi có cách tái hiện. Nếu bot đã đạt thì chuyển ngay sang A04.
- **Tuần thứ hai dự kiến** hoàn tất kiểm thử thủ công và tách định danh A04. Mốc đầu tiên là đổi người điều khiển mà HUD, điểm và camera vẫn chính xác. Chỉ bắt đầu A05 khi có bộ ca so sánh.
- **Sau A05** thử C01 ngay trên sân cũ và D01 bằng hai cửa sổ. Đây là hai thí nghiệm để chốt cách ngắm, chi phí mô phỏng và độ trễ. Chưa cần triển khai dịch vụ trả phí. Nếu cần có Alpha sớm nhất, để D01 ở đầu mốc D.
- **Khi có nhiều người**, người làm 3D bắt đầu B04 → B05 sau A04, người làm giao diện đi B01 → B03, người làm gameplay đi A05 → A06. E01–E03 có thể phát triển cục bộ trong lúc làm online. Chỉ đưa vào bản chơi chung sau các bước nghiệm thu tương ứng.
- **Nếu trễ**, giữ 4 nhân vật, 3 sân, điều khiển, 12 bài và đấu bot cho Alpha. Giãn lịch mở rộng sân, hiệu ứng, shop và cộng đồng. Không mở rank trước khi xử lý được mất mạng và kết quả trùng.

## 3. Thiết kế luồng chơi và quyền tính điểm

**Sảnh → Chơi ngay → Đơn/Đôi → Đấu máy, Phòng bạn bè, Đấu thường hoặc Xếp hạng → Sẵn sàng → Tải sân → Giao cầu → Kết quả → Đấu lại hoặc Về sảnh.** Chọn lại cấu hình gần nhất chỉ bằng một nút. Tập luyện có lối đi riêng ngay tại sảnh.

| Lựa chọn | Đánh đơn | Đánh đôi | Điều kiện và kết quả |
|---|---|---|---|
| Đấu máy | Người + 1 bot | Người + 3 bot | Chơi khách, 11/21, 3 độ khó. Lưu thành tích cục bộ. |
| Phòng bạn bè | 2 người qua mã hoặc mời | 1–4 người, bot lấp chỗ khi chủ phòng chọn | Chủ chọn sân, điểm, đội. Không tính rank. |
| Đấu thường | 2 người ghép tự động | Ghép lẻ hoặc đi cùng bạn | Lưu kết quả online. Thiếu người sau 8–20 giây thì bot mang tài khoản Jbam vào thay (D09). |
| Xếp hạng | 2 người, ưu tiên người thật | 4 người, ưu tiên người thật, vào lẻ hoặc đi theo cặp | Cần tài khoản. Thiếu người thì bot vào thay, bot không lên bảng xếp hạng (D09). Đề xuất 21 điểm, cùng mức hỗ trợ, không chọn đối thủ, tìm lại trận sau khi đánh. |
| Học viện | Máy bắn hoặc bot | Bài phối hợp để sau nếu có nhu cầu | 5 bài nhanh + lộ trình 12 bài. Chỉ điểm được máy chủ xác nhận mới vào bảng công khai. |

**Sảnh và phòng chờ.** Hồ sơ và cài đặt ở trên, nhân vật 3D ở giữa, trang bị và Học viện bên trái, bạn bè và lời mời bên phải, hành động chính ở dưới. Trên mobile thu các mục phụ vào ngăn mở để giữ vùng xem nhân vật. Trong phòng hiển thị ghế, đội, kết nối, sân và trạng thái sẵn sàng. Khi tải lỗi, cho thử lại hoặc về phòng.

**Giả định cần đánh giá ở bản thử.** Giữ các nhân vật có tầm với và chỉ số ngang nhau. Đồ chỉ đổi ngoại hình. Tên và thiết kế Jerry/Bona/Mai được duyệt qua ảnh đứng cạnh Kai trước khi làm toàn bộ trang phục. Ưu tiên trình duyệt di động nằm ngang và PWA; màn hình dọc chỉ dùng cho đánh đơn có hỗ trợ di chuyển (C10). Chưa tính ứng dụng native, thanh toán tiền thật hoặc thuê hạ tầng. Đề xuất cấp độ hồ sơ dùng XP riêng với điểm xếp hạng.

<a id="academy"></a>

## 4. Giáo trình Jerry Badminton Academy

Mỗi bài có nút xem mẫu, làm thử không tính điểm, làm chính thức, xem lỗi và tập lại. Đề xuất **10 lượt mỗi bài**, đạt 6/8/10 lượt tương ứng 1/2/3 sao và mở bài tiếp theo từ 1 sao. Vẫn cho tập tự do. Mỗi lượt có ID, kết thúc khi cầu rơi, hết giờ hoặc chuỗi bị ngắt. Mục tiêu cụ thể dưới đây cần hiệu chỉnh sau đợt Alpha.

| Bài | Cách cấp cầu hoặc tình huống | Một lượt được tính đúng khi |
|---|---|---|
| 01 · Di chuyển và ngắm | Chỉ vùng đứng và vùng đích | Vào vòng trước tín hiệu và đưa tâm ngắm đúng vùng |
| 02 · Giao cầu | 5 ngắn, 5 dài, đổi bên | Cầu sang đúng ô chéo và đúng nửa trước/sau được yêu cầu |
| 03 · Phông và nâng | Xen kẽ cầu cao và cầu thấp | Dùng đúng cú phông hoặc nâng và đưa cầu về vùng cuối sân |
| 04 · Bỏ nhỏ và gài lưới | Chuyển giữa cuối sân và sát lưới | Đúng loại cú, qua lưới và rơi vào vùng trước chỉ định |
| 05 · Tạt và phản tạt | Cấp ngang hai bên | Tạt đúng hướng, cầu qua lưới và đáp trong sân |
| 06 · Đập đứng | Cầu bổng vừa tầm | Chân chạm đất, đúng cú đập, rơi vào nửa sân được yêu cầu |
| 07 · Nhảy đập | Cầu cao sâu | Đang trên không khi chạm, đúng cú nhảy đập và vào sân |
| 08 · Phòng thủ | Bot đập hoặc tạt đổi hướng | Đỡ được cầu và đưa trả vào sân bằng cú hợp lệ |
| 09 · Cứu cầu | Cầu cách vị trí đứng ngoài tầm đánh thường | Có nhoài hoặc lao cứu, chạm trước khi rơi và trả qua lưới |
| 10 · Sáu góc | Mỗi lượt gồm hai góc, phân phối đủ sáu góc | Chạm cả hai vùng đúng thứ tự, trở về vùng trung tâm giữa hai lần |
| 11 · Liên hoàn | Máy cấp chuỗi phông → bỏ nhỏ → đập | Đủ ba cú đúng thứ tự và đúng vùng liên tiếp |
| 12 · Chiến thuật | 10 pha với bot, mỗi pha nêu một mục tiêu | Hoàn thành mục tiêu, ví dụ kéo đối thủ lên lưới rồi đưa cầu vào vùng cuối sân còn trống |

Ghi dấu thời gian có hướng để phân biệt sớm và muộn trước khi lấy trị tuyệt đối. Nếu không chạm, phân loại ngoài tầm, sai vị trí, bỏ lỡ hoặc hết giờ. Tách lỗi sai kỹ thuật và sai vùng. Phản hồi ví dụ “Bạn đã đập đúng lúc. Hãy ngắm sang nửa sân trái ở lượt tới.” Kết quả hiển thị số lượt đúng, lỗi thường gặp, tốc độ tốt nhất, kỷ lục cũ và bài tiếp theo.

## 5. Kiến trúc đề xuất và các quyết định cần thử

### Dùng chung một mô phỏng cho bot, tập luyện, mạng và xem lại

1. Giữ Vite, TypeScript, Three.js và Vitest. Đề xuất tách dần phần logic sang `src/simulation/`, cấu hình tĩnh sang `src/content/`, giao tiếp sang `src/net/`. Giữ `Game.ts` điều phối màn hình và khung hình trong lúc di chuyển từng khối nhỏ. Mỗi thay đổi có bộ so sánh với trận cũ.
2. `PlayerSlot` gồm slotId, teamId, side, seat, characterId, loadout, inputSource. Tài khoản có thể vắng khi chơi khách. `localSlotId` chỉ quyết định camera và HUD. Cùng một nhân vật có thể xuất hiện ở cả bốn ghế. Sự kiện lưu slotId, teamId, tick và rallyId để chấm cá nhân.
3. Bàn phím, cảm ứng, AI và kết nối mạng tạo cùng dạng `PlayerIntent`. Bước mô phỏng hiện là 1/120 giây, giữ nguyên để so sánh lần đầu. Thử gửi trạng thái 20 lần/giây, đo rồi điều chỉnh độc lập với tần số vật lý. Chú ý cửa sổ perfect hiện 25 ms, cần đo theo thời điểm nhập lệnh và giới hạn bù trễ có kiểm chứng.
4. Dịch vụ trận đề xuất chạy TypeScript với WebSocket, API hồ sơ/phòng dùng HTTP, dữ liệu lâu dài dùng PostgreSQL. Một máy chủ điều khiển một trận tại mỗi thời điểm. Thử trên một tiến trình trước. Chỉ tách dịch vụ khi số đo tải cho thấy cần thiết.
5. Luồng online gồm vào phòng → nhận ghế → xác nhận phiên bản và tài nguyên → sẵn sàng → đếm ngược → nhận lệnh → phát trạng thái → ghi kết quả → thông báo điểm. Máy khách gửi thao tác có số thứ tự, máy chủ trả tick và số lệnh đã xử lý. Khi nối lại tải toàn bộ trạng thái. Mở menu online vẫn để trận chạy và phải cảnh báo khi rời.
6. Các nhóm dữ liệu dự kiến gồm hồ sơ/quan hệ/chặn, vật phẩm/bộ mặc/sổ xu, tiến độ bài học, phòng/ghế, trận/người tham gia/kết quả, mùa/điểm/biến động, kênh/thành viên/báo cáo và CLB/giải/nhánh. Dùng khóa duy nhất theo trận, người chơi và loại thưởng để chống ghi lặp. Thử nâng cấp và phục hồi trên dữ liệu thử trước khi áp dụng thật.

### Quy tắc vận hành đề xuất

| Chủ đề | Mặc định để thử | Khi nào cần thay đổi |
|---|---|---|
| Mạng | Mất kết nối giữ ghế 30 giây, cho vào lại với trạng thái mới. Ghi lý do rời, sự cố dịch vụ thì hủy kết quả. | Nếu mất mạng trên điện thoại thường vượt ngưỡng, đánh giá số lần trở lại và thời gian đối thủ phải chờ. |
| Chat | Phòng và đội theo tư cách thành viên, chat trận theo trận, riêng tư theo quyền nhận, kênh chung có người duyệt. Nút nhanh gồm Hay lắm, Xin lỗi, Cố lên, Để tôi, Tôi thủ, Lên lưới, GG. | Tắt từng kênh nếu chưa xử lý được báo cáo. Ghi rõ thời gian giữ tin và quyền xóa trước Beta. |
| Rank | Thử Elo riêng từng thể thức, 5 trận đầu phân hạng. Đơn so điểm hai người, đôi lấy điểm trung bình mỗi đội để tính xác suất, mỗi thành viên nhận biến động của đội. Thử K = 32, làm tròn một lần ở cấp đội. Người đang phân hạng được cộng và bị trừ gấp đôi (chủ dự án chốt ngày 2026-12-25), đối thủ đã có hạng thì không. | Mô phỏng phân bố và độ chênh tổ đội trước khi chốt. Xếp hàng theo ping và điểm, mở rộng dần khoảng điểm, không ghép bot. |
| Các bậc | Đồng dưới 1.300, Bạc 1.300–1.474, Vàng 1.475–1.624, Bạch Kim 1.625–1.749, Kim Cương 1.750–1.874, Cao Thủ 1.875–1.999, Huyền Thoại từ 2.000. | Chủ dự án chốt ngày 2026-12-25, vì với ngưỡng cũ cách 500 điểm gần như ai cũng ở Bạc hoặc Vàng sau 100 trận. Đối chiếu lại với người chơi thật sau mùa đầu. Công bố quy tắc đồng điểm, rớt hạng và chuyển mùa trước khi mở rank. |
| Thành tích | Bảng top dùng kết quả trận do máy chủ ghi. Thành tích tập offline chỉ hiện trong hồ sơ cá nhân. Bài thi công khai phải có phiên do máy chủ xác nhận. | Nếu chưa xác minh được thành tích một hạng mục thì giữ riêng hạng mục đó ở chế độ cá nhân. |
| Kinh tế | Chỉ xu kiếm trong game, xem trước và xác nhận mua. Thử thưởng trận, nhiệm vụ và mùa trên tài khoản giả. | So tốc độ tích xu với giá đồ, rà soát cấp trùng, không thay đổi sức đánh. |

<a id="qa"></a>

## 6. Điều kiện nghiệm thu và xử lý sự cố

Các chỉ tiêu sau là **mục tiêu đề xuất**, chưa phải kết quả đo trên thiết bị hoặc máy chủ thật.

| Nhóm | Phép thử và ngưỡng đề xuất | Nếu không đạt |
|---|---|---|
| Mọi bản | Chạy `npm run typecheck`, `npm test`, `npm run build`, `npm run preview`. Thử menu → trận → kết quả → đấu lại → tập. Không có lỗi làm mất dữ liệu, kẹt trận, sai điểm hoặc văng game. | Gắn bản dựng, bước lặp, kết quả mong đợi/thực tế và người xử lý. Kiểm tra lại sau sửa. |
| Desktop | Chrome và Edge, 1366×768 và 1920×1080. Thử không cấp quyền khóa chuột, đổi tab, đổi độ phân giải, bàn phím tiếng Việt khi chat. | Hiện hướng dẫn phục hồi, không để menu vô hình hoặc khóa người chơi. |
| Mobile | Android Chrome tầm trung và iPhone Safari, ghi model, hệ điều hành, pin và trình duyệt. Mỗi máy chạy 10 phút ở sân nặng nhất. Ít nhất 95% khung hình dưới 34 ms ở cấu hình thấp, hướng tới 17 ms ở chế độ 60 FPS. | Giảm mật độ điểm ảnh, bóng và khán giả trước. Kiểm tra lại khả năng nhìn cầu và đọc HUD. |
| Mạng | Thử RTT 40/100/180 ms, dao động 0/20/40 ms, mất gói 0/1/3%. Ngắt 5, 25 và 35 giây. Kiểm tra giao, chạm lưới, cùng vung, điểm cuối và tái đấu. | Không chấp nhận lệch kết quả cuối hoặc thưởng trùng. Ghi thời gian phản hồi và số lần sửa vị trí, giới hạn khu vực chơi rank nếu cần. |
| Tải máy chủ | Tăng từ 1 → 5 → 10 → 20 trận đồng thời trên cấu hình ghi rõ. Đo p95 thời gian hoàn thành một vòng cập nhật tất cả phòng so với ngân sách 8,33 ms ở 120 Hz, độ trễ hàng đợi và bộ nhớ. | Giới hạn nhận trận dưới ngưỡng quá tải đã đo. Không tự hạ tần số làm thay đổi vật lý. |
| Dữ liệu và quyền | Hai người trùng tên hiển thị, hai thiết bị một tài khoản, lặp sự kiện chốt trận, thành viên đổi đội, chặn tin, khôi phục sao lưu và chuyển mùa. | Dừng riêng chức năng ảnh hưởng, đối soát bằng nhật ký, khôi phục trên môi trường thử rồi xác nhận số dư và điểm. |

**Cách đóng việc.** Người thực hiện ghi phiên bản, môi trường, bước thử, bằng chứng và lỗi còn lại vào `production/qa/evidence/<mã-việc>/`. Chỉ đánh dấu hoàn tất khi đạt tiêu chí của việc đó và các bước phụ thuộc. Với mỗi mốc, lưu một bản dựng đã kiểm tra, cách quay về bản trước và danh sách tính năng có thể tắt riêng. Mỗi tuần cập nhật công sức thực tế, thay ước lượng các việc còn lại và ưu tiên lỗi ảnh hưởng kết quả trận.

<a id="backlog"></a>

## 7. Danh sách công việc

Ước lượng theo ngày công. Mỗi mã có một kết quả kiểm chứng được. Phần “Cần” ghi việc phải hoàn tất trước. Có thể dùng [bảng tương tác](./jerry-roadmap.html) để đánh dấu, lọc và xuất bản lưu tiến độ.

### A · V1.0 · Ổn định trận đấu

- [x] **A01 · Đo lại bản hiện tại** (1–2 ngày công)
  - Chạy typecheck, test, build và preview từ cùng một trạng thái mã. Ghi mã commit, các thay đổi chưa commit, trình duyệt và máy thử. Chụp menu, giao cầu, điểm cuối, đấu lại và 5 bài tập.
  - **Nghiệm thu** — Có báo cáo tái lập được, so với mốc 271 bài kiểm thử. Bản phát hành không lộ window.__dev.
  - **Ca chuẩn** — [A01-01](./jerry-testcases.md#tc-A01-01) · [A01-02](./jerry-testcases.md#tc-A01-02) · [A01-03](./jerry-testcases.md#tc-A01-03)

- [x] **A02 · Kiểm tra độ dài pha cầu** (1–4 ngày công · Cần A01)
  - Dùng DevHooks mô phỏng bot Vừa trong 180 giây, chia lô tối đa 10 giây. Thu sự kiện sau từng lô, đếm pha ít nhất 4 lần chạm tính cả giao. Nếu thiếu, phân loại di chuyển, chọn điểm đón, lệch nhịp và giao hỏng rồi chỉnh BotBrain hoặc BotPerception.
  - **Nghiệm thu** — Đạt ít nhất 15 pha dài trong lượt chuẩn. Lưu đầu vào, số liệu trước và sau, thử thêm hai lượt. Không tăng tầm vợt để đạt chỉ tiêu.
  - **Ca chuẩn** — [A02-01](./jerry-testcases.md#tc-A02-01) · [A02-02](./jerry-testcases.md#tc-A02-02) · [A02-03](./jerry-testcases.md#tc-A02-03)

- [x] **A03 · Chốt cảm giác điều khiển** (2–4 ngày công · Cần A01)
  - Ghi lại giao ngắn và dài, phông, bỏ nhỏ, tạt, đập đứng, đập nhảy và nhoài. So sánh sớm, chuẩn, muộn. Kiểm tra tạm dừng, mất focus, lỗi tải model và nút thử lại.
  - **Nghiệm thu** — Đánh hết trận 11 và 21 điểm, thử hòa sát trần 15 và 30. Không kẹt giao, cộng đôi điểm hay giữ lệnh sau khi đổi màn hình.
  - **Ca chuẩn** — [A03-01](./jerry-testcases.md#tc-A03-01) · [A03-02](./jerry-testcases.md#tc-A03-02) · [A03-03](./jerry-testcases.md#tc-A03-03) · [A03-04](./jerry-testcases.md#tc-A03-04) · [A03-05](./jerry-testcases.md#tc-A03-05) · [A03-06](./jerry-testcases.md#tc-A03-06) · [A03-07](./jerry-testcases.md#tc-A03-07) · [A03-08](./jerry-testcases.md#tc-A03-08)

- [x] **A04 · Tách người chơi khỏi nhân vật** (3–5 ngày công · Cần A01)
  - Đổi PlayerId cố định thành ID chỗ chơi. Định nghĩa TeamId, CharacterId, Side, nguồn input và người xem cục bộ. Thay kai/mai trong HUD, kết quả, thống kê, sự kiện, DevHooks và người chạm cuối.
  - **Nghiệm thu** — Đổi vị trí, chọn trùng Kai vẫn đúng tên, người đánh, điểm đội và camera. Tạo được danh sách 2 hoặc 4 chỗ, chưa cần đánh đôi.
  - **Ca chuẩn** — [A04-01](./jerry-testcases.md#tc-A04-01) · [A04-02](./jerry-testcases.md#tc-A04-02) · [A04-03](./jerry-testcases.md#tc-A04-03)

- [x] **A05 · Tách mô phỏng khỏi hiển thị** (4–7 ngày công · Cần A04)
  - Rút trạng thái trận, RNG, bước cập nhật, ý định đánh và va chạm khỏi Game.ts. Tách dữ liệu tư thế dùng tính điểm chạm vợt khỏi WebGL. Giữ bộ chuyển đổi PC và bot.
  - **Nghiệm thu** — Cùng đầu vào đã ghi chạy được cả trong trình duyệt và tiến trình không có DOM. So điểm, bên giao, loại cú, vị trí cầu trong sai số đã ghi suốt 10 pha.
  - **Ca chuẩn** — [A05-01](./jerry-testcases.md#tc-A05-01) · [A05-02](./jerry-testcases.md#tc-A05-02) · [A05-03](./jerry-testcases.md#tc-A05-03)

- [x] **A06 · Kiểm thử hồi quy V1** (2–3 ngày công · Cần A02, A03, A05)
  - Tự động hóa vào trận, ghi điểm, kết thúc, đấu lại, đổi bài tập. Lưu ảnh 6 dáng di chuyển và 4 nhóm cú đánh. Cập nhật brief và README về model, phím và phạm vi mới.
  - **Nghiệm thu** — Bộ cũ và mới đạt, đối chiếu kết quả trước/sau tách mô phỏng. Chơi tay từ menu tới kết quả ở cả ba mức khó.
  - **Ca chuẩn** — [A06-01](./jerry-testcases.md#tc-A06-01) · [A06-02](./jerry-testcases.md#tc-A06-02) · [A06-03](./jerry-testcases.md#tc-A06-03) · [A06-04](./jerry-testcases.md#tc-A06-04)


### B · V1.1 · Sảnh, nhân vật, trang bị và sân

- [x] **B01 · Thiết kế luồng sảnh** (2–4 ngày công · Cần A04)
  - Vẽ bố cục máy tính và điện thoại ngang. Ưu tiên Chơi ngay, Học viện, Nhân vật, Trang bị, Cài đặt. Chừa chỗ cho hồ sơ, tiền, bạn bè, tin nhắn và sự kiện theo phiên bản.
  - **Nghiệm thu** — Có nguyên mẫu bấm được. Vào đấu bot trong tối đa 3 thao tác với cấu hình mặc định, quay lại vẫn giữ lựa chọn.
  - **Ca chuẩn** — [B01-01](./jerry-testcases.md#tc-B01-01) · [B01-02](./jerry-testcases.md#tc-B01-02) · [B01-03](./jerry-testcases.md#tc-B01-03)

- [x] **B02 · Hồ sơ khách và dữ liệu cục bộ** (2–4 ngày công · Cần A04)
  - Lưu tên, avatar, nhân vật, trang bị, sân, cài đặt, bài học và lịch sử gần nhất theo phiên bản dữ liệu. Di chuyển badminton.settings và hỗ trợ bộ nhớ bị tắt.
  - **Nghiệm thu** — Đóng mở lại giữ dữ liệu. Bản lưu hỏng khôi phục mặc định có cảnh báo. Hai hồ sơ khách không dùng nhầm tiến trình.
  - **Ca chuẩn** — [B02-01](./jerry-testcases.md#tc-B02-01) · [B02-02](./jerry-testcases.md#tc-B02-02) · [B02-03](./jerry-testcases.md#tc-B02-03) · [B02-04](./jerry-testcases.md#tc-B02-04) · [B02-05](./jerry-testcases.md#tc-B02-05)

- [x] **B03 · Dựng sảnh 3D và luồng vào trận** (3–5 ngày công · Cần A05, B01, B02)
  - Thêm logo Jerry Badminton, mẫu đứng chờ, kéo xoay, thẻ nhân vật, chọn đơn/đôi, loại trận, đối thủ, độ khó, điểm, sân và tóm tắt. Có trạng thái tải, hủy, thử lại, kết quả, đấu lại.
  - **Nghiệm thu** — Sảnh → cấu hình → trận → kết quả → sảnh hoạt động bằng chuột, phím và chạm menu. Tính năng chưa mở được ẩn hoặc ghi rõ.
  - **Ca chuẩn** — [B03-01](./jerry-testcases.md#tc-B03-01) · [B03-02](./jerry-testcases.md#tc-B03-02) · [B03-03](./jerry-testcases.md#tc-B03-03) · [B03-04](./jerry-testcases.md#tc-B03-04)

- [x] **B04 · Chuẩn hóa Kai hiện tại** (2–4 ngày công · Cần A04)
  - Chụp Kai trong game làm chuẩn, đối chiếu athlete.glb và kai.glb. Khóa tỷ lệ, xương, điểm cầm vợt, chân, vật liệu, điểm gắn đồ. Lưu nguồn tạo và quy trình xuất lại.
  - **Nghiệm thu** — Bản chuẩn tái tạo được từ nguồn. Chân sát sàn, vợt đúng tay trong 10 tư thế. CharacterAsset.test.ts xác nhận khớp và màu đội.
  - **Ca chuẩn** — [B04-01](./jerry-testcases.md#tc-B04-01) · [B04-02](./jerry-testcases.md#tc-B04-02) · [B04-03](./jerry-testcases.md#tc-B04-03)

- [x] **B05 · Hoàn thành 4 nhân vật** (6–12 ngày công · Cần B04)
  - Giữ Kai chuẩn, đánh giá lại mai.glb, dựng Mai, Jerry và Bona theo cùng rig. Tách tóc, mặt, phối màu, ảnh đại diện, dáng chờ và ăn mừng. Ghi nguồn tài sản.
  - **Nghiệm thu** — Nhận ra cả 4 ở góc camera trận. Mọi nhân vật thực hiện cùng bài đánh với kết quả vật lý giống nhau. Thử trùng nhân vật khác đội.
  - **Ca chuẩn** — [B05-01](./jerry-testcases.md#tc-B05-01) · [B05-02](./jerry-testcases.md#tc-B05-02) · [B05-03](./jerry-testcases.md#tc-B05-03)

- [x] **B06 · Kho đồ và mặc thử** (3–6 ngày công · Cần B02, B04)
  - Tạo danh mục, sở hữu, mặc thử, áp dụng, hoàn tác, lưu bộ. Có ít nhất hai lựa chọn cho mỗi ô vợt, giày, quần, áo. Tách phần hiển thị vợt khỏi vùng tính va chạm.
  - **Nghiệm thu** — Cả 4 ô thay độc lập, giữ bộ sau tải lại, đồ thiếu dùng mẫu mặc định, không thay sức đánh. Kiểm tra trên Kai trước khi nhân rộng.
  - **Ca chuẩn** — [B06-01](./jerry-testcases.md#tc-B06-01) · [B06-02](./jerry-testcases.md#tc-B06-02) · [B06-03](./jerry-testcases.md#tc-B06-03) · [B06-04](./jerry-testcases.md#tc-B06-04)

- [x] **B07 · Hệ thống chọn sân và ba sân Alpha** (4–7 ngày công · Cần A05)
  - Tách mặt sân, lưới, mốc va chạm chung khỏi cảnh nền. Đăng ký Jerry Outdoor, Training Center từ Hall.ts và Professional Arena với khán đài, bảng điểm, ánh sáng riêng. Hủy tài nguyên khi đổi sân.
  - **Nghiệm thu** — Đổi qua lại 10 lần, không nhân đôi nguồn sáng, lưới hay bảng điểm. Một kịch bản cú đánh cho cùng phán quyết trên cả 3 sân.
  - **Ca chuẩn** — [B07-01](./jerry-testcases.md#tc-B07-01) · [B07-02](./jerry-testcases.md#tc-B07-02) · [B07-03](./jerry-testcases.md#tc-B07-03)

- [x] **B08 · Nghiệm thu bản desktop** (2–4 ngày công · Cần A06, B03, B05, B06, B07)
  - Tích hợp chọn người, sân, đồ vào trận và đấu lại. Kiểm tra nhanh 12 cặp nhân vật × sân, xen kẽ hai bộ đồ, xem lỗi cắt xuyên, màu áo trùng, camera xuyên tường.
  - **Nghiệm thu** — 12 tổ hợp tải và đánh được, có ảnh so sánh. Vào sân khi thiếu file hiển thị cách phục hồi. Không mất bộ đồ khi đổi người.
  - **Ca chuẩn** — [B08-01](./jerry-testcases.md#tc-B08-01) · [B08-02](./jerry-testcases.md#tc-B08-02) · [B08-03](./jerry-testcases.md#tc-B08-03)


### C · V1.2 · Alpha trên PC và mobile

- [ ] **C01 · Thử điều khiển cảm ứng sớm** (3–5 ngày công · Cần A05)
  - Tạo TouchInput cùng đầu ra PlayerIntent. Joystick trái chỉ đi bộ (bỏ chạy nhanh theo quyết định 2026-12-23), kéo phải để ngắm, nhấn giữ rồi thả để đánh. Đặt nhảy, đập, đỡ, cứu cầu, bỏ nhỏ trong tầm ngón cái. Thử hai cách ngắm trên sân hiện tại.
  - **Nghiệm thu** — Không cần khóa chuột. Trên thiết bị thật thực hiện được giao ngắn/dài, chạy và ngắm đồng thời, nhảy đập, đỡ thấp, nhoài.
  - **Ca chuẩn** — [C01-01](./jerry-testcases.md#tc-C01-01) · [C01-02](./jerry-testcases.md#tc-C01-02) · [C01-03](./jerry-testcases.md#tc-C01-03) · [C01-04](./jerry-testcases.md#tc-C01-04) · [C01-05](./jerry-testcases.md#tc-C01-05)

- [ ] **C02 · Hoàn thiện HUD và thao tác mobile** (3–5 ngày công · Cần C01, B03)
  - Theo dõi từng ngón, xử lý pointercancel, thay đổi hướng, vùng khuyết, về nền và quay lại. Thêm cỡ nút, vị trí, tay thuận, độ nhạy, mức hỗ trợ tập. Chuyển T/R/B và 1–5 thành nút.
  - **Nghiệm thu** — Không kẹt giữ lực khi mất chạm. Chơi trọn 11 điểm và đổi 5 bài tập bằng cảm ứng. PC vẫn giữ phím tắt và chuột.
  - **Ca chuẩn** — [C02-01](./jerry-testcases.md#tc-C02-01) · [C02-02](./jerry-testcases.md#tc-C02-02) · [C02-03](./jerry-testcases.md#tc-C02-03) · [C02-04](./jerry-testcases.md#tc-C02-04) · [C02-05](./jerry-testcases.md#tc-C02-05)

- [ ] **C03 · Hiệu năng và bản web cài được** (3–6 ngày công · Cần C01, B07)
  - Đo tải GLB, số lần vẽ, bóng, khán giả, bộ nhớ. Cấu hình thấp/vừa/cao, giới hạn mật độ điểm ảnh, mục tiêu 30/60 FPS. Thêm manifest, biểu tượng, cache có phiên bản cho sân tập và bot.
  - **Nghiệm thu** — Thử Android và iPhone thật. Sau tải trước, mở lại sân tập đã lưu khi mất mạng. Bản cập nhật không đổi tài nguyên giữa trận. Ghi kết quả theo máy.
  - **Ca chuẩn** — [C03-01](./jerry-testcases.md#tc-C03-01) · [C03-02](./jerry-testcases.md#tc-C03-02) · [C03-03](./jerry-testcases.md#tc-C03-03) · [C03-04](./jerry-testcases.md#tc-C03-04) · [C03-05](./jerry-testcases.md#tc-C03-05)

- [x] **C04 · Khung bài học và tân thủ** (3–5 ngày công · Cần A05, B02)
  - Giữ chế độ tự do và 5 bài nhanh. Định nghĩa bài, lượt, hướng dẫn mẫu, vùng đích, giới hạn thời gian, lý do trượt và sao. Bổ sung dữ liệu vị trí, người đánh, thời điểm và loại cú vào sự kiện tập.
  - **Nghiệm thu** — Người mới học di chuyển, ngắm, giao, trả và vào trận đầu. Bỏ qua, xem lại, thử lại được. Một lượt cho tối đa một kết quả dù vung nhiều lần.
  - **Ca chuẩn** — [C04-01](./jerry-testcases.md#tc-C04-01) · [C04-02](./jerry-testcases.md#tc-C04-02) · [C04-03](./jerry-testcases.md#tc-C04-03) · [C04-04](./jerry-testcases.md#tc-C04-04) · [C04-05](./jerry-testcases.md#tc-C04-05)

- [x] **C05 · Học viện bài 1–6** (4–7 ngày công · Cần C04)
  - Lập kịch bản máy bắn, phát mẫu bằng rig chung, hiển thị động tác và gợi ý riêng cho PC/mobile. Chấm di chuyển, giao, phông/nâng, sát lưới, tạt và đập đứng.
  - **Nghiệm thu** — Mỗi bài có bản ghi đạt, trượt, sát ngưỡng. Đánh đúng ô bằng sai kỹ thuật bị báo đúng lý do. Đổi bài xóa kết quả lượt dang dở.
  - **Ca chuẩn** — [C05-01](./jerry-testcases.md#tc-C05-01) · [C05-02](./jerry-testcases.md#tc-C05-02) · [C05-03](./jerry-testcases.md#tc-C05-03) · [C05-04](./jerry-testcases.md#tc-C05-04) · [C05-05](./jerry-testcases.md#tc-C05-05) · [C05-06](./jerry-testcases.md#tc-C05-06) · [C05-07](./jerry-testcases.md#tc-C05-07)

- [x] **C06 · Học viện bài 7–12** (4–8 ngày công · Cần C05, A02)
  - Thêm nhảy đập, thủ, nhoài, sáu góc, chuỗi cú và đấu chiến thuật với bot. Lưu kỷ lục, số sao, mở bài, nút tập lại lỗi. Tách thống kê trong buổi với tiến độ dài hạn.
  - **Nghiệm thu** — Chơi liên tục đủ 12 bài, đóng và mở lại đúng tiến độ. Đổi bài, bỏ qua mẫu và chơi lại không cộng sao trùng.
  - **Ca chuẩn** — [C06-01](./jerry-testcases.md#tc-C06-01) · [C06-02](./jerry-testcases.md#tc-C06-02) · [C06-03](./jerry-testcases.md#tc-C06-03) · [C06-04](./jerry-testcases.md#tc-C06-04) · [C06-05](./jerry-testcases.md#tc-C06-05) · [C06-06](./jerry-testcases.md#tc-C06-06) · [C06-07](./jerry-testcases.md#tc-C06-07) · [C06-08](./jerry-testcases.md#tc-C06-08) · [C06-09](./jerry-testcases.md#tc-C06-09)

- [ ] **C07 · Chạy thử Alpha** (3–5 ngày công · Cần B08, C02, C03, C06)
  - Thử PC, Android, iPhone. Mời nhóm thử sau khi chủ dự án đồng ý. Theo dõi thời gian vào trận, giao thành công đầu tiên, nút bấm nhầm, độ dễ nhìn cầu, lỗi và FPS.
  - **Nghiệm thu** — Một người mới trên từng nền tảng tự vào bài 1, hoàn thành trận bot và thay đồ. Có danh sách lỗi, người phụ trách, bản sửa và lần thử lại.
  - **Ca chuẩn** — [C07-01](./jerry-testcases.md#tc-C07-01) · [C07-02](./jerry-testcases.md#tc-C07-02) · [C07-03](./jerry-testcases.md#tc-C07-03)

- [ ] **C08 · Điều khiển bằng tay cầm** (3–5 ngày công · Cần A05, B03)
  - Đọc tay cầm qua Gamepad API và cho cùng đầu ra PlayerIntent với chuột, bàn phím, cảm ứng. Cần trái chạy, cần phải ngắm, RT đánh trên, LT đánh dưới, X đập, A nhảy, B cứu cầu, LB chạy nhanh, Start tạm dừng. Đi được mọi menu bằng tay cầm. Nhãn nút trên HUD và trong bài học đổi theo thiết bị đang dùng, theo kiểu Xbox, PlayStation hoặc Nintendo.
  - **Nghiệm thu** — Từ sảnh vào trận, đánh hết ván 11 điểm, tạm dừng và về sảnh chỉ bằng tay cầm, không cần khóa chuột. Rút tay cầm, chuyển cửa sổ hoặc đổi màn hình không để kẹt lệnh. Chuột, bàn phím và cảm ứng giữ nguyên cách dùng. Thử trên tay cầm Xbox và PlayStation thật.
  - **Ca chuẩn** — [C08-01](./jerry-testcases.md#tc-C08-01) · [C08-02](./jerry-testcases.md#tc-C08-02) · [C08-03](./jerry-testcases.md#tc-C08-03) · [C08-04](./jerry-testcases.md#tc-C08-04) · [C08-05](./jerry-testcases.md#tc-C08-05) · [C08-06](./jerry-testcases.md#tc-C08-06) · [C08-07](./jerry-testcases.md#tc-C08-07)

- [x] **C09 · Hỗ trợ di chuyển** (3–5 ngày công · Cần A05, B02)
  - Thêm setting Hỗ trợ di chuyển, mặc định tắt. Khi bật, nhân vật tự chạy tới chỗ đón cầu và tự về giữa sân; người chơi chỉ chọn bỏ nhỏ hoặc phông, sang trái hoặc phải. PC dùng chuột phải và chuột trái, hướng theo tâm ngắm. Bản đầu cho đánh đơn: bot, tập tự do, phòng bạn bè, đấu thường. Đấu rank, đánh đôi và bài học không dùng (chủ dự án quyết định 2026-12-26).
  - **Nghiệm thu** — Chơi hết ván 11 điểm trên PC không dùng WASD. Không ra lệnh thì mất điểm. Tỷ lệ thắng bot nằm trong mức đã định. Trận xếp hạng không bật được hỗ trợ. Tắt setting thì điều khiển giữ nguyên như cũ.
  - **Ca chuẩn** — [C09-01](./jerry-testcases.md#tc-C09-01) · [C09-02](./jerry-testcases.md#tc-C09-02) · [C09-03](./jerry-testcases.md#tc-C09-03) · [C09-04](./jerry-testcases.md#tc-C09-04) · [C09-05](./jerry-testcases.md#tc-C09-05) · [C09-06](./jerry-testcases.md#tc-C09-06) · [C09-07](./jerry-testcases.md#tc-C09-07)

- [ ] **C10 · Màn hình dọc và vuốt để đánh** (4–6 ngày công · Cần C09, B03)
  - Khi bật hỗ trợ trên điện thoại, chơi được ở màn hình dọc bằng một ngón: vuốt nhẹ sang trái hoặc phải là bỏ nhỏ, vuốt mạnh là phông, khi giao là giao ngắn và giao dài. Thêm góc nhìn dọc thấy đủ sân, bố cục HUD dọc và tên cú vừa chọn. Cầm ngang vẫn vuốt được. Tắt hỗ trợ thì giữ màn hình ngang và các nút hiện tại.
  - **Nghiệm thu** — Chơi hết ván 11 điểm ở màn hình dọc bằng một ngón. Thấy đủ sân ở mọi sân và cả hai phía. Xoay máy hoặc bị ngắt không để lại lệnh cũ. Trên Android và iPhone thật, ít nhất 36/40 lần vuốt đúng ý.
  - **Ca chuẩn** — [C10-01](./jerry-testcases.md#tc-C10-01) · [C10-02](./jerry-testcases.md#tc-C10-02) · [C10-03](./jerry-testcases.md#tc-C10-03) · [C10-04](./jerry-testcases.md#tc-C10-04) · [C10-05](./jerry-testcases.md#tc-C10-05)


### D · V1.3 · Beta online 1vs1

- [x] **D01 · Thử nghiệm máy chủ sớm** (3–5 ngày công · Cần A05)
  - Chạy một trận 1vs1 hai cửa sổ qua máy chủ mô phỏng, chưa cần đăng nhập. Đo CPU mỗi trận, độ trễ vào lệnh, tốc độ gửi trạng thái, chi phí bộ khớp và va chạm.
  - **Nghiệm thu** — Hai máy khách nhận cùng điểm và người giao. Có số đo băng thông, bước mô phỏng và phương án nếu không đủ tải trước khi mở rộng.
  - **Ca chuẩn** — [D01-01](./jerry-testcases.md#tc-D01-01) · [D01-02](./jerry-testcases.md#tc-D01-02) · [D01-03](./jerry-testcases.md#tc-D01-03)

- [ ] **D02 · Hạ tầng và tài khoản** (4–7 ngày công · Cần B02, D01)
  - Dựng môi trường thử, cơ sở dữ liệu, migration, sao lưu. Tạo đăng nhập, đăng xuất, tên duy nhất, avatar, cấp độ, cài đặt riêng tư. Xem trước và ghép dữ liệu khách một lần.
  - **Nghiệm thu** — Đăng nhập hai máy có cùng hồ sơ. Không nhân đôi tài sản khi ghép lại. Mất dịch vụ vẫn chơi bot bằng hồ sơ khách. Diễn tập phục hồi dữ liệu thử.
  - **Ca chuẩn** — [D02-01](./jerry-testcases.md#tc-D02-01) · [D02-02](./jerry-testcases.md#tc-D02-02) · [D02-03](./jerry-testcases.md#tc-D02-03) · [D02-04](./jerry-testcases.md#tc-D02-04) · [D02-05](./jerry-testcases.md#tc-D02-05)

- [ ] **D03 · Đồng bộ trận chính thức** (5–9 ngày công · Cần D01, D02)
  - Máy chủ sở hữu đồng hồ, cầu, va chạm, giao và điểm. Nhận lệnh có số thứ tự, dự đoán di chuyển cục bộ, nội suy đối thủ, sửa sai lệch. Hiệu ứng đứng hình cục bộ không dừng máy chủ.
  - **Nghiệm thu** — Mô phỏng mạng theo bảng kiểm. Cả hai máy thống nhất điểm, người giao, kết quả. Lệnh trùng không tạo thêm một cú đánh.
  - **Ca chuẩn** — [D03-01](./jerry-testcases.md#tc-D03-01) · [D03-02](./jerry-testcases.md#tc-D03-02) · [D03-03](./jerry-testcases.md#tc-D03-03) · [D03-04](./jerry-testcases.md#tc-D03-04) · [D03-05](./jerry-testcases.md#tc-D03-05) · [D03-06](./jerry-testcases.md#tc-D03-06)

- [x] **D04 · Bạn bè và phòng riêng** (3–5 ngày công · Cần D02)
  - Tìm theo tên/mã, gửi, nhận, từ chối, hủy, xóa, chặn, trạng thái online. Tạo mã phòng, mời, đổi chủ, chọn sân/điểm, xác nhận sẵn sàng, hết hạn lời mời.
  - **Nghiệm thu** — Hai tài khoản vào đúng phòng qua mã hoặc lời mời. Đủ chỗ thì từ chối người mới. Đổi luật xóa trạng thái sẵn sàng, chủ thoát có người thay.
  - **Ca chuẩn** — [D04-01](./jerry-testcases.md#tc-D04-01) · [D04-02](./jerry-testcases.md#tc-D04-02) · [D04-03](./jerry-testcases.md#tc-D04-03) · [D04-04](./jerry-testcases.md#tc-D04-04) · [D04-05](./jerry-testcases.md#tc-D04-05)

- [x] **D05 · Đấu thường và ghép trận đơn** (3–5 ngày công · Cần D03, D04)
  - Thêm hàng đợi theo khu vực, độ trễ, trình độ gần nhau. Có thời gian chờ, hủy, xác nhận, xử lý từ chối, trả về sảnh, tái đấu. Giữ phòng bạn bè riêng.
  - **Nghiệm thu** — Hai người lạ chơi trọn trận. Hủy đúng lúc ghép không tạo trận ma. Người đang đấu không thể vào hàng đợi thứ hai.
  - **Ca chuẩn** — [D05-01](./jerry-testcases.md#tc-D05-01) · [D05-02](./jerry-testcases.md#tc-D05-02) · [D05-03](./jerry-testcases.md#tc-D05-03) · [D05-04](./jerry-testcases.md#tc-D05-04)

- [ ] **D06 · Kết nối lại, bỏ trận, lịch sử** (3–6 ngày công · Cần D03)
  - Lưu vị trí ghế theo phiên, khoảng chờ 30 giây đề xuất, gửi lại trạng thái, phân biệt người rời và máy chủ lỗi. Ghi kết quả duy nhất, đối thủ, tỷ số, chuỗi dài, tốc độ và thời gian.
  - **Nghiệm thu** — Ngắt khi giao, giữa pha, điểm cuối rồi quay lại đúng ghế. Quá hạn ghi một kết quả. Lỗi máy chủ hủy trận và không phạt người chơi.
  - **Ca chuẩn** — [D06-01](./jerry-testcases.md#tc-D06-01) · [D06-02](./jerry-testcases.md#tc-D06-02) · [D06-03](./jerry-testcases.md#tc-D06-03) · [D06-04](./jerry-testcases.md#tc-D06-04) · [D06-05](./jerry-testcases.md#tc-D06-05) · [D06-06](./jerry-testcases.md#tc-D06-06)

- [ ] **D07 · Nhắn tin và Quick Chat** (3–5 ngày công · Cần D02, D04)
  - Xây kênh phòng, trong trận, riêng tư, chung và giao diện chat nhanh. Thêm tắt tiếng, chặn, giới hạn tần suất, báo cáo, hàng chờ duyệt. Mở kênh chung sau khi thử quy trình xử lý.
  - **Nghiệm thu** — Người ngoài phòng không đọc hoặc gửi được. Người bị chặn không nhắn riêng. Nhập chữ không điều khiển nhân vật. Rời phòng ngừng nhận tin.
  - **Ca chuẩn** — [D07-01](./jerry-testcases.md#tc-D07-01) · [D07-02](./jerry-testcases.md#tc-D07-02) · [D07-03](./jerry-testcases.md#tc-D07-03) · [D07-04](./jerry-testcases.md#tc-D07-04) · [D07-05](./jerry-testcases.md#tc-D07-05) · [D07-06](./jerry-testcases.md#tc-D07-06)

- [ ] **D08 · Nghiệm thu Beta đánh đơn** (3–5 ngày công · Cần C07, D05, D06, D07)
  - Kiểm tra từ máy tính tới điện thoại, xác thực người gửi, giới hạn lệnh theo trạng thái, phân quyền hồ sơ, ghi lỗi và theo dõi tải. Bật tắt riêng ghép trận và chat.
  - **Nghiệm thu** — 10 trận riêng và 10 trận thường kết thúc nhất quán. Diễn tập mất mạng, lỗi lưu và quay về phiên bản trước. Bot vẫn dùng được khi tắt online.
  - **Ca chuẩn** — [D08-01](./jerry-testcases.md#tc-D08-01) · [D08-02](./jerry-testcases.md#tc-D08-02) · [D08-03](./jerry-testcases.md#tc-D08-03) · [D08-04](./jerry-testcases.md#tc-D08-04)

- [x] **D09 · Bot thay người khi tìm trận** (4–7 ngày công · Cần D05, F02)
  - Khi quá hạn chờ mà thiếu người, bot mang tài khoản Jbam vào lấp chỗ ở cả đơn, đôi, đấu thường và xếp hạng. Sức bot ngang hoặc nhỉnh hơn người chơi. Tài khoản bot tạo bằng lệnh riêng trong Jbam.
  - **Nghiệm thu** — Một mình tìm trận vẫn có trận trong khoảng 20 giây. Người thật luôn được ghép trước. Chỉ số người chơi tính bình thường, bot không lên bảng xếp hạng. Game không cho biết đối thủ là bot.
  - **Ca chuẩn** — [D09-01](./jerry-testcases.md#tc-D09-01) · [D09-02](./jerry-testcases.md#tc-D09-02) · [D09-03](./jerry-testcases.md#tc-D09-03) · [D09-04](./jerry-testcases.md#tc-D09-04) · [D09-05](./jerry-testcases.md#tc-D09-05) · [D09-06](./jerry-testcases.md#tc-D09-06) · [D09-07](./jerry-testcases.md#tc-D09-07) · [D09-08](./jerry-testcases.md#tc-D09-08) · [D09-09](./jerry-testcases.md#tc-D09-09)


### E · V1.4 · Đánh đôi 2vs2

- [x] **E01 · Luật đánh đôi** (3–5 ngày công · Cần A06)
  - Mở rộng CourtGeometry, MatchRules, RallyReferee, ServeSystem. Lưu thứ tự 4 người, người giao/nhận hợp lệ, điểm chẵn lẻ, vị trí ban đầu và chuyển quyền giao. Tách biên giao khỏi biên pha cầu.
  - **Nghiệm thu** — Thử hai phía, chẵn/lẻ, giữ và đổi quyền, sai người đỡ, biên dọc rộng và biên giao sau ngắn. Chạy lại toàn bộ ca đánh đơn.
  - **Ca chuẩn** — [E01-01](./jerry-testcases.md#tc-E01-01) · [E01-02](./jerry-testcases.md#tc-E01-02) · [E01-03](./jerry-testcases.md#tc-E01-03) · [E01-04](./jerry-testcases.md#tc-E01-04) · [E01-05](./jerry-testcases.md#tc-E01-05) · [E01-06](./jerry-testcases.md#tc-E01-06)

- [x] **E02 · Bốn người và camera** (4–7 ngày công · Cần E01)
  - Bố trí 4 vị trí, vùng di chuyển, bóng người, va chạm thân và vợt. Chọn tiếp xúc hợp lệ sớm nhất, quy tắc hòa ổn định. Xử lý chạm liên tiếp cùng đội. Làm mờ người che camera.
  - **Nghiệm thu** — Hai đồng đội cùng vung chỉ tạo một đường cầu. Không đánh xuyên người, không cộng đôi điểm. Cả bốn góc nhìn đọc được người giao và đồng đội.
  - **Ca chuẩn** — [E02-01](./jerry-testcases.md#tc-E02-01) · [E02-02](./jerry-testcases.md#tc-E02-02) · [E02-03](./jerry-testcases.md#tc-E02-03) · [E02-04](./jerry-testcases.md#tc-E02-04) · [E02-05](./jerry-testcases.md#tc-E02-05)

- [x] **E03 · AI đồng đội và đấu đôi với bot** (4–7 ngày công · Cần E02)
  - Chia trước/sau khi tấn công, trái/phải khi thủ, đổi vai theo cầu và khả năng tới điểm đón. Thêm lệnh Để tôi, Tôi thủ, Lên lưới, tránh giành cầu.
  - **Nghiệm thu** — Một người và ba bot hoàn tất trận 11 và 21. Xem lại 20 quả giữa sân, ghi tình huống hai bot bỏ cầu hoặc tranh nhau để điều chỉnh.
  - **Ca chuẩn** — [E03-01](./jerry-testcases.md#tc-E03-01) · [E03-02](./jerry-testcases.md#tc-E03-02) · [E03-03](./jerry-testcases.md#tc-E03-03) · [E03-04](./jerry-testcases.md#tc-E03-04)

- [x] **E04 · Phòng đôi, tổ đội và chat đội** (4–7 ngày công · Cần D08, E03)
  - Cho chọn đội, đổi ghế, mời bạn vào tổ đội, ghép đôi lẻ, hai người đấu hai bot, phối hợp người và bot trong phòng. Kiểm tra quyền nhận tin theo đội tại thời điểm gửi.
  - **Nghiệm thu** — Thử 1+3 bot, 2+2 bot, 3+1 bot và 4 người. Đổi đội không lộ tin cũ. Tổ đội vào đúng bên. Rời trận vẫn trở lại đúng chỗ.
  - **Ca chuẩn** — [E04-01](./jerry-testcases.md#tc-E04-01) · [E04-02](./jerry-testcases.md#tc-E04-02) · [E04-03](./jerry-testcases.md#tc-E04-03) · [E04-04](./jerry-testcases.md#tc-E04-04) · [E04-05](./jerry-testcases.md#tc-E04-05) · [E04-06](./jerry-testcases.md#tc-E04-06)

- [ ] **E05 · Nghiệm thu đấu đôi** (3–5 ngày công · Cần E04)
  - Kiểm thử ghép thường đơn lẻ và theo cặp, mất kết nối, trợ giúp di động, camera, công bằng khi hai đồng đội chạm sát nhau. So tải máy chủ và GPU với đánh đơn.
  - **Nghiệm thu** — 10 trận 4 người có cùng kết quả ở cả 4 máy. Không kẹt lượt giao. Đánh đơn và 12 bài học vẫn đạt bộ kiểm thử.
  - **Ca chuẩn** — [E05-01](./jerry-testcases.md#tc-E05-01) · [E05-02](./jerry-testcases.md#tc-E05-02) · [E05-03](./jerry-testcases.md#tc-E05-03) · [E05-04](./jerry-testcases.md#tc-E05-04) · [E05-05](./jerry-testcases.md#tc-E05-05)


### F · V1.5 · Rank và mùa đầu

- [x] **F01 · Luật xếp hạng và mùa giải** (3–5 ngày công · Cần D08, E05)
  - Mô phỏng điểm xếp hạng đơn và đôi tách biệt, trận phân hạng, tìm đối thủ, dải rank, quy tắc bỏ trận và mùa mới. Chốt luật, số điểm thắng, hỗ trợ ngắm và sân dùng chung cho từng hàng đợi.
  - **Nghiệm thu** — Có bảng kết quả mẫu cho thắng, thua, chênh trình, tổ đội, bỏ trận, hủy và chuyển mùa. Chạy thử trên dữ liệu giả trước khi mở.
  - **Ca chuẩn** — [F01-01](./jerry-testcases.md#tc-F01-01) · [F01-02](./jerry-testcases.md#tc-F01-02) · [F01-03](./jerry-testcases.md#tc-F01-03) · [F01-04](./jerry-testcases.md#tc-F01-04) · [F01-05](./jerry-testcases.md#tc-F01-05) · [F01-06](./jerry-testcases.md#tc-F01-06)

- [x] **F02 · Ghép rank và ghi điểm** (4–7 ngày công · Cần F01)
  - Mở hai hàng đợi riêng, ưu tiên người thật, hỗ trợ cặp bạn bè đánh đôi. Máy chủ kiểm tra ghế, lượt, nhịp đánh, trạng thái và phiên bản. Ghi kết quả, thay đổi điểm, lý do và lịch sử cùng giao dịch.
  - **Nghiệm thu** — Gửi lại kết quả nhiều lần chỉ tính một lần. Phòng tùy chỉnh, đấu máy, đấu thường, trận hủy và dữ liệu tập cục bộ không làm đổi rank.
  - **Ca chuẩn** — [F02-01](./jerry-testcases.md#tc-F02-01) · [F02-02](./jerry-testcases.md#tc-F02-02) · [F02-03](./jerry-testcases.md#tc-F02-03) · [F02-04](./jerry-testcases.md#tc-F02-04) · [F02-05](./jerry-testcases.md#tc-F02-05) · [F02-06](./jerry-testcases.md#tc-F02-06)

- [x] **F03 · Bảng xếp hạng và hồ sơ** (3–5 ngày công · Cần F02)
  - Top theo máy chủ, bạn bè, mùa, đơn/đôi. Hiển thị vị trí bản thân, chuỗi thắng, tốc độ đập, thành tích Academy có xác minh. Hồ sơ có avatar, cấp độ, tỷ lệ thắng, lịch sử và thành tích.
  - **Nghiệm thu** — Kiểm tra đồng điểm, phân trang, ngoài top, không có bạn bè, đổi mùa và hồ sơ riêng tư. Chỉ số từng người lấy từ sự kiện đúng người đánh.
  - **Ca chuẩn** — [F03-01](./jerry-testcases.md#tc-F03-01) · [F03-02](./jerry-testcases.md#tc-F03-02) · [F03-03](./jerry-testcases.md#tc-F03-03) · [F03-04](./jerry-testcases.md#tc-F03-04) · [F03-05](./jerry-testcases.md#tc-F03-05)

- [ ] **F04 · Kho đồ trực tuyến và phần thưởng** (3–5 ngày công · Cần D02, D06)
  - Danh mục theo phiên bản, số dư xu, sổ giao dịch, vật phẩm sở hữu, thử đồ, bộ mặc sẵn. Tính XP và thưởng theo trận hợp lệ. Khôi phục bộ đồ khách chỉ trong danh mục được phép.
  - **Nghiệm thu** — Mua hai lần cùng yêu cầu chỉ trừ một lần. Không đủ xu hoặc vật phẩm đã sở hữu được báo rõ. Cùng tài khoản trên hai máy thấy cùng bộ đồ.
  - **Ca chuẩn** — [F04-01](./jerry-testcases.md#tc-F04-01) · [F04-02](./jerry-testcases.md#tc-F04-02) · [F04-03](./jerry-testcases.md#tc-F04-03) · [F04-04](./jerry-testcases.md#tc-F04-04) · [F04-05](./jerry-testcases.md#tc-F04-05)

- [ ] **F05 · Cửa hàng, nhiệm vụ, sự kiện** (4–7 ngày công · Cần F04, F02)
  - Cửa hàng dùng xu trong game, nhiệm vụ ngày/tuần, phần thưởng mùa, hộp thư và lịch sự kiện. Bổ sung băng tay, băng đầu, tất, hiệu ứng vệt cầu, đập và ăn mừng có thể tắt.
  - **Nghiệm thu** — Mốc reset hiển thị rõ. Nhận thưởng lặp, đổi giờ máy và đăng nhập lại không cấp trùng. Trang bị không đổi hitbox hoặc kết quả mô phỏng.
  - **Ca chuẩn** — [F05-01](./jerry-testcases.md#tc-F05-01) · [F05-02](./jerry-testcases.md#tc-F05-02) · [F05-03](./jerry-testcases.md#tc-F05-03) · [F05-04](./jerry-testcases.md#tc-F05-04) · [F05-05](./jerry-testcases.md#tc-F05-05)

- [x] **F06 · Phát hành mùa đầu** (3–6 ngày công · Cần F03, F05)
  - Chạy mùa giả lập ngắn, khóa kết quả, lưu ảnh bảng, cấp thưởng, mở mùa mới. Theo dõi bỏ trận, khiếu nại, điểm bất thường, thời gian chờ, lỗi máy chủ và tốc độ khung hình.
  - **Nghiệm thu** — Diễn tập hoàn tác điểm sai có nhật ký, phục hồi bản lưu, tạm đóng rank mà vẫn chơi thường, kiểm tra thưởng và bảng mùa cũ.
  - **Ca chuẩn** — [F06-01](./jerry-testcases.md#tc-F06-01) · [F06-02](./jerry-testcases.md#tc-F06-02) · [F06-03](./jerry-testcases.md#tc-F06-03) · [F06-04](./jerry-testcases.md#tc-F06-04) · [F06-05](./jerry-testcases.md#tc-F06-05)


### G · Sau V1.5 · Nội dung và cộng đồng

- [ ] **G01 · Mở rộng lên tám sân** (6–12 ngày công · Cần B08, C03)
  - Thêm School Court, Sunset Park, Rooftop Court, Night Stadium, Championship Arena. Dùng lại vật liệu, ánh sáng và khán đài. Thử độ tương phản cầu, bóng, che khuất và tải theo nhu cầu.
  - **Nghiệm thu** — Tám sân chọn được, cùng kịch bản biên và va chạm cho cùng kết quả. Chỉ bật sân đạt ngân sách hiệu năng cho rank.
  - **Ca chuẩn** — [G01-01](./jerry-testcases.md#tc-G01-01) · [G01-02](./jerry-testcases.md#tc-G01-02) · [G01-03](./jerry-testcases.md#tc-G01-03) · [G01-04](./jerry-testcases.md#tc-G01-04)

- [x] **G02 · Xem lại và highlight** (5–9 ngày công · Cần D06, E05)
  - Lưu phiên bản mô phỏng, cấu hình, đội, trạng thái mốc và sự kiện có thứ tự. Cho tua theo điểm, đổi góc nhìn, đánh dấu pha dài và đập nhanh. Có thời hạn lưu và quyền xem.
  - **Nghiệm thu** — Mở lại một trận đơn và đôi đúng tỷ số, không chứa chat riêng. Phiên bản cũ không tương thích hiển thị thông báo, không phát sai.
  - **Ca chuẩn** — [G02-01](./jerry-testcases.md#tc-G02-01) · [G02-02](./jerry-testcases.md#tc-G02-02) · [G02-03](./jerry-testcases.md#tc-G02-03) · [G02-04](./jerry-testcases.md#tc-G02-04)

- [x] **G03 · Câu lạc bộ** (5–9 ngày công · Cần F06)
  - Tạo, tìm, xin vào, duyệt, phân vai chủ/quản lý/thành viên, rời, chuyển quyền, mời đấu giao hữu, kênh CLB và bảng thành tích riêng.
  - **Nghiệm thu** — Thử chuyển chủ, giải tán có xác nhận, bị loại mất quyền chat. Kết quả giao hữu không tính rank.
  - **Ca chuẩn** — [G03-01](./jerry-testcases.md#tc-G03-01) · [G03-02](./jerry-testcases.md#tc-G03-02) · [G03-03](./jerry-testcases.md#tc-G03-03) · [G03-04](./jerry-testcases.md#tc-G03-04) · [G03-05](./jerry-testcases.md#tc-G03-05)

- [ ] **G04 · Giải đấu cộng đồng và liên CLB** (6–11 ngày công · Cần G03)
  - Tạo giải đơn/đôi, đăng ký cá nhân hoặc CLB, chốt danh sách, xếp hạt giống, nhánh loại trực tiếp, suất miễn, điểm danh, kết quả tự động, xử lý vắng và tranh chấp.
  - **Nghiệm thu** — Chạy thử giải 6 người và 8 cặp. Đúng nhánh khi có suất miễn, không đi tiếp hai lần. Công bố người thắng và cấp thưởng một lần.
  - **Ca chuẩn** — [G04-01](./jerry-testcases.md#tc-G04-01) · [G04-02](./jerry-testcases.md#tc-G04-02) · [G04-03](./jerry-testcases.md#tc-G04-03) · [G04-04](./jerry-testcases.md#tc-G04-04) · [G04-05](./jerry-testcases.md#tc-G04-05) · [G04-06](./jerry-testcases.md#tc-G04-06)

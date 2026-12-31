# Bot thay người chơi khi tìm trận online: thiết kế

Ngày 2026-12-27. Trạng thái: chủ dự án đã duyệt cùng ngày. Hai chỗ trong phần Sức bot được chỉnh khi làm, có ghi rõ ở đó.

## Mục đích

Người bấm tìm trận online phải có trận sớm, kể cả khi không có ai khác đang chờ. Bot vào thay với danh nghĩa một tài khoản Jbam bình thường, sức ngang hoặc nhỉnh hơn người chơi.

## Chủ dự án đã quyết

- Bot vào trận như người thật. Game không cho biết đó là bot, kể cả trong lịch sử.
- Áp dụng cho cả đánh đơn và đánh đôi, cả Đấu thường và Xếp hạng.
- Chỉ số của người chơi tính như gặp người thật: thắng thua, điểm hạng, XP, xu, nhiệm vụ.
- Tài khoản bot được seed vào data của Jbam.
- Bot không hiện trên bảng xếp hạng và không nhận thưởng mùa.

## Ngoài phạm vi

- Giải đấu, trận giao hữu của CLB và phòng riêng. Phòng riêng vẫn thêm "Máy" có ghi rõ như hiện nay.
- Bot chat, kết bạn, nhận lời mời hoặc hiện trạng thái online.
- Dựng lịch sử đấu giả cho bot. Bot chỉ có những trận nó thật sự đã đánh.

Không được xảy ra: người thật đang chờ mà game lại đưa bot vào chỗ họ có thể ngồi; bot chiếm hạng hoặc thưởng của người thật; người chơi cày điểm hạng nhờ một bot yếu hơn điểm nó mang.

## Cách làm

| Cách | Được | Mất |
|---|---|---|
| **A. Bot chạy trong máy chủ trận (chọn)** | Dùng lại bot và mô phỏng đang có. Kết quả đi đúng đường của trận thật | Phải sửa phòng, ghép trận và tính điểm trên máy chủ |
| B. Chương trình riêng đăng nhập như người chơi | Ít sửa máy chủ | Phải giữ mật khẩu của mọi bot, thêm một dịch vụ để vận hành, thêm chỗ hỏng |
| C. Bot chạy trên máy người chơi | Không tốn máy chủ | Người chơi sửa được kết quả, không dùng cho Xếp hạng được |

Đã trình bày A và B với chủ dự án, kèm đề xuất A; chủ dự án không phản đối. C bị loại vì gian lận.

## Tìm trận

1. Mỗi lượt tìm trận nhận một hạn chờ ngẫu nhiên 8–20 giây. Trước hạn, ghép người thật như hiện nay.
2. Tới hạn, game thử ghép người thật lần cuối. Đấu thường nhận bất kỳ ai đang chờ cùng thể thức. Xếp hạng vẫn giữ giới hạn ping và chênh điểm.
3. Vẫn thiếu người thì bot lấp các ghế trống. Đánh đôi lấy người thật đang chờ trước, rồi mới lấp bot, kể cả ghế đồng đội. Hai người đi cùng nhau luôn chung đội.
4. Màn nhận trận giữ nguyên. Bot nhận sau 1–5 giây và báo tải xong sân sau 1–4 giây. Người chơi từ chối hoặc hết giờ thì xử lý như hiện nay.
5. Trong Xếp hạng, người có ping quá giới hạn vẫn không được ghép, với bot cũng vậy.
6. Bot chỉ vào khi máy chủ còn ít nhất 2 phòng trống. Giới hạn 20 phòng hiện nay áp dụng cho cả trận có bot.
7. Sau trận Đấu thường, bot đồng ý đấu lại trong 60% trường hợp, sau 2–6 giây; nếu không, nó rời phòng. Xếp hạng không có đấu lại, như hiện nay.
8. Bot không bỏ trận và không mất kết nối.

## Sức bot

- Có 10 mức, từ dưới Dễ tới trên Khó. Ba mức hiện nay dùng ba lối chơi khác nhau trong mã, nên mỗi mức mới gồm một lối chơi gốc và một bộ số riêng: phản xạ, tốc độ, lệch nhịp, độ tản và xác suất dùng kỹ năng. Tốc độ chạy không vượt quá người chơi.
- Mỗi tài khoản bot giữ một mức cố định. Nó có một số điểm sức cho đánh đơn và một cho đánh đôi, cùng thang với điểm của người chơi (Vừa = 1500 lúc đầu).
- Điểm ban đầu của các mức cách đều nhau 120 điểm, từ 900 tới 1980. **Chỉnh khi làm:** bản duyệt định lấy số từ phép đo cho các mức đấu với nhau, nhưng giữa bot với nhau mức cao thắng gần như mọi trận, nên thang đó giãn quá 3000 điểm và không dùng được cho người. Phép đo chỉ dùng để chứng minh thứ tự. Sau mỗi trận với người thật, điểm của bot đổi tối đa 16. Bot thắng nhiều hơn dự tính sẽ tự lên điểm, nên người chơi không cày được từ một bot bị đánh giá sai.
- **Chọn bot:** lấy điểm ẩn của người chơi trong Đấu thường, hoặc điểm hạng trong Xếp hạng, cộng ngẫu nhiên 0–100. Trong 8 trận gần nhất cùng thể thức, lấy số trận thắng trừ số trận thua; từ trận chênh thứ hai, mỗi trận cộng hoặc trừ 125. Bản duyệt ghi 75; tăng sau khi đo, vì tài khoản mới bắt đầu ở 1500 điểm và người yếu nhất cần quá nhiều trận mới gặp bot vừa sức. **Chỉnh khi làm:** bản duyệt chỉ tính chuỗi liên tiếp, nên một trận thắng may sẽ đưa người mới trở lại gặp bot quá mạnh. Với chuỗi liên tiếp, hai cách cho cùng số. Chọn bot rảnh có điểm gần đích nhất, tránh 5 bot người chơi vừa gặp, trừ khi mọi bot khác lệch đích thêm quá 60 điểm. **Chỉnh sau khi đo:** nếu luôn tránh thì người yếu nhất đánh đôi phải gặp bot mạnh hơn và chỉ thắng 30%, vì mỗi mức chỉ có 6 bot.
- **Đánh đôi:** đồng đội bot có điểm gần người chơi nhất. Điểm trung bình đội đối thủ theo cùng cách chọn như trên.
- Người mới bắt đầu ở 1500, tức gặp bot cỡ Vừa. Quy tắc này giúp họ xuống mức hợp sức sau vài trận thay vì vài chục trận.
- **Giới hạn:** người giỏi hơn mức cao nhất vẫn thắng bot đều. Khi đó họ nhận ít điểm hạng, vì điểm của bot thấp hơn hẳn điểm của họ.

## Kết quả và chỉ số

| Nơi | Người chơi | Bot |
|---|---|---|
| Lịch sử | Ghi như trận với người thật, có tên bot | Có các trận đã đánh, mặc định không công khai |
| Hồ sơ, chuỗi thắng, thành tích | Tính bình thường | Tính, nhưng ẩn thống kê |
| Điểm hạng | Cộng trừ theo điểm sức của bot | Không có dòng trong bảng điểm mùa |
| Bảng xếp hạng (điểm và tốc độ đập) | Tính bình thường | Không có |
| Thưởng mùa | Tính bình thường | Không có |
| XP, xu, nhiệm vụ của Jbam | Tính bình thường | Nhận XP nên cấp tăng dần, xu nằm yên |

Trận đôi hiện chưa trả XP và xu cho ai vì Jbam chỉ nhận báo cáo hai người. Việc này giữ nguyên.

Cảnh báo "điểm hạng đáng ngờ" của người vận hành bỏ qua trận có bot.

## Tài khoản bot trong Jbam

- 60 tài khoản, 6 cho mỗi mức. Số lượng đổi được.
- Tạo bằng một lệnh riêng, không dùng bộ seed mặc định của Jbam vì bộ đó còn tạo sản phẩm và tài khoản quản trị mẫu. Chạy lại không tạo trùng.
- Tên hiển thị là biệt danh tự nghĩ, không lấy từ người có thật và không trùng tên đã có. Không dùng ảnh chân dung; ảnh trong game là nhân vật.
- Email thuộc miền `.invalid`, miền không bao giờ có thật. Mật khẩu ngẫu nhiên, không lưu lại, nên không ai đăng nhập được.
- XP ban đầu khác nhau, tương ứng cấp 1–5.
- Không tạo hồ sơ thành viên shop, nên bot không vào danh sách khách, bảng thành viên hay số liệu doanh thu của Jbam.
- Một bảng riêng đánh dấu tài khoản nào là bot. Không API nào cho người chơi trả về dấu này.
- Người chơi vẫn tìm thấy bot theo tên và gửi được lời mời kết bạn. Lời mời đó sẽ chờ mãi.

Lệnh tạo tài khoản xuất ra một tệp gồm ID, tên, nhân vật và mức. Máy chủ trận đọc tệp này khi khởi động. Thiếu tệp thì tìm trận chạy như hiện nay.

## Vận hành

- Công tắc `ONLINE_BOTS`, mặc định tắt. Tắt đi thì trận đang đánh vẫn chạy hết.
- Máy chủ ghi lại trận nào có bot, trong data mà chỉ người vận hành đọc được. Trang vận hành hiện số trận có bot trên tổng số trận và thời gian chờ, để biết khi nào game đã đủ người.
- Mọi con số ở trên nằm trong cấu hình.

## Không để lộ

Mọi tin gửi về máy người chơi phải có cùng dạng với trận toàn người thật: đề nghị trận, phòng, kết quả, lịch sử, hồ sơ, bảng xếp hạng và bản xem lại. Không có trường `bot`, ID bằng 0 hay tên "Máy". Có kiểm thử so sánh hai loại trận này. Định dạng tin không đổi nên không cần tăng phiên bản giao thức.

## Phần mã bị ảnh hưởng

- **Ghép trận và phòng** ([Lobby.ts](../../../server/Lobby.ts), [Matchmaking.ts](../../../server/Matchmaking.ts)): hạn chờ, chọn bot, ghế bot mang tài khoản. Phòng đơn hiện chưa nhận bot.
- **Trận** ([MatchRoom.ts](../../../server/MatchRoom.ts), [HeadlessSingles.ts](../../../src/simulation/HeadlessSingles.ts), [HeadlessDoubles.ts](../../../src/simulation/HeadlessDoubles.ts)): trận đơn hiện dùng chung một biến cho sức bot và mức hỗ trợ ngắm của người chơi. Phải tách ra, nếu không bot yếu sẽ khiến người chơi được giúp ngắm.
- **Bot** ([BotBrain.ts](../../../src/ai/BotBrain.ts), [Difficulty.ts](../../../src/ai/Difficulty.ts)): nhận bộ số của từng mức. Đấu máy offline giữ nguyên ba mức và hành vi hiện nay.
- **Điểm** ([Ranked.ts](../../../server/game/Ranked.ts), [MatchHistory.ts](../../../server/MatchHistory.ts), [Profiles.ts](../../../server/game/Profiles.ts), [Metrics.ts](../../../server/game/Metrics.ts)): điểm sức của bot, loại bot khỏi bảng.
- **Jbam** (kho BAM_backend, nhánh mới tách từ `feature/badminton-all`): bảng đánh dấu và lệnh tạo tài khoản. Nhánh này chưa vào `main`, nên phải phát hành nó trước khi có bot trên bản thật.

## Lộ trình và ca kiểm thử phải đổi

Quyết định này trái với các mục đang có. Khi được duyệt sẽ sửa:

- Lộ trình: dòng Đấu thường ("đề nghị chuyển sang phòng bot khi người chơi đồng ý"), dòng Xếp hạng ("2 người thật", "4 người thật") và mục F02.
- D05-04 bước 1: "C không bị đưa vào phòng bot nếu chưa chọn".
- F02-02: "Tổ đội bạn bè chỉ gặp người thật", bước 1 "không điền bot".
- F02-06 giữ nguyên: thắng "Máy" trong phòng riêng hoặc offline vẫn không đổi hạng.
- Thêm nhiệm vụ D09 với các ca bên dưới.

## Nghiệm thu

1. Một mình tìm trận ở cả bốn hàng chờ: có đề nghị trận trong 8–20 giây, đánh hết trận, kết quả vào lịch sử.
2. Hai người thật tìm cùng lúc: ghép với nhau, không có bot.
3. Hai người bạn tìm trận đôi: chung đội, gặp hai bot.
4. Thắng rồi thua bot trong Xếp hạng: điểm đổi đúng công thức. Bot không có trong bảng xếp hạng và bảng thưởng mùa.
5. Mọi tin và API mà người chơi nhận được không khác trận toàn người thật.
6. 10 mức xếp đúng thứ tự khi đấu với nhau, cả đơn và đôi. Mức cao nhất thắng Khó ít nhất 60% số trận.
7. Người chơi mô phỏng có sức cố định, sau 20 trận, thắng 35–50% số trận kế tiếp, miễn là sức đó nằm trong dải của bot.
8. Đấu máy offline cho kết quả giống hệt trước khi sửa với cùng seed.
9. Lệnh tạo tài khoản chạy hai lần vẫn đủ 60 tài khoản. Không tài khoản nào đăng nhập được, số khách của shop không đổi.
10. Tắt `ONLINE_BOTS` thì mọi thứ như hiện nay.

Các mức mới chỉ đo được giữa bot với nhau và với người chơi mô phỏng. Độ "ngang sức" với người thật phải xem lại sau vài trăm trận thật.

## Rủi ro và đề xuất chưa quyết

Nếu người chơi phát hiện, họ có thể mất lòng tin, nhất là ở Xếp hạng. Đề xuất thêm một câu vào điều khoản: "Đối thủ có thể do hệ thống điều khiển". Chủ dự án chưa trả lời, nên câu này chưa thuộc phạm vi làm.

## Các lựa chọn do người viết đặt ra

Những con số sau là đề xuất, đổi được mà không ảnh hưởng cấu trúc: hạn chờ 8–20 giây, 10 mức, 60 tài khoản, cộng 0–100 điểm khi chọn bot, 125 điểm cho mỗi trận chênh, 60% đồng ý đấu lại, chừa 2 phòng trống.

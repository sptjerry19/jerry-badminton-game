# Jerry Badminton · Chuẩn nghiệm thu theo chức năng

[Kế hoạch](./jerry-roadmap.md) · [Bảng tương tác](./jerry-roadmap.html) · [Nguồn và cách chạy](../tests/acceptance/README.md)

**235 ca cho 48 đầu việc.** Đây là kết quả mong đợi. Loại kiểm thử chỉ cách kiểm tra phù hợp. Liên kết Vitest chỉ ra phần có kiểm tra tự động, chưa xác nhận giao diện hay thiết bị thật.

P0 kiểm tra hành vi cốt lõi, P1 kiểm tra hồi quy và tình huống bổ sung, P2 kiểm tra ưu tiên thấp hơn. Nếu còn một cấu hình chưa kiểm chứng thì ca đó chưa đạt đầy đủ.

Tệp sinh từ JSON bằng npm run plan:sync. Sửa dữ liệu nguồn để giữ thay đổi.

| Công việc | Số ca | P0 | P1 | P2 |
|---|---:|---:|---:|---:|
| [A01 · Đo lại bản hiện tại](#task-A01) | 3 | 2 | 1 | 0 |
| [A02 · Kiểm tra độ dài pha cầu](#task-A02) | 3 | 1 | 2 | 0 |
| [A03 · Chốt cảm giác điều khiển](#task-A03) | 8 | 6 | 2 | 0 |
| [A04 · Tách người chơi khỏi nhân vật](#task-A04) | 3 | 2 | 1 | 0 |
| [A05 · Tách mô phỏng khỏi hiển thị](#task-A05) | 3 | 2 | 1 | 0 |
| [A06 · Kiểm thử hồi quy V1](#task-A06) | 4 | 3 | 1 | 0 |
| [B01 · Thiết kế luồng sảnh](#task-B01) | 3 | 1 | 2 | 0 |
| [B02 · Hồ sơ khách và dữ liệu cục bộ](#task-B02) | 5 | 4 | 1 | 0 |
| [B03 · Dựng sảnh 3D và luồng vào trận](#task-B03) | 4 | 2 | 2 | 0 |
| [B04 · Chuẩn hóa Kai hiện tại](#task-B04) | 3 | 2 | 1 | 0 |
| [B05 · Hoàn thành 4 nhân vật](#task-B05) | 3 | 2 | 1 | 0 |
| [B06 · Kho đồ và mặc thử](#task-B06) | 4 | 2 | 2 | 0 |
| [B07 · Hệ thống chọn sân và ba sân Alpha](#task-B07) | 3 | 1 | 2 | 0 |
| [B08 · Nghiệm thu bản desktop](#task-B08) | 3 | 2 | 1 | 0 |
| [C01 · Thử điều khiển cảm ứng sớm](#task-C01) | 5 | 4 | 1 | 0 |
| [C02 · Hoàn thiện HUD và thao tác mobile](#task-C02) | 5 | 4 | 1 | 0 |
| [C03 · Hiệu năng và bản web cài được](#task-C03) | 5 | 3 | 2 | 0 |
| [C04 · Khung bài học và tân thủ](#task-C04) | 5 | 3 | 2 | 0 |
| [C05 · Học viện bài 1–6](#task-C05) | 7 | 7 | 0 | 0 |
| [C06 · Học viện bài 7–12](#task-C06) | 9 | 8 | 1 | 0 |
| [C07 · Chạy thử Alpha](#task-C07) | 3 | 2 | 1 | 0 |
| [C08 · Điều khiển bằng tay cầm](#task-C08) | 7 | 3 | 4 | 0 |
| [C09 · Hỗ trợ di chuyển](#task-C09) | 7 | 4 | 3 | 0 |
| [C10 · Màn hình dọc và vuốt để đánh](#task-C10) | 5 | 5 | 0 | 0 |
| [D01 · Thử nghiệm máy chủ sớm](#task-D01) | 3 | 1 | 2 | 0 |
| [D02 · Hạ tầng và tài khoản](#task-D02) | 5 | 5 | 0 | 0 |
| [D03 · Đồng bộ trận chính thức](#task-D03) | 6 | 5 | 1 | 0 |
| [D04 · Bạn bè và phòng riêng](#task-D04) | 5 | 4 | 1 | 0 |
| [D05 · Đấu thường và ghép trận đơn](#task-D05) | 4 | 3 | 1 | 0 |
| [D06 · Kết nối lại, bỏ trận, lịch sử](#task-D06) | 6 | 6 | 0 | 0 |
| [D07 · Nhắn tin và Quick Chat](#task-D07) | 6 | 4 | 2 | 0 |
| [D08 · Nghiệm thu Beta đánh đơn](#task-D08) | 4 | 4 | 0 | 0 |
| [D09 · Bot thay người khi tìm trận](#task-D09) | 9 | 6 | 3 | 0 |
| [E01 · Luật đánh đôi](#task-E01) | 6 | 6 | 0 | 0 |
| [E02 · Bốn người và camera](#task-E02) | 5 | 4 | 1 | 0 |
| [E03 · AI đồng đội và đấu đôi với bot](#task-E03) | 4 | 1 | 3 | 0 |
| [E04 · Phòng đôi, tổ đội và chat đội](#task-E04) | 6 | 6 | 0 | 0 |
| [E05 · Nghiệm thu đấu đôi](#task-E05) | 5 | 4 | 1 | 0 |
| [F01 · Luật xếp hạng và mùa giải](#task-F01) | 6 | 4 | 2 | 0 |
| [F02 · Ghép rank và ghi điểm](#task-F02) | 6 | 6 | 0 | 0 |
| [F03 · Bảng xếp hạng và hồ sơ](#task-F03) | 5 | 3 | 2 | 0 |
| [F04 · Kho đồ trực tuyến và phần thưởng](#task-F04) | 5 | 4 | 1 | 0 |
| [F05 · Cửa hàng, nhiệm vụ, sự kiện](#task-F05) | 5 | 3 | 2 | 0 |
| [F06 · Phát hành mùa đầu](#task-F06) | 5 | 4 | 1 | 0 |
| [G01 · Mở rộng lên tám sân](#task-G01) | 4 | 1 | 3 | 0 |
| [G02 · Xem lại và highlight](#task-G02) | 4 | 2 | 2 | 0 |
| [G03 · Câu lạc bộ](#task-G03) | 5 | 3 | 2 | 0 |
| [G04 · Giải đấu cộng đồng và liên CLB](#task-G04) | 6 | 4 | 2 | 0 |

<a id="task-A01"></a>
## A01 · Đo lại bản hiện tại

<a id="tc-A01-01"></a>
### A01-01 · Đo bản dựng từ cùng một trạng thái mã

**P0** · Tích hợp

**Chuẩn bị** — Cài phụ thuộc theo lockfile, ghi Node, hệ điều hành, trình duyệt, git rev-parse HEAD và git status --short.

1. Chạy npm run typecheck rồi npm test, lưu log số tệp, số ca và danh sách bỏ qua.
   - **Cần đạt** — Cả hai trả mã 0. Đối chiếu 271 ca gốc theo tên, giải thích các ca thay thế hoặc xóa. Ca mới không che lỗi ca cũ.
2. Chạy npm run build rồi npm run preview từ cùng cây mã. Mở URL mà preview in ra.
   - **Cần đạt** — Build thành công, trang tải được sân, lưới và nhân vật, không có lỗi chưa xử lý. Báo cáo chứa log, phiên bản và ảnh menu.

<a id="tc-A01-02"></a>
### A01-02 · Tách công cụ phát triển khỏi bản phát hành

**P0** · Đầu cuối

**Chuẩn bị** — Dùng hai cửa sổ riêng cho Vite dev và preview vừa build. Mở mới, không dùng cache.

1. Ở dev, đợi cả hai nhân vật tải rồi đọc window.__dev.state().ready.
   - **Cần đạt** — Giá trị true và có thể đọc trạng thái hai người.
2. Ở preview, kiểm tra window.__dev trước và sau khi bấm Đấu với máy.
   - **Cần đạt** — Cả hai thời điểm đều là undefined. Có thể vào sân bằng menu mà không cần công cụ thử.

<a id="tc-A01-03"></a>
### A01-03 · Lưu bằng chứng cho các màn hình hiện có

**P1** · Thủ công

**Chuẩn bị** — Chrome và Edge, mỗi trình duyệt ở 1366×768 và 1920×1080, giao diện tiếng Việt.

1. Chụp menu, bắt đầu trận 11 điểm, chụp giao đầu, điểm chốt và màn hình sau Đấu lại.
   - **Cần đạt** — Tên tệp ghi trình duyệt, kích thước và trạng thái. Tỷ số mới là 0–0, không bị lớp kết quả che.
2. Về menu và mở lần lượt Đập cầu, Phòng thủ, Bỏ nhỏ, Giao cầu và Tự do, chụp HUD mỗi chế độ.
   - **Cần đạt** — Mỗi tổ hợp có đủ 5 ảnh tập, bảng tập hiển thị số lượt và tốc độ, không hiển thị tỷ số đấu bot.

<a id="task-A02"></a>
## A02 · Kiểm tra độ dài pha cầu

<a id="tc-A02-01"></a>
### A02-01 · Đo 180 giây bot Vừa với hạt giống cố định

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/RallyLength.test.ts)

**Chuẩn bị** — Trang dev mới, Vừa 21 điểm, seed 314159, hai model sẵn sàng, không có đầu vào khác. Lưu cấu hình bot, hitRadius, reachX, reachY.

1. Gọi forceRun(true) và autoplayer(true). Chạy đồng bộ 18 lô runSimulation(10), thu events từ seq cuối sau từng lô.
   - **Cần đạt** — Không mất hay lặp seq. Chỉ tính thời gian mô phỏng trong trận. Nếu kết thúc sớm, đấu lại và tiếp tục phần còn thiếu, không tính thời gian ở menu.
2. Đếm shuttleHit kể cả giao, đóng pha khi có rallyEnded, giữ bộ đếm qua ranh giới lô, bỏ pha dở cuối.
   - **Cần đạt** — Có ít nhất 15 pha kết thúc với ≥4 lần chạm trong lượt chuẩn. Mỗi pha kết thúc cộng đúng một điểm. Lưu phân bố số chạm và nguyên nhân kết thúc.

<a id="tc-A02-02"></a>
### A02-02 · Đo lặp và khoanh vùng pha ngắn

**P1** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/RallyLength.test.ts)

**Chuẩn bị** — Đã có log A02-01. Tải lại từ đầu hai lần với cùng seed, cấu hình và lệnh.

1. So chuỗi bên giao, loại cú, bên thắng và số chạm ba lần đo.
   - **Cần đạt** — Ba lượt có cùng chuỗi cho cùng đầu vào. Ghi riêng các sai lệch và pha đầu tiên xảy ra khác biệt nếu có.
2. Với pha dưới 4 lần chạm, xem vị trí cầu, người, thời gian và mặt vợt ở lần mất cầu. Đối chiếu cấu hình trước/sau chỉnh bot.
   - **Cần đạt** — Có số pha theo nhóm giao hỏng, chọn sai điểm, đến chậm, vung lệch nhịp và lỗi khác. Tầm với và hitRadius không tăng so với mốc A01.

<a id="tc-A02-03"></a>
### A02-03 · Đếm pha đủ ngưỡng qua ranh giới lô

**P1** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/RallyLength.test.ts)

**Chuẩn bị** — Dùng nhật ký giả có seq tăng, ký hiệu H là shuttleHit, R là rallyEnded, S là serveReady.

1. Đọc lô S H H H R S H H và lô kế H H R S R S H H H H.
   - **Cần đạt** — Ghi ba pha hoàn tất dài 3, 4 và 0. Chỉ một pha đạt ngưỡng. Bốn chạm chưa kết thúc không tính.
2. Nạp lại sự kiện cuối lô có cùng seq rồi tạo một khoảng trống trong seq.
   - **Cần đạt** — Bản ghi trùng không cộng thêm chạm. Khoảng trống làm lượt đo bị đánh dấu thiếu dữ liệu, không báo đạt.

<a id="task-A03"></a>
## A03 · Chốt cảm giác điều khiển

<a id="tc-A03-01"></a>
### A03-01 · Giao ngắn và dài bằng một lần bấm

**P0** · Đầu cuối

**Chuẩn bị** — Bắt đầu bên gần, điểm 0–0. Dùng cảnh tập giao hoặc đặt lại mỗi lần, cố định sai số ngẫu nhiên.

1. Ngắm x = −1 m, z = −2,4 m trong ô chéo, bấm trái một lần rồi rê chuột ra xa.
   - **Cần đạt** — Chỉ một lần tung và một cú serveShort theo hướng đã khóa. Không cần bấm lần hai.
2. Lặp với z = −5,5 m. Thử lại từ điểm lẻ, đảo dấu x.
   - **Cần đạt** — Chọn serveLong ở đích sâu và đổi đúng ô chéo theo điểm. Không mang lệnh của lần giao cũ sang lần mới.

<a id="tc-A03-02"></a>
### A03-02 · Biên ô giao và biên đơn có xét bán kính đế cầu

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Gameplay.test.ts)

**Chuẩn bị** — Đơn 0–0, bên gần giao. Dùng r = config.shuttle.corkRadius. Mỗi tọa độ là một pha mới.

1. Thả giao ở (x,z) = (−1,−1,98+r) rồi (−1,−1,98+r+0,001).
   - **Cần đạt** — Pha đầu chạm vạch hợp lệ, pha thứ hai lỗi giao. Trọng tài cho điểm hai phía tương ứng.
2. Sau khi đỡ giao, cho bên xa trả về (2,59+r,3) và (2,59+r+0,001,3). Lặp đối xứng cho bên gần.
   - **Cần đạt** — Đúng giới hạn tính trong, vượt 1 mm tính ngoài ở cả hai phía, không còn dùng giới hạn ô giao.

<a id="tc-A03-03"></a>
### A03-03 · Hòa kéo dài và chốt trần ở cả hai thể thức

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Gameplay.test.ts)

**Chuẩn bị** — Tạo trận 11 và 21. Thử lần lượt người thắng cuối là gần và xa. Tạo tỷ số bằng các pha hợp lệ.

1. Luân phiên ghi đến 10–10 hoặc 20–20, cho một bên dẫn 1 điểm rồi bên kia gỡ.
   - **Cần đạt** — Chưa kết thúc. Bên vừa ghi được giao đúng ô theo điểm của mình. Trận 21 chỉ nghỉ một lần khi bên đầu đạt 11.
2. Tiếp tục đến 14–14 hoặc 29–29, ghi điểm cuối rồi gửi lại sự kiện chạm đất và tiến đồng hồ thêm 5 giây.
   - **Cần đạt** — Kết quả 15–14 hoặc 30–29 đúng bên. Chỉ một gameOver, không phát thêm lượt giao hay điểm.

<a id="tc-A03-04"></a>
### A03-04 · Điểm khi chạm lưới, trúng người hoặc ra ngoài nhà thi đấu

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Gameplay.test.ts)

**Chuẩn bị** — Mỗi lần dựng một pha đã đỡ giao. Bên xa là người vừa đánh.

1. Cho cầu chạm lưới rồi rơi lại bên xa. Lặp lần khác với cầu chạm lưới, vượt qua và rơi trong sân gần.
   - **Cần đạt** — Chạm lưới chưa chốt điểm. Lần đầu bên gần thắng vì lỗi lưới, lần hai bên xa thắng vì trong sân.
2. Thử trúng thân người bên gần, rồi ở pha riêng cho cú bên xa bay ra khỏi nhà thi đấu. Mô phỏng thêm va chạm đất sau mỗi kết quả.
   - **Cần đạt** — Lần đầu bên xa thắng, lần sau bên gần thắng. Mỗi pha chỉ phát một rallyEnded và một điểm.

<a id="tc-A03-05"></a>
### A03-05 · Tạm dừng và hủy lệnh tích lực

**P0** · Đầu cuối

**Chuẩn bị** — Đấu bot trên desktop, đang có cầu bay tới. Thử riêng chuột trái và phải.

1. Giữ phím di chuyển, tích lực rồi Esc hoặc mất khóa chuột, chờ 5 giây, thả khi ngoài game.
   - **Cần đạt** — Hiện tạm dừng. Vị trí cầu, người và điểm không đổi trong 5 giây.
2. Tiếp tục, không nhập gì trong khung đầu rồi bấm một lệnh mới.
   - **Cần đạt** — Không tự chạy, vung hoặc nhả lực từ trạng thái cũ. Lệnh mới nhận đúng một lần.

<a id="tc-A03-06"></a>
### A03-06 · Phông, bỏ nhỏ, tạt và đập theo tư thế

**P1** · Thủ công

**Chuẩn bị** — Sân tập, tâm ngắm và vị trí đón cố định. Dùng cầu trong tầm, nhân vật đủ thể lực.

1. Cấp cầu cao rồi giữ S + trái để phông, bỏ S và ngắm sát lưới để bỏ nhỏ. Cấp cầu ngang vai và đánh trái.
   - **Cần đạt** — Lần lượt phông sâu, bỏ nhỏ và tạt. Đối chiếu shot trong sự kiện, hướng và điểm rơi trong cảnh mẫu.
2. Cấp cầu cao cho E và Space + E, sau đó cầu thấp ngoài tầm đứng nhưng trong tầm nhoài cho Q.
   - **Cần đạt** — Lần lượt có đập đứng, nhảy đập khi rời sàn và nhoài cứu. Ở mẫu cầu ngoài cả tầm nhoài không phát cú chạm giả.

<a id="tc-A03-07"></a>
### A03-07 · Phản hồi nhịp chạm theo hai phía ngưỡng

**P1** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Gameplay.test.ts)

**Chuẩn bị** — Cấu hình perfect 25 ms, good 55 ms. Chuẩn bị cùng cú và dữ liệu chạm trong tầm, thay đổi sai số thời gian.

1. Đánh với sai số 0, ±24, ±26 và ±54 ms.
   - **Cần đạt** — 0 và ±24 hiện HOÀN HẢO. ±26 và ±54 hiện TỐT. Mỗi cú chỉ có một phản hồi.
2. Lặp với −56 và +56 ms, sau đó vung hụt.
   - **Cần đạt** — Hiện SỚM 56ms, MUỘN 56ms và TRƯỢT đúng thứ tự. Cú hụt không được tính là chạm.

<a id="tc-A03-08"></a>
### A03-08 · Phục hồi khi model chưa tải được

**P0** · Đầu cuối

**Chuẩn bị** — Môi trường thử, dùng bộ tải giả trả lỗi cho athlete.glb lần đầu và trả tệp thật khi thử lại.

1. Mở trận khi tệp bị lỗi.
   - **Cần đạt** — Có thông báo tải thất bại, nút thử lại hoặc về menu. Không bắt đầu tính điểm với nhân vật thiếu.
2. Khôi phục tệp, dùng Thử lại và giao cầu một lần.
   - **Cần đạt** — Hai người hiện đúng một bản mỗi người, điều khiển và vòng đời giao hoạt động, không đăng ký trùng sự kiện.

<a id="task-A04"></a>
## A04 · Tách người chơi khỏi nhân vật

<a id="tc-A04-01"></a>
### A04-01 · Hai người cùng chọn Kai

**P0** · Tích hợp

**Chuẩn bị** — Ghế s1 tên An đội A, s2 tên Bình đội B. Cùng chọn Kai, s1 dùng bàn phím, s2 là bot.

1. Cho s2 đập 40 m/s thắng pha, s1 đập 30 m/s thắng pha sau.
   - **Cần đạt** — HUD 1–1, tên hai người khác nhau. Sự kiện lưu đúng ghế và đội, kỷ lục lần lượt 144 km/h của Bình và 108 km/h của An.
2. Chuyển góc nhìn sang s2 và mở kết quả hoặc thống kê.
   - **Cần đạt** — Camera theo Bình, số liệu vẫn đi với chủ sở hữu, không bị đổi theo phía nhìn hay gộp theo model Kai.

<a id="tc-A04-02"></a>
### A04-02 · Tạo đội hình 2 và 4 ghế

**P0** · Tích hợp

**Chuẩn bị** — Ghế s1–s4, hai đội A và B, có người máy và khách chưa đăng nhập.

1. Tạo 1 ghế mỗi đội rồi 2 ghế mỗi đội, thay nhân vật của s3.
   - **Cần đạt** — Nhận đúng 2 rồi 4 ID khác nhau. Đổi model không đổi đội, nguồn lệnh hay điểm của s3.
2. Thử trùng ID ghế, thiếu đội B và thêm ghế thứ năm.
   - **Cần đạt** — Từ chối cấu hình không hợp lệ trước khi vào trận. Cấu hình hợp lệ trước đó không bị ghi đè.

<a id="tc-A04-03"></a>
### A04-03 · Không gắn dữ liệu debug và kết quả với tên cứng

**P1** · Tích hợp

**Chuẩn bị** — Chọn Jerry và Bona, tên hiển thị Hạ và Nam, vị trí người chơi cục bộ ở phía xa.

1. Xem trạng thái dev, phát lệnh di chuyển cho ghế Nam và ghi một điểm.
   - **Cần đạt** — Chỉ ghế Nam nhận lệnh, số điểm và bên giao thuộc đúng đội Nam. Có thể tra dữ liệu bằng ID ghế.
2. Chốt trận và đấu lại, chuyển người điều khiển cục bộ sang Hạ.
   - **Cần đạt** — Kết quả cũ lưu đúng tên và bên thắng. HUD, camera và lệnh mới theo Hạ. Không tự đổi tên thành Kai hoặc Mai.

<a id="task-A05"></a>
## A05 · Tách mô phỏng khỏi hiển thị

<a id="tc-A05-01"></a>
### A05-01 · Phát lại 10 pha trong trình duyệt và Node

**P0** · Tích hợp

**Chuẩn bị** — Bản ghi gồm seed 314159, phiên bản cấu hình, trạng thái gốc và lệnh theo tick của 10 pha đủ giao, trả, chạm lưới và tính điểm.

1. Phát bản ghi với bước 1/120 giây trong trình duyệt và tiến trình không DOM hoặc WebGL.
   - **Cần đạt** — Cả hai chạy đủ 10 pha không cần bộ dựng hình trong Node. Ghi lại tick, người giao, cú đánh, tọa độ và tỷ số.
2. So các mốc chạm và điểm cuối của từng pha.
   - **Cần đạt** — Chuỗi người giao, loại cú, người thắng và điểm giống hệt. Sai lệch vị trí từng trục tại cùng tick ≤ 0,001 m theo ngưỡng thử.

<a id="tc-A05-02"></a>
### A05-02 · Cùng quỹ đạo ở 30, 60 và 144 FPS

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Gameplay.test.ts)

**Chuẩn bị** — Bước cố định 120 Hz, tốc độ thời gian 1. Cầu tại x=0, y=2, z=0,5 m, vận tốc (0,0,−20) m/s, không có người chắn.

1. Tiến đồng hồ đúng 2 giây tại mỗi tần số, ghi số tick và sự kiện cầu rơi.
   - **Cần đạt** — Mỗi lượt có 240 tick, đúng một lần rơi ở phía xa. Không có lần phóng thứ hai.
2. So điểm rơi, tick xảy ra và bên chạm cuối.
   - **Cần đạt** — Ba lần trùng tick, cùng bên gần đánh cuối và sai lệch tọa độ nhỏ hơn 0,001 m.

<a id="tc-A05-03"></a>
### A05-03 · Đầu vào PC và bot đi qua cùng mô phỏng

**P1** · Tích hợp

**Chuẩn bị** — Cố định tư thế, thể lực, hạt giống và vị trí cầu, ghi một PlayerIntent hợp lệ và một lần vung ngoài tầm.

1. Đưa cùng lệnh vào từ bộ chuyển đổi bàn phím và bot khi các tùy chọn hỗ trợ giống nhau.
   - **Cần đạt** — Cùng kiểu cú và tick chạm, cùng trạng thái thể lực và vận tốc ra trong sai số 0,001 m/s.
2. Phát lệnh ngoài tầm, tắt toàn bộ hiệu ứng và lặp lại.
   - **Cần đạt** — Cả hai trượt. Đổi phần hiển thị không thay đổi va chạm hay điểm số.

<a id="task-A06"></a>
## A06 · Kiểm thử hồi quy V1

<a id="tc-A06-01"></a>
### A06-01 · Từ menu đến kết quả và đấu lại

**P0** · Đầu cuối

**Chuẩn bị** — Tạo sáu tổ hợp Dễ/Vừa/Khó × 11/21. Ghi phiên bản và trình duyệt.

1. Vào từng trận từ menu, giao, trả, chơi hết trận và đối chiếu điểm từng pha.
   - **Cần đạt** — Đúng mức khó, đúng thể thức. Kết quả và tỷ số cuối khớp nhật ký pha, không còn điều khiển trên màn kết quả.
2. Đấu lại rồi về menu, đổi cấu hình.
   - **Cần đạt** — Tỷ số, thống kê và thể lực về đầu trận. Không thừa nhân vật hay sự kiện của lượt trước. Chọn mới có hiệu lực.

<a id="tc-A06-02"></a>
### A06-02 · Chuyển 5 bài, bắn tay, tự động và đặt lại

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Practice.test.ts)

**Chuẩn bị** — Mở tập luyện, chu kỳ bắn 3 giây, bật tự động. Dùng phím 1 đến 5 theo thứ tự menu.

1. Chuyển Đập, Phòng thủ, Bỏ nhỏ. Ở mỗi bài chờ 2,9 giây rồi 0,1 giây, sau đó bấm T.
   - **Cần đạt** — Không bắn trước hạn. Đúng hạn bắn một lần rồi T thêm một lần. Loại cầu lần lượt lift, smash/drive, short.
2. Chuyển sang Giao cầu rồi Tự do. Chờ 4 giây và thử T ở mỗi bài.
   - **Cần đạt** — Không tự bắn ở hai bài. T không bắn trong Giao cầu, Tự do cho phép bắn tay.
3. Quay về Đập, tắt tự động bằng B, nhấn R, chờ 4 giây rồi bật B và chờ đủ chu kỳ.
   - **Cần đạt** — R xóa số liệu. Không có cầu khi tắt, sau khi bật bắn đúng một lần mỗi chu kỳ.

<a id="tc-A06-03"></a>
### A06-03 · Đối chiếu tư thế và tài liệu sau thay đổi

**P1** · Thủ công

**Chuẩn bị** — Ảnh mốc A01, cùng camera, model, ánh sáng và tỷ lệ. Có danh sách phím hiện tại.

1. Chụp đứng, chạy tới, lùi, ngang trái, ngang phải, nhoài và giữa 4 động tác giao, tạt, đập, đỡ.
   - **Cần đạt** — Đủ 10 ảnh so sánh. Chân không xuyên sàn, cán vợt trong lòng bàn tay, không có khớp gãy hoặc tay xoắn ngoài tư thế mẫu.
2. Đối chiếu README, design/game-brief.md và màn Điều khiển với model chạy thật, phím E, Space + E, Q và 5 bài.
   - **Cần đạt** — Không mô tả sai model, phím hoặc tình trạng tính năng. Ghi rõ phần đã kiểm thử và phần đang lên kế hoạch.

<a id="tc-A06-04"></a>
### A06-04 · Thống kê tập chỉ nhận sự kiện của người tập

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Practice.test.ts)

**Chuẩn bị** — Tạo TrainingManager mới, bật active. Mục tiêu đầu tiên x=−1,8, z=−5,85 m.

1. Đưa vào một cú đập của người tập 40 m/s lệch −20 ms, một cú của máy 55 m/s, một lần trượt của người tập và một lần người tập đánh trúng đích.
   - **Cần đạt** — HUD nhận 1 chạm, 1 trượt, 1 đích, kỷ lục 144 km/h và lệch trung bình 20 ms.
2. Tắt active, phát lại chuỗi, bật lại và nhấn R.
   - **Cần đạt** — Trong lúc tắt mọi giá trị giữ nguyên. Sau R tất cả trở về 0, không thay đổi ảnh chụp dữ liệu cũ.

<a id="task-B01"></a>
## B01 · Thiết kế luồng sảnh

<a id="tc-B01-01"></a>
### B01-01 · Vào trận mặc định trong ba thao tác

**P0** · Thủ công

**Chuẩn bị** — Mở nguyên mẫu sảnh ở hồ sơ khách mới, không có hướng dẫn che màn hình. Thử PC 1366×768 và điện thoại ngang.

1. Từ sảnh, chọn Chơi ngay và đi theo lựa chọn mặc định. Đếm mỗi lần bấm hoặc chạm đến khi bắt đầu tải.
   - **Cần đạt** — Tối đa ba thao tác, không cần nhập thông tin tài khoản hay cấu hình thủ công.
2. Xem màn hình tải và vào sân.
   - **Cần đạt** — Đúng chế độ đơn với một bot, mức khó và số điểm trùng cấu hình mặc định hiển thị.

<a id="tc-B01-02"></a>
### B01-02 · Kiểm tra các lối vào chính ở hai kích thước màn hình

**P1** · Thủ công

**Chuẩn bị** — Mở nguyên mẫu sảnh ở 1920×1080 rồi 844×390, phóng trang 100%.

1. Mở lần lượt Học viện, Nhân vật, Trang bị, Cài đặt rồi quay lại.
   - **Cần đạt** — Từng mục đến đúng màn hình. Không cần cuộn ngang, các nút quay lại và Chơi ngay không che nhau.
2. Mở rồi đóng các ngăn hồ sơ, bạn bè và tin nhắn nếu xuất hiện.
   - **Cần đạt** — Ngăn đóng được, sảnh nhận lại thao tác, không có lớp phủ vô hình bắt chạm. Mục chưa mở được ẩn hoặc ghi rõ.

<a id="tc-B01-03"></a>
### B01-03 · Giữ cấu hình khi quay lại từ bước tóm tắt

**P1** · Đầu cuối

**Chuẩn bị** — Đang ở sảnh, có đủ ba sân.

1. Chọn đấu máy, Khó, 11 điểm, Training Center và tiến đến tóm tắt.
   - **Cần đạt** — Hiển thị chính xác cả bốn lựa chọn.
2. Quay lại bước chọn sân, về sảnh rồi mở lại cấu hình.
   - **Cần đạt** — Các lựa chọn vừa đặt vẫn được chọn, nút tiếp tục không ngầm chuyển về 21 điểm.

<a id="task-B02"></a>
## B02 · Hồ sơ khách và dữ liệu cục bộ

<a id="tc-B02-01"></a>
### B02-01 · Lưu toàn bộ hồ sơ khách qua lần khởi động mới

**P0** · Tích hợp

**Chuẩn bị** — Tạo hồ sơ An trên trình duyệt cho phép lưu cục bộ. Có Bona, bộ đồ B và sân Jerry Outdoor.

1. Chọn avatar Bona, nhân vật Bona, bộ B, Jerry Outdoor, âm lượng 40%. Hoàn thành bài 1 với 8/10 và trận thắng 11–7.
   - **Cần đạt** — Hồ sơ hiển thị đúng lựa chọn, 2 sao ở bài 1 và kết quả 11–7.
2. Đóng toàn bộ tab của game, mở lại cùng địa chỉ và chọn An.
   - **Cần đạt** — Cả tên, avatar, nhân vật, bộ đồ, sân, âm lượng, số sao và một bản ghi 11–7 được giữ nguyên.

<a id="tc-B02-02"></a>
### B02-02 · Nâng cấp cài đặt bản cũ đúng một lần

**P0** · Tích hợp

**Chuẩn bị** — Kho lưu trữ chỉ có badminton.settings với sensitivity 0.003, invertY true, volume 0.4 và showLanding false.

1. Khởi động phiên bản mới, mở cài đặt.
   - **Cần đạt** — Giữ đúng bốn giá trị cũ. Các trường mới có mặc định hợp lệ, bản lưu mới ghi phiên bản dữ liệu.
2. Chỉnh âm lượng thành 60%, lưu rồi tải lại hai lần.
   - **Cần đạt** — Âm lượng vẫn 60%, các tùy chọn khác giữ nguyên, không sinh thêm hồ sơ hoặc khôi phục lại 40%.

<a id="tc-B02-03"></a>
### B02-03 · Khôi phục khi một bản lưu hỏng

**P0** · Tích hợp

**Chuẩn bị** — Hai hồ sơ A và B. B có 3 sao bài 1. Dùng bản sao dữ liệu thử với phần JSON của A bị cắt giữa chừng.

1. Mở hồ sơ A.
   - **Cần đạt** — Có cảnh báo dễ hiểu, có thể tiếp tục từ cấu hình mặc định, không kẹt ở màn tải.
2. Vào tập bằng A rồi chuyển sang B.
   - **Cần đạt** — A dùng được bài đầu. B vẫn giữ 3 sao, không bị xóa do khôi phục A.

<a id="tc-B02-04"></a>
### B02-04 · Chơi khách khi trình duyệt chặn lưu cục bộ

**P1** · Tích hợp

**Chuẩn bị** — Chạy hai lần với kho thử lần lượt từ chối đọc và từ chối ghi do hết dung lượng.

1. Mở game, thay tên và chỉnh âm lượng.
   - **Cần đạt** — Game dùng được giá trị trong phiên, báo khi không thể lưu lâu dài và không báo lưu thành công sai.
2. Vào đấu bot, về sảnh rồi xem cài đặt.
   - **Cần đạt** — Vào sân được, tùy chỉnh trong phiên vẫn còn, không có lỗi chưa xử lý.

<a id="tc-B02-05"></a>
### B02-05 · Cô lập dữ liệu của hai người dùng chung thiết bị

**P0** · Đầu cuối

**Chuẩn bị** — Tạo khách A và B cùng trình duyệt, chưa có tiến độ.

1. Cho A chọn Kai, hoàn thành bài 1 được 3 sao rồi chuyển B.
   - **Cần đạt** — B chưa có sao, bài 2 chưa mở qua tiến độ A.
2. Cho B chọn Jerry, chơi trận 11 điểm rồi đổi A và tải lại.
   - **Cần đạt** — A vẫn là Kai có 3 sao và không ghi trận của B. Chuyển lại B vẫn là Jerry.

<a id="task-B03"></a>
## B03 · Dựng sảnh 3D và luồng vào trận

<a id="tc-B03-01"></a>
### B03-01 · Tương tác với nhân vật 3D ở sảnh

**P1** · Thủ công

**Chuẩn bị** — Có Kai và Mai, sảnh tải xong. Thử với chuột và màn hình cảm ứng.

1. Quan sát logo, thẻ tên và nhân vật trong 5 giây rồi kéo ngang trên mẫu.
   - **Cần đạt** — Logo Jerry Badminton đọc được, nhân vật có chuyển động chờ, chỉ mẫu xoay theo thao tác kéo.
2. Đổi Kai sang Mai, kéo rồi thả bên ngoài vùng hiển thị.
   - **Cần đạt** — Thẻ tên và ảnh khớp Mai. Nhấc tay dừng điều khiển xoay, thao tác kế tiếp trên nút khác hoạt động.

<a id="tc-B03-02"></a>
### B03-02 · Vào trận và đấu lại qua ba phương thức chọn menu

**P0** · Đầu cuối

**Chuẩn bị** — Lặp lại bằng chuột, bàn phím và chạm. Cấu hình Mai gặp bot Khó, đánh đơn 11 điểm tại Professional Arena.

1. Chọn cấu hình, xác nhận và vào trận. Chơi hoặc dùng kịch bản hợp lệ kết thúc 11–9.
   - **Cần đạt** — Trước khi xác nhận, thẻ tên và bảng chọn ở sảnh hiện đúng Mai, đối thủ, Khó, 11 điểm và Professional Arena. Trận mở đúng các lựa chọn đó. Kết quả ghi Mai, đúng hai phía và tỷ số 11–9.
2. Chọn Đấu lại, kiểm tra rồi quay về sảnh.
   - **Cần đạt** — Bắt đầu từ 0–0 trên cùng sân, cùng chọn người, điểm và độ khó. Sảnh nhận thao tác sau khi thoát.

<a id="tc-B03-03"></a>
### B03-03 · Hủy tải và bỏ qua phản hồi về muộn

**P0** · Đầu cuối

**Chuẩn bị** — Sân dựng sẵn trong gói game nên không có bước tải. Công cụ thử giữ phản hồi mẫu 3D của Bona ít nhất 5 giây, tới khi trận mới đã mở.

1. Chọn Bona và Training Center, vào trận, bấm Về menu khi mẫu chưa tải xong. Đổi sang nhân vật đã tải rồi mở trận ở Jerry Outdoor.
   - **Cần đạt** — Sảnh mở lại, chỉ một trận Jerry Outdoor bắt đầu.
2. Trả mẫu Bona sau khi đã vào trận mới.
   - **Cần đạt** — Sân vẫn là Jerry Outdoor, hai nhân vật không đổi, không bật thêm HUD, âm thanh hoặc trận nền.

<a id="tc-B03-04"></a>
### B03-04 · Ngăn vào chế độ chưa mở hoặc tạo trùng trận

**P1** · Đầu cuối

**Chuẩn bị** — Bản Alpha chỉ bật đấu máy đơn và tập luyện, có bộ đếm phiên trận.

1. Dùng phím và chạm thử các mục đôi, online, rank nếu hiện.
   - **Cần đạt** — Mục khóa có lời giải thích và không khởi tạo trận hay yêu cầu ghép.
2. Bấm nhanh hai lần xác nhận đấu máy.
   - **Cần đạt** — Chỉ tạo một phiên, một HUD và một cặp người chơi.

<a id="task-B04"></a>
## B04 · Chuẩn hóa Kai hiện tại

<a id="tc-B04-01"></a>
### B04-01 · Tái tạo Kai từ đúng nguồn hình mẫu

**P0** · Tích hợp

**Chuẩn bị** — Có ảnh chuẩn Kai đang dùng athlete.glb và tệp kai.glb để đối chiếu. Môi trường xuất mới có tài liệu và nguồn đi kèm.

1. Xuất lại model theo quy trình lưu trong dự án và nạp bằng CharacterLoader.
   - **Cần đạt** — Model nạp được, đủ xương và điểm gắn đồ, đúng vật liệu và tỷ lệ đã ghi của Kai chuẩn.
2. Chụp trước, bên, sau ở camera và ánh sáng chuẩn rồi đối chiếu.
   - **Cần đạt** — Các góc khớp ảnh Kai đã duyệt. Không thay mẫu vì tên tệp trùng tên nhân vật.

<a id="tc-B04-02"></a>
### B04-02 · Tay cầm vợt và chân Kai ở 10 tư thế

**P0** · Thủ công

**Chuẩn bị** — Dùng lưới tham chiếu sàn và hiển thị điểm gắn tay. Chụp cùng góc bên và phía sau.

1. Dừng tại pha trụ của đứng chờ, đi, chạy, lùi, bước ngang và nhoài.
   - **Cần đạt** — Chân trụ tiếp xúc sàn, không lơ lửng hoặc xuyên sàn. Cán vợt nằm trong tay ở cả sáu ảnh.
2. Dừng tại điểm chạm của giao, phông, bỏ nhỏ và nhảy đập, sau đó xem tiếp đất.
   - **Cần đạt** — Cả bốn ảnh giữ cán đúng tay. Nhảy đập được rời sàn, khi tiếp đất chân không ngập hoặc trượt khỏi điểm đặt.

<a id="tc-B04-03"></a>
### B04-03 · Hai bản sao rig hoạt động độc lập

**P1** · Tích hợp

**Chuẩn bị** — Nạp hai bản Kai cùng nguồn mẫu, gán áo hai màu đội và cùng tư thế đứng.

1. Thay góc vai, khuỷu và cổ tay của Kai bên gần.
   - **Cần đạt** — Cán đi theo cổ tay bên gần. Điểm khớp, màu áo và tư thế bên xa không đổi.
2. Chạy CharacterAsset.test.ts rồi nạp lại hai bên với màu đảo ngược.
   - **Cần đạt** — Kiểm tra khớp và màu đội đạt, màu mới chỉ gắn đúng bản sao và không đổi mẫu gốc.

<a id="task-B05"></a>
## B05 · Hoàn thành 4 nhân vật

<a id="tc-B05-01"></a>
### B05-01 · Nhận diện đủ bốn nhân vật trong trận

**P1** · Thủ công

**Chuẩn bị** — Có ảnh đại diện đã duyệt của Jerry, Bona, Kai, Mai. Dùng cùng sân và cùng kiểu áo.

1. Chụp bốn nhân vật ở góc camera thi đấu, ẩn tên, trộn ảnh rồi đối chiếu với chân dung.
   - **Cần đạt** — Ghép đúng cả bốn qua tóc, mặt và ngoại hình. Avatar trong sảnh trùng nhân vật hiển thị.
2. Phát dáng chờ và ăn mừng cho từng người, kiểm tra hồ sơ nguồn model.
   - **Cần đạt** — Mỗi nhân vật có hoạt ảnh không mất tóc, mặt hoặc trang phục, có nguồn và phiên bản tương ứng.

<a id="tc-B05-02"></a>
### B05-02 · Đổi ngoại hình giữ nguyên kết quả mô phỏng

**P0** · Tích hợp

**Chuẩn bị** — Kịch bản cố định RNG, vị trí, vận tốc cầu, đầu vào và thời điểm đánh. Có một cú trúng sát mép vợt và một cú hụt.

1. Ghi tick tiếp xúc, loại cú, tốc độ, điểm rơi, bên ghi điểm của Kai cho cả hai lượt.
   - **Cần đạt** — Lượt đầu chạm đúng một lần, lượt sau hụt. Có dữ liệu chuẩn cho từng lượt.
2. Chạy cùng kịch bản với Jerry, Bona, Mai, giữ cùng trang bị.
   - **Cần đạt** — Từng lượt trùng tick, loại cú, trạng thái trúng/hụt và bên thắng. Tốc độ, tọa độ trùng trong sai số mô phỏng đã chốt.

<a id="tc-B05-03"></a>
### B05-03 · Cùng một nhân vật ở hai đội

**P0** · Đầu cuối

**Chuẩn bị** — Đặt người chơi và bot cùng chọn Bona, cùng bộ đồ A.

1. Vào trận và giao cầu rồi trả qua lại.
   - **Cần đạt** — Có hai bản Bona với dấu hiệu phân đội rõ. Vị trí và tư thế mỗi bên độc lập.
2. Để mỗi bên thắng một pha rồi so HUD với người chạm cuối.
   - **Cần đạt** — Đúng 1–1, mỗi điểm gắn đúng ghế, camera giữ người điều khiển.

<a id="task-B06"></a>
## B06 · Kho đồ và mặc thử

<a id="tc-B06-01"></a>
### B06-01 · Thay riêng từng ô trang bị trên Kai

**P0** · Đầu cuối

**Chuẩn bị** — Kai sở hữu hai lựa chọn A, B ở mỗi ô vợt, giày, quần, áo. Mặc toàn bộ A.

1. Lần lượt đổi một ô từ A sang B, áp dụng, kiểm tra mẫu rồi chuyển ô kế tiếp.
   - **Cần đạt** — Sau mỗi lần chỉ ô được đổi thay đổi. Ô đã chọn giữ B, ô chưa động tới vẫn A.
2. Lưu toàn bộ B thành bộ riêng, tải lại rồi chọn lại giữa hai bộ.
   - **Cần đạt** — Cả hai bộ khôi phục đủ bốn ô và hình hiển thị khớp danh mục.

<a id="tc-B06-02"></a>
### B06-02 · Hủy mặc thử và chặn lưu vật phẩm chưa sở hữu

**P1** · Đầu cuối

**Chuẩn bị** — Kai đang dùng bộ A và có áo B. Danh mục có một vợt được phép thử nhưng chưa sở hữu.

1. Thử áo B và vợt chưa sở hữu, xoay mẫu rồi thử lưu vợt.
   - **Cần đạt** — Xem được ngoại hình, không ghi vợt vào bộ đang sở hữu hoặc báo đã trang bị.
2. Hoàn tác, đóng kho đồ rồi vào trận.
   - **Cần đạt** — Mẫu và nhân vật thi đấu mặc nguyên bộ A.

<a id="tc-B06-03"></a>
### B06-03 · Khôi phục khi trang bị bị gỡ khỏi danh mục

**P1** · Tích hợp

**Chuẩn bị** — Bản lưu của Kai có mã giày đã bị loại, vợt, áo và quần B còn hợp lệ.

1. Nạp bản lưu và mở kho.
   - **Cần đạt** — Giày hiển thị mẫu mặc định, ba ô còn lại vẫn B và kho mở bình thường.
2. Vào sân, chạy, đổi giày hợp lệ và lưu lại.
   - **Cần đạt** — Không mất bàn chân, không lỗi tải. Giày hợp lệ được giữ sau khi mở lại.

<a id="tc-B06-04"></a>
### B06-04 · Đổi kích thước vợt hiển thị không tăng tầm đánh

**P0** · Tích hợp

**Chuẩn bị** — Hai vợt có mặt hiển thị khác nhau. Kịch bản cầu vừa ngoài vùng chạm vật lý và kịch bản đập chuẩn, cùng RNG.

1. Chạy kịch bản sát ngoài bằng cả hai vợt.
   - **Cần đạt** — Cả hai cùng hụt, không phát sự kiện đánh trúng.
2. Lặp cú đập chuẩn cùng lực và cùng tick với hai vợt.
   - **Cần đạt** — Cùng tick tiếp xúc, tốc độ, điểm rơi và hao thể lực trong sai số mô phỏng đã chốt.

<a id="task-B07"></a>
## B07 · Hệ thống chọn sân và ba sân Alpha

<a id="tc-B07-01"></a>
### B07-01 · Nhận diện ba sân và bảng điểm

**P1** · Thủ công

**Chuẩn bị** — Có đủ Jerry Outdoor, Training Center và Professional Arena trong danh mục.

1. Mở từng sân theo thứ tự và so với ảnh chọn sân.
   - **Cần đạt** — Jerry Outdoor có bối cảnh công viên, Training Center là nhà tập, Professional Arena có khán đài và ánh sáng thi đấu. Tên và ảnh không tráo.
2. Ghi hai điểm khác bên ở mỗi sân và quan sát lưới, mặt sân, bảng điểm.
   - **Cần đạt** — Lưới và đường kẻ đúng vị trí, HUD ghi 1–1 và mọi bảng điểm trong cảnh khớp HUD.

<a id="tc-B07-02"></a>
### B07-02 · Phán quyết không phụ thuộc cảnh nền

**P0** · Tích hợp

**Chuẩn bị** — Dùng đánh đơn, tọa độ mét, cầu rơi phía xa z = −4. Mỗi kịch bản bắt đầu ở pha đánh qua lại.

1. Trên cả ba sân, đặt điểm rơi x = 2,59 rồi 2,70 trong hai pha riêng.
   - **Cần đạt** — Điểm trên biên được tính trong, điểm 2,70 tính ngoài, bên được điểm tương ứng giống nhau trên ba sân.
2. Chạy lại cùng cú thấp va lưới rồi rơi bên người đánh.
   - **Cần đạt** — Cùng va chạm lưới, kết thúc pha và cộng một điểm cho bên đối diện trên cả ba sân.

<a id="tc-B07-03"></a>
### B07-03 · Giải phóng tài nguyên khi chuyển sân 10 lần

**P1** · Hiệu năng

**Chuẩn bị** — Nạp trước ba sân, ghi số lưới, nguồn sáng, bảng điểm, đối tượng và bộ nhớ GPU khi từng sân đứng yên.

1. Từ Jerry Outdoor chuyển vòng Training Center → Professional Arena → Jerry Outdoor cho đủ 10 lần đổi. Đợi tải xong mỗi lần.
   - **Cần đạt** — Số lưới, bảng điểm và đèn bằng mốc của sân đến, không hiển thị thành phần của sân cũ.
2. So từng lần trở lại cùng sân sau khi giải phóng tài nguyên.
   - **Cần đạt** — Không tích lũy bản sao cảnh, listener hoặc tài nguyên theo số lần đổi. Có số đo trước và sau cho mỗi sân.

<a id="task-B08"></a>
## B08 · Nghiệm thu bản desktop

<a id="tc-B08-01"></a>
### B08-01 · Chạy đủ 12 cặp nhân vật và sân trên desktop

**P0** · Thủ công

**Chuẩn bị** — Lập bảng Jerry, Bona, Kai, Mai × Jerry Outdoor, Training Center, Professional Arena. Xen kẽ bộ đồ A và B theo hàng và cột. Dùng Chrome và Edge.

1. Với từng ô, chọn người, đồ và sân. Giao, đánh trả, chạy sát biên và đập nhảy. Lưu ảnh có mã tổ hợp.
   - **Cần đạt** — Cả 12 ô vào đúng sân, đúng mẫu và trang bị, không xuyên tường, không mất vật liệu hay che cầu ở góc nhìn chuẩn.
2. Kết thúc từng trận bằng kịch bản ghi điểm rồi bấm Đấu lại.
   - **Cần đạt** — 12/12 lần về 0–0, giữ nguyên cấu hình và phân biệt được màu hai bên.

<a id="tc-B08-02"></a>
### B08-02 · Phục hồi tải thiếu model nhân vật hoặc sân

**P0** · Đầu cuối

**Chuẩn bị** — Lặp riêng với tài nguyên bắt buộc của Bona và của Professional Arena trên bộ nạp thử. Xóa cache thử và trả lỗi không tìm thấy ở lần đầu.

1. Bắt đầu trận khi tài nguyên đã chọn không tải được.
   - **Cần đạt** — Hiện lỗi và đường thử lại hoặc quay về sảnh, không bắt đầu tính điểm khi sân hay người còn thiếu.
2. Khôi phục tài nguyên rồi chọn Thử lại. Lặp ca lỗi và chọn quay về sảnh.
   - **Cần đạt** — Chỉ một trận hợp lệ bắt đầu sau khi thử lại. Lối quay về sảnh cho phép đổi cấu hình.

<a id="tc-B08-03"></a>
### B08-03 · Không mất bộ đã lưu khi đổi nhân vật

**P1** · Đầu cuối

**Chuẩn bị** — Kai có bộ A đã lưu, Mai dùng bộ B, cả hai có quyền dùng các món này.

1. Đổi Kai sang Mai và áp dụng bộ B rồi chơi một pha.
   - **Cần đạt** — Mai vào sân đúng bộ B, bộ A vẫn còn trong kho.
2. Về sảnh, đổi lại Kai, chọn bộ A rồi đấu lại.
   - **Cần đạt** — Hiện đúng bốn món của bộ A. Bộ B vẫn chọn được, không có phụ kiện của Mai gắn nhầm.

<a id="task-C01"></a>
## C01 · Thử điều khiển cảm ứng sớm

<a id="tc-C01-01"></a>
### C01-01 · Joystick chỉ đi bộ và ngắm đa điểm

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/MobileControls.test.ts)

**Chuẩn bị** — Thiết bị cảm ứng, có bộ ghi PlayerIntent. Trên cảm ứng không có chạy nhanh (chủ dự án quyết định 2026-12-23 sau khi thử điện thoại thật).

1. Chạm ngón 1 ở joystick rồi kéo nửa hành trình và kéo hết cỡ. Dùng ngón 2 đổi hướng ngắm.
   - **Cần đạt** — Cả hai mức đều không phát lệnh chạy nhanh, kéo xa hơn đi nhanh hơn tới tốc độ đi bộ, hướng di chuyển không đổi khi xoay tâm ngắm. Không cần khóa chuột.
2. Nhấc ngón 2, giữ ngón 1 thêm một giây rồi thả.
   - **Cần đạt** — Tiếp tục di chuyển khi chỉ thả ngắm. Sau khi thả joystick, vector về 0 và không còn lệnh chạy.

<a id="tc-C01-02"></a>
### C01-02 · Giao ngắn và dài bằng hai phương án ngắm

**P0** · Thủ công

**Chuẩn bị** — Chạy trên Android Chrome và iPhone Safari thật, thử từng phương án ngắm A và B trong bài giao. Không nối bàn phím hay chuột.

1. Chọn mục tiêu gần trong ô chéo rồi chạm giao, lặp với phía giao còn lại.
   - **Cần đạt** — Mỗi bên có thể giao ngắn vào ô chéo mà không cuộn trang hoặc yêu cầu khóa chuột.
2. Chọn mục tiêu sâu và giao dài ở hai phía. Ghi số lần chỉnh tâm và số lần giao đúng cho từng phương án.
   - **Cần đạt** — Thực hiện được giao dài đúng ô. Lưu kết quả riêng từng thiết bị và phương án, phân biệt được ngắn và dài.

<a id="tc-C01-03"></a>
### C01-03 · Giữ lực rồi nhảy đập khi đang chạy

**P0** · Thủ công

**Chuẩn bị** — Bài đập cầu có máy bắn cao, thể lực đầy, màn hình ngang. Thử cả Android và iPhone.

1. Chạy vào điểm đón, giữ nút đánh và kích hoạt nhảy trước khi cầu tới.
   - **Cần đạt** — Nhân vật di chuyển, tích lực và rời sàn, lệnh không mất khi thêm ngón.
2. Nhả nút khi cầu ở tầm đập trên không rồi thả mọi ngón.
   - **Cần đạt** — Xuất hiện đúng một cú nhảy đập, kết thúc tích lực và trở về trạng thái không di chuyển sau khi hạ đất.

<a id="tc-C01-04"></a>
### C01-04 · Đỡ thấp và cứu cầu ngoài tầm đứng

**P0** · Thủ công

**Chuẩn bị** — Cấp lần lượt cầu thấp trong tầm và cầu lệch ngoài tầm đứng nhưng trong tầm nhoài, thể lực đầy.

1. Chạm đỡ đúng nhịp ở lượt đầu.
   - **Cần đạt** — Cầu được đánh từ dưới lên, trả qua lưới, không kích hoạt đập.
2. Chạm cứu cầu đúng hướng ở lượt thứ hai rồi chờ hồi phục.
   - **Cần đạt** — Nhân vật nhoài để tiếp xúc trước khi cầu chạm đất, thể lực trừ một lần và điều khiển lại được sau hồi phục.

<a id="tc-C01-05"></a>
### C01-05 · So lệnh bỏ nhỏ trên mobile và PC

**P1** · Tích hợp

**Chuẩn bị** — Hai phiên dùng cùng bản ghi cầu bổng và tâm ngắm gần lưới, cùng nhân vật, cùng mức hỗ trợ và tick.

1. Ghi ý định và cú bỏ nhỏ bằng chuột trong phiên PC.
   - **Cần đạt** — Kết quả chuẩn là bỏ nhỏ, có vị trí ngắm và tick đánh tham chiếu.
2. Lặp lại bằng thao tác cảm ứng tương ứng tại cùng tick.
   - **Cần đạt** — Ý định đánh tương đương đầu vào PC, đúng loại cú và vùng rơi. Không phát thêm lệnh từ sự kiện chuột giả lập.

<a id="task-C02"></a>
## C02 · Hoàn thiện HUD và thao tác mobile

<a id="tc-C02-01"></a>
### C02-01 · Hủy một ngón không làm kẹt giữ lực

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/MobileControls.test.ts)

**Chuẩn bị** — Giữ joystick bằng ngón 1 và tích lực bằng ngón 2. Ghi các lệnh đánh.

1. Phát pointercancel cho ngón 2, sau đó phát sự kiện nhấc muộn cho cùng mã.
   - **Cần đạt** — Hủy tích lực, không tự đánh khi có sự kiện nhấc muộn. Joystick vẫn hoạt động.
2. Thả ngón 1, chạm và nhả nút đánh bằng mã ngón mới.
   - **Cần đạt** — Chuyển động về 0, chỉ phát một lệnh đánh cho lần chạm mới.

<a id="tc-C02-02"></a>
### C02-02 · Đổi hướng, về nền và trở lại trong lúc đánh

**P0** · Thủ công · [Kiểm tra tự động liên quan](../tests/acceptance/MobileControls.test.ts)

**Chuẩn bị** — Điện thoại có vùng khuyết, đang chơi bot ngang. Thử hai chiều ngang, màn dọc và chuyển ứng dụng.

1. Giữ chạy và tích lực rồi xoay dọc, sau đó xoay ngang ngược chiều.
   - **Cần đạt** — Nút và HUD nằm ngoài vùng khuyết, nếu cần xoay ngang có hướng dẫn. Không còn lệnh chạm cũ.
2. Lặp khi giữ lực, chuyển ứng dụng rồi quay lại và tiếp tục.
   - **Cần đạt** — Không tự vung hay chạy liên tục. Sau tiếp tục, một chạm mới điều khiển được.

<a id="tc-C02-03"></a>
### C02-03 · Lưu bố trí tay trái, kích thước và độ nhạy

**P1** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/MobileControls.test.ts)

**Chuẩn bị** — Hồ sơ mới dùng tay phải. Có trang chỉnh điều khiển và bài tập ngắm.

1. Đổi tay thuận, di chuyển nút đánh, tăng kích thước, chỉnh độ nhạy từ thấp lên cao rồi thử cùng độ dài vuốt.
   - **Cần đạt** — Nút hiện đúng phía, vùng bấm trùng phần nhìn thấy, không che điểm số. Mức cao dịch chuyển tâm nhiều hơn.
2. Bật hỗ trợ tập, lưu và tải lại. Vào tập rồi trở về cài đặt và khôi phục mặc định.
   - **Cần đạt** — Các giá trị đã chọn được giữ và áp dụng trong buổi tập. Khôi phục trả về bố trí và mức mặc định.

<a id="tc-C02-04"></a>
### C02-04 · Hoàn tất trận và điều khiển năm bài nhanh chỉ bằng chạm

**P0** · Thủ công · [Kiểm tra tự động liên quan](../tests/acceptance/MobileControls.test.ts)

**Chuẩn bị** — Android và iPhone không có bàn phím. Chọn trận bot 11 điểm.

1. Giao, chơi tới kết quả hợp lệ rồi trở về sảnh bằng cảm ứng.
   - **Cần đạt** — Không thao tác nào đòi chuột hoặc phím. Có màn hình tỷ số cuối và nút về sảnh.
2. Mở từng bài Đập, Phòng thủ, Bỏ nhỏ, Giao, Tự do. Tắt tự bắn, bắn tay, bật lại và đặt lại ở bài Đập.
   - **Cần đạt** — Chuyển đủ năm bài. Khi tắt không tự cấp cầu, bắn tay cấp đúng một quả, bật lại tiếp tục cấp, đặt lại đưa thống kê về 0.

<a id="tc-C02-05"></a>
### C02-05 · Bảo toàn bàn phím và chuột sau khi thêm cảm ứng

**P0** · Thủ công · [Kiểm tra tự động liên quan](../tests/acceptance/MobileControls.test.ts)

**Chuẩn bị** — Chrome và Edge trên PC, vào tập luyện và khóa con trỏ.

1. Dùng 1–5 theo thứ tự rồi về 1, dùng B để tắt tự bắn, T để bắn, R để đặt lại.
   - **Cần đạt** — Đổi đúng năm bài theo thứ tự menu, bắn thủ công một quả, số liệu buổi tập về 0.
2. Vào trận, thử WASD, rê chuột, đánh trái/phải, Space, E, Q rồi Esc.
   - **Cần đạt** — Nhận đúng thao tác di chuyển, ngắm, đánh, nhảy, đập, cứu và tạm dừng. Không có nút ảo che HUD trên PC.

<a id="task-C03"></a>
## C03 · Hiệu năng và bản web cài được

<a id="tc-C03-01"></a>
### C03-01 · Đo 10 phút trên sân nặng nhất ở mức thấp

**P0** · Hiệu năng · [Kiểm tra tự động liên quan](../tests/acceptance/GraphicsPresets.test.ts)

**Chuẩn bị** — Android Chrome tầm trung và iPhone Safari thật. Ghi model, hệ điều hành, trình duyệt, pin, nhiệt độ ban đầu và phiên bản game. Chọn đồ họa thấp.

1. Chạy cùng đoạn thi đấu trên từng sân, đo thời gian tải GLB, số lần vẽ, thời gian khung hình và bộ nhớ khi thiết bị cho phép.
   - **Cần đạt** — Có số liệu theo máy và sân, xác định sân có thời gian khung hình p95 cao nhất. Chỉ số không đo được ghi rõ.
2. Trên sân đó ghi 10 phút chơi liên tục sau tải, không chuyển nền. Tính tỷ lệ khung hình dưới 34 ms trên từng máy.
   - **Cần đạt** — Ít nhất 95% khung hình dưới 34 ms trên từng thiết bị. Không văng, mất ngữ cảnh đồ họa hoặc mất HUD.

<a id="tc-C03-02"></a>
### C03-02 · So sánh ba cấu hình và mục tiêu 60 FPS

**P1** · Hiệu năng · [Kiểm tra tự động liên quan](../tests/acceptance/GraphicsPresets.test.ts)

**Chuẩn bị** — Máy hỗ trợ 60 Hz, bản dựng có chỉ số độ phân giải, bóng và khán giả. Dùng cùng trận mẫu và góc nhìn.

1. Lần lượt chọn thấp, vừa và cao, đo mật độ điểm ảnh thực tế và số lần vẽ sau khi ổn định.
   - **Cần đạt** — Mỗi mức áp dụng đúng thông số đã khai báo và không vượt trần mật độ điểm ảnh. Cầu, lưới và đường biên vẫn rõ.
2. Bật 60 FPS và đo 10 phút, sau đó chuyển 30 FPS, phát lại cùng đầu vào.
   - **Cần đạt** — Ghi tỷ lệ khung dưới 17 ms và đánh dấu đạt mục tiêu 60 FPS khi từ 95%. Hai lượt có cùng điểm số, thời gian mô phỏng và số lần chạm.

<a id="tc-C03-03"></a>
### C03-03 · Cài từ web và mở lại sân đã lưu khi mất mạng

**P0** · Thủ công

**Chuẩn bị** — Bản PWA triển khai ở môi trường thử hỗ trợ cài đặt, trên Android Chrome và iPhone Safari. Xóa dữ liệu thử cũ.

1. Mở trang, thêm vào màn hình chính, khởi động từ biểu tượng, tải trước sân tập và trận bot với Kai.
   - **Cần đạt** — Đúng tên và biểu tượng Jerry Badminton. Tài nguyên cần dùng báo sẵn sàng khi tải xong.
2. Đóng ứng dụng, bật chế độ máy bay rồi mở từ biểu tượng. Vào sân đã tải, bắn cầu rồi chơi trận bot đã lưu.
   - **Cần đạt** — Hiện đúng nhân vật và sân, bắn và đánh cầu được, trận bot tính được điểm mà không đòi đăng nhập.

<a id="tc-C03-04"></a>
### C03-04 · Báo thiếu dữ liệu ngoại tuyến và phục hồi

**P1** · Đầu cuối

**Chuẩn bị** — Chỉ tải trước Jerry Outdoor, Professional Arena chưa lưu, thiết bị đang ngoại tuyến.

1. Mở Professional Arena từ sảnh rồi thử quay lại.
   - **Cần đạt** — Có thông báo cần mạng hoặc sân chưa khả dụng, không chờ vô hạn. Jerry Outdoor vẫn dùng được.
2. Khôi phục mạng và tải sân còn thiếu rồi chuyển lại ngoại tuyến.
   - **Cần đạt** — Professional Arena tải thành công và có thể mở lại sau khi tải trước hoàn tất.

<a id="tc-C03-05"></a>
### C03-05 · Không trộn tài nguyên khi phát hành bản mới

**P0** · Tích hợp

**Chuẩn bị** — Bản A đã lưu, có trận đang diễn ra. Bản B thay manifest và GLB. Có nhật ký mã phiên bản tài nguyên.

1. Đưa bản B lên môi trường thử giữa trận, lần đầu làm gián đoạn tải GLB mới.
   - **Cần đạt** — Trận cũ vẫn dùng toàn bộ A, không tải lẫn GLB B, điểm và điều khiển không bị đặt lại.
2. Cho phép hoàn tất tải B, kết thúc trận và mở lại ứng dụng sau khi áp dụng cập nhật.
   - **Cần đạt** — Tất cả tài nguyên thuộc B, bộ đồ và tiến độ hợp lệ còn nguyên, không có màn hình trắng do cache cũ.

<a id="task-C04"></a>
## C04 · Khung bài học và tân thủ

<a id="tc-C04-01"></a>
### C04-01 · Tân thủ học đủ bốn thao tác rồi vào trận

**P0** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyTouchHints.test.ts)

**Chuẩn bị** — Hồ sơ khách lần đầu trên PC và điện thoại, không có tiến độ.

1. Theo hướng dẫn di chuyển, ngắm, giao và trả. Ở mỗi bước thử sai trước rồi làm đúng.
   - **Cần đạt** — Chỉ thao tác đúng mới hoàn thành bước, có chỉ dẫn cho đúng thiết bị, không đòi phím trên điện thoại.
2. Kết thúc hướng dẫn, bấm vào trận đầu và giao cầu.
   - **Cần đạt** — Mở được trận bot, giao hợp lệ và không hiển thị hướng dẫn lặp trên sân.

<a id="tc-C04-02"></a>
### C04-02 · Bỏ qua, xem mẫu và thử lại không tạo thành tích giả

**P1** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyFrame.test.ts)

**Chuẩn bị** — Hồ sơ mới, lần đầu mở hướng dẫn.

1. Bỏ qua hướng dẫn, về sảnh, mở lại từ Học viện và xem mẫu hai lần.
   - **Cần đạt** — Không tự cấp sao hoặc đánh dấu đạt. Xem mẫu không tiêu lượt chính thức.
2. Làm thử sai rồi thử lại và bắt đầu bài chính thức.
   - **Cần đạt** — Gợi ý lỗi được xóa cho lượt mới, bộ đếm bài chính thức bắt đầu từ 0 lượt đã chấm.

<a id="tc-C04-03"></a>
### C04-03 · Một quả chỉ cho một kết quả dù vung nhiều lần

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyFrame.test.ts)

**Chuẩn bị** — Trong bài đập, cấp một quả có mã lượt L1, vùng đích trái, thời hạn đã cấu hình. Ghi sự kiện theo mã lượt.

1. Vung hụt, sau đó chạm hợp lệ trước khi cầu rơi đúng đích, cho sự kiện kết thúc của L1 được gửi hai lần.
   - **Cần đạt** — L1 chỉ được chấm một lần theo cú hợp lệ, tổng lượt đã chấm bằng 1, không cộng thêm lỗi hoặc điểm từ sự kiện lặp.
2. Mở L2, gửi kết quả L1 đến muộn và một cú của bot rồi để L2 hết giờ.
   - **Cần đạt** — L2 chỉ ghi một lượt không đạt do bỏ cầu hoặc hết giờ. Tổng hai lượt, một đúng. Lưu được người, vị trí, thời điểm và loại cú của L1.

<a id="tc-C04-04"></a>
### C04-04 · Phân biệt sớm, muộn và không tiếp xúc

**P1** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyFrame.test.ts)

**Chuẩn bị** — Bộ chấm lưu sai lệch có dấu, quy ước thời điểm đánh trừ thời điểm lý tưởng. Dùng hai lượt có tiếp xúc.

1. Ghi lần lượt độ lệch −80 ms và +80 ms ở hai lượt.
   - **Cần đạt** — Phản hồi sớm rồi muộn, hiển thị độ lệch tuyệt đối trung bình 80 ms.
2. Chạy hai lượt khác, một ngoài tầm và một bỏ qua hoàn toàn.
   - **Cần đạt** — Lý do ngoài tầm và bỏ cầu được phân biệt, không thêm mẫu giả 0 ms vào trung bình cú đã chạm.

<a id="tc-C04-05"></a>
### C04-05 · Kiểm tra mốc sao, mở bài và giới hạn lượt

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyFrame.test.ts)

**Chuẩn bị** — Sử dụng cấu hình Alpha 10 lượt, mốc 6/8/10. Tạo hồ sơ riêng cho từng kết quả.

1. Chấm 10 lượt với số lượt đúng lần lượt 0, 5, 6, 7, 8, 9 và 10.
   - **Cần đạt** — Số sao tương ứng là 0, 0, 1, 1, 2, 2, 3. Bài tiếp theo mở từ 6 lượt đúng.
2. Thử chấm lượt 11 và truy cập tập tự do sau kết quả 0/10.
   - **Cần đạt** — Kết quả đã khóa sau 10 lượt, không vượt 3 sao. Vẫn mở được tập tự do.

<a id="task-C05"></a>
## C05 · Học viện bài 1–6

<a id="tc-C05-01"></a>
### C05-01 · Đổi bài giữa lượt chưa kết thúc

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons.test.ts)

**Chuẩn bị** — Bài 1–6 đã mở. Trong bài 3, cầu vừa được phông nhưng chưa chạm đất.

1. Đổi sang bài 4 ngay khi cầu đang bay rồi gửi sự kiện rơi cũ.
   - **Cần đạt** — Lượt dang dở của bài 3 bị hủy, bài 4 vẫn chưa có lượt nào, mục tiêu mới không dùng vùng đích bài 3.
2. Chơi một lượt hợp lệ bài 4 rồi mở lại bài 3.
   - **Cần đạt** — Bài 4 ghi đúng một lượt khi hoàn thành. Dữ liệu lượt bị hủy không cộng vào kết quả hay sao của bài 3.

<a id="tc-C05-02"></a>
### C05-02 · Bài 01 · Di chuyển và ngắm

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons.test.ts)

**Chuẩn bị** — Mở bài 01, dùng bản ghi riêng cho từng lượt. Vùng đứng bên phải, tâm đích bên trái, hạn T.

1. Đứng trong vòng và ngắm vào đích từ T − 200 ms tới tín hiệu.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 01.
2. Vào vòng đúng lúc nhưng giữ tâm ngoài đích.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi ngắm sai vùng.
3. Đến đúng vòng với tâm hợp lệ lần lượt ở T − 1 tick và T + 1 tick.
   - **Cần đạt** — Lần đầu đạt, lần sau trễ.

<a id="tc-C05-03"></a>
### C05-03 · Bài 02 · Giao ngắn và dài

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons.test.ts)

**Chuẩn bị** — Mở bài 02, dùng bản ghi riêng cho từng lượt. Có 5 lượt giao ngắn, 5 lượt dài, đổi bên. Dùng mốc giữa vùng trước và sau của ô nhận.

1. Giao ngắn vào nửa trước từ phải và giao dài đúng nửa sau từ trái.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 02.
2. Giao đúng độ sâu nhưng rơi vào ô cùng phía thay vì ô chéo.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi sai ô chéo.
3. Ở lượt giao ngắn, giữ cùng loại giao và đặt điểm rơi trước rồi sau mốc giữa 1 cm.
   - **Cần đạt** — Chỉ điểm trước mốc đạt. Điểm sau mốc sai độ sâu.

<a id="tc-C05-04"></a>
### C05-04 · Bài 03 · Phông và nâng

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons.test.ts)

**Chuẩn bị** — Mở bài 03, dùng bản ghi riêng cho từng lượt. Máy bắn luân phiên cao và thấp tới vùng đón, đích cuối sân.

1. Phông từ cầu cao và nâng từ cầu thấp về vùng cuối sân.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 03.
2. Đưa cầu thấp vào đúng vùng bằng cú tạt.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi sai kỹ thuật nâng cầu.
3. Giữ cú phông hợp lệ và đặt điểm rơi trong rồi ngoài mép đích 1 cm, vẫn trong sân.
   - **Cần đạt** — Lần đầu đạt, lần sau sai vùng cuối sân.

<a id="tc-C05-05"></a>
### C05-05 · Bài 04 · Bỏ nhỏ và gài lưới

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons.test.ts)

**Chuẩn bị** — Mở bài 04, dùng bản ghi riêng cho từng lượt. Cấp cầu từ cuối sân và sát lưới với vùng đích trước bên phải.

1. Thực hiện bỏ nhỏ từ sau rồi gài lưới từ trước, đều qua lưới và trúng đích.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 04.
2. Dùng đúng cú bỏ nhỏ nhưng đưa cầu vào lưới và rơi bên mình.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi cầu không qua lưới.
3. Thử gài lưới với điểm rơi cách mép đích 1 cm về phía trong rồi về phía ngoài.
   - **Cần đạt** — Chỉ lượt trong vùng đạt. Lượt còn lại báo sai đích.

<a id="tc-C05-06"></a>
### C05-06 · Bài 05 · Tạt và phản tạt

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons.test.ts)

**Chuẩn bị** — Mở bài 05, dùng bản ghi riêng cho từng lượt. Cấp cầu ngang từ cả hai bên, chỉ định hướng chéo.

1. Tạt chéo và phản tạt chéo vào sân sau hai lần cấp đối xứng.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 05.
2. Tạt thẳng qua lưới khi mục tiêu yêu cầu chéo.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi sai hướng.
3. Tạt đúng hướng và đặt điểm rơi tại biên đơn x = 2,59 m rồi ngoài biên ở x = 2,70 m.
   - **Cần đạt** — Điểm trên vạch đạt, điểm ngoài vạch bị loại.

<a id="tc-C05-07"></a>
### C05-07 · Bài 06 · Đập đứng

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons.test.ts)

**Chuẩn bị** — Mở bài 06, dùng bản ghi riêng cho từng lượt. Cầu cao vừa tầm, mục tiêu nửa phải sân đối phương.

1. Chạm cầu bằng đập đứng khi chân trụ chạm sàn và đưa cầu về nửa phải.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 06.
2. Nhảy đập vào đúng nửa phải thay vì đập đứng.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi sai loại đập.
3. Phát hai cú đập đứng hợp lệ với điểm rơi ở hai bên đường giữa cách đường 1 cm.
   - **Cần đạt** — Chỉ cú đáp nửa phải đạt, cú còn lại báo sai nửa sân.

<a id="task-C06"></a>
## C06 · Học viện bài 7–12

<a id="tc-C06-01"></a>
### C06-01 · Bài 07 · Nhảy đập

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons7to12.test.ts)

**Chuẩn bị** — Mở bài 07, dùng bản ghi riêng cho từng lượt. Cấp cầu cao sâu, đủ thể lực, xác định tick tiếp đất D.

1. Đập khi đang trên không và đưa cầu vào trong sân.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 07.
2. Nhảy rồi vung sau khi tiếp đất, cầu vẫn vào sân.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi chạm cầu khi đã tiếp đất.
3. Trong dữ liệu chấm, cho cú nhảy đập ở D − 1 tick khi còn trên không và D + 1 tick khi chân đã chạm đất.
   - **Cần đạt** — Lượt đầu đạt, lượt sau bị loại do trạng thái chân.

<a id="tc-C06-02"></a>
### C06-02 · Bài 08 · Phòng thủ

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons7to12.test.ts)

**Chuẩn bị** — Mở bài 08, dùng bản ghi riêng cho từng lượt. Bot luân phiên đập dọc và tạt chéo.

1. Đỡ cả hai kiểu tấn công, mỗi quả đều vượt lưới và rơi trong sân.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 08.
2. Đỡ được nhưng cầu chạm lưới rồi rơi về bên mình.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi trả cầu không qua lưới.
3. Giữ cú đỡ hợp lệ và đặt điểm rơi tại z = −6,70 m rồi z = −6,80 m phía xa.
   - **Cần đạt** — Điểm đầu trên biên đạt, điểm sau ngoài sân.

<a id="tc-C06-03"></a>
### C06-03 · Bài 09 · Cứu cầu

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons7to12.test.ts)

**Chuẩn bị** — Mở bài 09, dùng bản ghi riêng cho từng lượt. Cầu ngoài tầm đứng, trong tầm nhoài, chạm sàn ở tick F nếu không được cứu.

1. Nhoài đúng hướng, tiếp xúc trước F và trả qua lưới vào sân.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 09.
2. Giữ nguyên tư thế đứng, đưa vào bộ chấm một cú trả hợp lệ nhưng không có động tác cứu.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi thiếu động tác cứu cầu.
3. So hai bản ghi nhoài và trả cùng hướng với lần chạm ở F − 1 tick và lần thử ở F + 1 tick.
   - **Cần đạt** — Chỉ lần trước chạm sàn đạt. Lần trễ không được cứu ngược kết quả.

<a id="tc-C06-04"></a>
### C06-04 · Bài 10 · Di chuyển sáu góc

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons7to12.test.ts)

**Chuẩn bị** — Mở bài 10, dùng bản ghi riêng cho từng lượt. Lập 10 cặp góc có đủ sáu vị trí và vùng trung tâm đã định.

1. Đi góc trước trái, trở về giữa rồi tới góc sau phải đúng thứ tự.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 10.
2. Đi đủ hai góc đúng thứ tự nhưng bỏ qua vùng giữa.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi chưa về giữa.
3. Đặt chân ở hai vị trí trong và ngoài mép vùng giữa 1 cm trước khi tới đúng góc thứ hai. Kiểm tra lịch 10 cặp.
   - **Cần đạt** — Chỉ lần vào vùng giữa đạt, cả lịch cấp đủ sáu góc.

<a id="tc-C06-05"></a>
### C06-05 · Bài 11 · Liên hoàn ba cú

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons7to12.test.ts)

**Chuẩn bị** — Mở bài 11, dùng bản ghi riêng cho từng lượt. Một lượt gồm ba quả có đích riêng theo thứ tự phông, bỏ nhỏ, đập.

1. Đưa cả ba quả trúng vùng riêng bằng đúng kỹ thuật và thứ tự.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 11.
2. Đánh trúng ba vùng nhưng đảo bỏ nhỏ và phông.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi sai thứ tự kỹ thuật.
3. Chỉ hoàn tất hai cú đầu, thử cú ba trước và sau hạn lần lượt 1 tick với cùng đích.
   - **Cần đạt** — Hai cú chưa tạo kết quả đạt. Cú ba đúng hạn hoàn thành một lượt, quá hạn làm hỏng chuỗi.

<a id="tc-C06-06"></a>
### C06-06 · Bài 12 · Chiến thuật với bot

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons7to12.test.ts)

**Chuẩn bị** — Mở bài 12, dùng bản ghi riêng cho từng lượt. Mục tiêu kéo đối thủ lên lưới rồi đánh vào vùng cuối sân bỏ trống. Dùng mốc vùng trước đã khai báo.

1. Bỏ nhỏ để bot tiến vào vùng trước rồi phông trúng vùng cuối trống trong cùng pha.
   - **Cần đạt** — Mỗi lượt hợp lệ được tính đúng một lần và lưu dấu hiệu đạt mục tiêu của bài 12.
2. Đưa cầu cuối sân khi bot vẫn ở cuối sân và chưa bị kéo lên.
   - **Cần đạt** — Lượt không đạt, phản hồi đúng lỗi chưa kéo đối thủ tới lưới.
3. Thử hai pha cùng điểm rơi khi bot đứng phía trong rồi phía ngoài mép vùng trước 1 cm ở thời điểm đánh cú cuối.
   - **Cần đạt** — Chỉ pha bot đã vào vùng trước đạt. Không mang điều kiện chiến thuật từ pha cũ sang pha mới.

<a id="tc-C06-07"></a>
### C06-07 · Hoàn thành liên tục 12 bài và mở lại giữa lộ trình

**P0** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons7to12.test.ts)

**Chuẩn bị** — Khách mới chỉ mở bài 1, cấu hình 10 lượt mỗi bài và mở bài kế tiếp từ một sao.

1. Chơi đến hết bài 6, mỗi bài đúng 6/10 rồi đóng và mở lại.
   - **Cần đạt** — Sáu bài đầu mỗi bài có 1 sao. Mở được bài 7, bài 8 chưa mở. Không mất kết quả khi tải lại.
2. Chơi liên tục bài 7–12 đạt 8/10 từng bài. Đóng và mở lại hồ sơ.
   - **Cần đạt** — Đủ 12 bài đã đạt, sáu bài sau có 2 sao mỗi bài, tổng 18 sao. Bài cuối kết thúc lộ trình, không trỏ đến bài 13.

<a id="tc-C06-08"></a>
### C06-08 · Chơi lại không cộng trùng sao và kỷ lục

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons7to12.test.ts)

**Chuẩn bị** — Bài 7 đã có 2 sao, kỷ lục 8/10, tốc độ đập cao nhất 170 km/h.

1. Bỏ qua mẫu rồi chơi lại đạt 6/10, nhanh nhất 150 km/h.
   - **Cần đạt** — Kết quả buổi mới là 6/10 và 150 km/h. Tiến độ dài hạn giữ 2 sao, 8/10 và 170 km/h.
2. Đạt 10/10 và 180 km/h rồi lặp sự kiện hoàn thành đó hai lần.
   - **Cần đạt** — Kỷ lục mới 10/10 và 180 km/h. Bài 7 có đúng 3 sao, tổng sao toàn hồ sơ chỉ tăng 1.

<a id="tc-C06-09"></a>
### C06-09 · Tập lại đúng lỗi của buổi gần nhất

**P1** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/AcademyLessons7to12.test.ts)

**Chuẩn bị** — Hoàn thành bài 8 với 8 lượt đạt, một lần ngoài tầm bên trái và một lần trả không qua lưới.

1. Xem tổng kết rồi chọn tập lại lỗi.
   - **Cần đạt** — Hiện đúng hai nguyên nhân và cấp lại các tình huống sai, kèm gợi ý vị trí và góc trả phù hợp.
2. Hoàn thành lượt sửa lỗi rồi về danh sách bài.
   - **Cần đạt** — Có phản hồi mới cho lượt sửa. Không ghi thành bộ 10 lượt mới hoặc cộng sao lặp vào buổi trước.

<a id="task-C07"></a>
## C07 · Chạy thử Alpha

<a id="tc-C07-01"></a>
### C07-01 · Người mới hoàn thành luồng Alpha trên PC

**P0** · Thủ công

**Chuẩn bị** — Người thử mới dùng hồ sơ sạch, Chrome hoặc Edge. Có phiếu quan sát và đồng hồ. Người thử tự thao tác, không được chỉ nút.

1. Mở sảnh, vào bài 1, làm xong rồi thay áo và vợt.
   - **Cần đạt** — Hoàn tất bài, mặc đúng hai món. Phiếu ghi thời gian, số lần bấm nhầm và phần hướng dẫn gây khó hiểu.
2. Vào trận bot 11 điểm, giao và chơi đến kết quả rồi quay về sảnh.
   - **Cần đạt** — Tự hoàn thành được trận, bộ đồ còn nguyên. Có thời gian tới trận và cú giao hợp lệ đầu, đánh giá độ rõ cầu, FPS và lỗi nếu có.

<a id="tc-C07-02"></a>
### C07-02 · Người mới hoàn thành luồng Alpha trên từng nền tảng di động

**P0** · Thủ công

**Chuẩn bị** — Hai người thử mới, mỗi người dùng một máy thật Android Chrome hoặc iPhone Safari, hồ sơ sạch, không dùng bàn phím ngoài.

1. Tự tìm bài 1, hoàn thành, thay giày và áo, xoay mẫu rồi vào trận bot.
   - **Cần đạt** — Cả hai hoàn thành độc lập bằng chạm, thấy đúng trang bị. Ghi riêng thời gian vào trận và các lần chạm nhầm từng máy.
2. Giao hợp lệ và chơi hết trận 11 điểm rồi kiểm tra lại sảnh.
   - **Cần đạt** — Hai máy đều có kết quả hợp lệ, bộ đồ còn nguyên. Báo cáo riêng thời gian tới giao hợp lệ, độ rõ cầu, FPS, lỗi và model máy.

<a id="tc-C07-03"></a>
### C07-03 · Đóng lỗi Alpha có bằng chứng kiểm tra lại

**P1** · Thủ công

**Chuẩn bị** — Có một lỗi tái hiện được hoặc ca diễn tập trên bản thử, chẳng hạn mất chạm làm kẹt nút đánh, cùng phiên bản sửa dự kiến.

1. Ghi thiết bị, phiên bản, bước lặp, kết quả mong đợi và thực tế, ảnh hoặc video, mức ưu tiên và người phụ trách.
   - **Cần đạt** — Phiếu có đủ dữ liệu để người thứ hai tái hiện trên bản cũ. Lỗi ảnh hưởng thi đấu được đánh dấu chặn phát hành.
2. Lặp lại đúng thao tác trên bản sửa và chạy lại luồng liên quan trên ba nền tảng.
   - **Cần đạt** — Chỉ đóng lỗi khi có phiên bản sửa, bằng chứng kiểm tra lại và kết quả đạt. Nếu không đạt, phiếu mở lại và ghi bước thất bại.

<a id="task-C08"></a>
## C08 · Điều khiển bằng tay cầm

<a id="tc-C08-01"></a>
### C08-01 · Cần và nút tay cầm cho đúng lệnh của phím và chuột

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/GamepadControls.test.ts)

**Chuẩn bị** — Tay cầm giả lập kiểu standard, giá trị cần và nút đặt được từng khung hình.

1. Đẩy cần trái trong vùng chết, nửa hành trình, hết hành trình và chéo góc.
   - **Cần đạt** — Trong vùng chết đứng yên. Tốc độ tăng dần theo cần, không vượt quá 1 kể cả khi chéo góc.
2. Bấm rồi nhả RT, LT, X, A, B, LB; kéo cần trái xuống khi nhả RT.
   - **Cần đạt** — Mỗi lần bấm hoặc nhả cho đúng một lệnh, trùng lệnh của chuột trái, chuột phải, E, Space, Q, Shift và S.
3. Đẩy cần phải cùng một khoảng thời gian ở 30, 60 và 144 FPS, đổi độ nhạy và đảo trục dọc.
   - **Cần đạt** — Điểm ngắm đi cùng quãng đường ở mọi tốc độ khung hình, nhanh hơn khi tăng độ nhạy, đổi chiều dọc khi đảo trục và không ra khỏi sân đối thủ.

<a id="tc-C08-02"></a>
### C08-02 · Ngắt giữa chừng không để kẹt lệnh tay cầm

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/GamepadControls.test.ts)

**Chuẩn bị** — Đang giữ cần trái, RT và LB trong pha cầu.

1. Rút tay cầm, rồi cắm lại khi vẫn giữ RT.
   - **Cần đạt** — Hủy tích lực, không tự đánh. Trận với bot tạm dừng và nói rõ lý do. Phải nhả rồi bấm lại RT mới đánh.
2. Mở tạm dừng bằng Start rồi tiếp tục khi vẫn giữ nút vừa bấm.
   - **Cần đạt** — Nút dùng để chọn trong menu không thành lệnh nhảy, đánh hay tạm dừng lần nữa trên sân.
3. Chuyển sang cửa sổ khác khi đang giữ RT rồi quay lại.
   - **Cần đạt** — Trận với bot tạm dừng, không còn lệnh cũ và không nhận nút khi cửa sổ không được chọn.

<a id="tc-C08-03"></a>
### C08-03 · Chơi hết một trận với bot chỉ bằng tay cầm

**P0** · Đầu cuối

**Chuẩn bị** — Bản production, hồ sơ khách mới, không chạm chuột hay bàn phím từ lúc mở trang.

1. Từ sảnh vào trận 11 điểm mặc định bằng tay cầm.
   - **Cần đạt** — Vào sân không hiện thông báo khóa chuột và không bị tạm dừng.
2. Giao cầu, chạy, ngắm, đánh trên, đánh dưới, nhảy, đập, cứu cầu đến hết ván.
   - **Cần đạt** — Mỗi thao tác thấy được trên sân, tỷ số chạy đúng và hiện màn kết quả.
3. Từ màn kết quả đấu lại, tạm dừng rồi về sảnh.
   - **Cần đạt** — Làm được cả ba bước bằng tay cầm. Trang không có lỗi.

<a id="tc-C08-04"></a>
### C08-04 · Đi mọi menu bằng tay cầm

**P1** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/GamepadControls.test.ts)

**Chuẩn bị** — Bản production, màn hình 1366×768 và 844×390.

1. Dùng D-pad và cần trái đi qua các nút của sảnh, hộp chọn trận, cài đặt, trang bị và cửa hàng.
   - **Cần đạt** — Luôn thấy rõ nút đang chọn. Không nhảy tới nút bị che hoặc đang ẩn; mục nằm ngoài khung cuộn thì cuộn tới.
2. Đổi thanh trượt, ô chọn và danh sách chọn bằng trái, phải và A.
   - **Cần đạt** — Giá trị đổi và được lưu như khi dùng chuột.
3. Bấm B ở từng màn và trong hộp thoại đang mở.
   - **Cần đạt** — Lùi đúng một bước: đóng hộp thoại trước, rồi mới rời màn hình.

<a id="tc-C08-05"></a>
### C08-05 · Đổi qua lại giữa tay cầm, chuột và cảm ứng

**P1** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/GamepadControls.test.ts)

**Chuẩn bị** — Trận với bot, tay cầm đang cắm. Lần lượt dùng máy có chuột và màn hình cảm ứng.

1. Đang chơi bằng chuột thì bấm tay cầm, sau đó bấm chuột vào sân.
   - **Cần đạt** — Không phải mở cài đặt. HUD đổi nhãn nút theo thiết bị vừa dùng. Bấm chuột thì khóa lại con trỏ và chơi tiếp bằng chuột.
2. Trên màn hình cảm ứng, bấm tay cầm rồi chạm màn hình.
   - **Cần đạt** — Nút cảm ứng ẩn khi dùng tay cầm và hiện lại khi chạm.
3. Cắm tay cầm mà không dùng, để cần lệch nhẹ, rồi chơi bằng chuột.
   - **Cần đạt** — Không đổi thiết bị, điểm ngắm và nhân vật không tự trôi.

<a id="tc-C08-06"></a>
### C08-06 · Lệnh tập luyện, bài học, đánh đôi và trận online bằng tay cầm

**P1** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/GamepadControls.test.ts)

**Chuẩn bị** — Tay cầm Xbox và PlayStation giả lập. Có phòng đơn online với hai tài khoản thử.

1. Trong tập luyện, đổi bài, bắn cầu, bật tắt tự bắn và đặt lại.
   - **Cần đạt** — Mỗi nút gửi đúng lệnh của phím 1–5, T, B, R.
2. Đọc hướng dẫn tân thủ và gợi ý của bài 2–12 với từng loại tay cầm.
   - **Cần đạt** — Gọi đúng tên nút của tay cầm đang dùng, không nhắc phím hay chuột.
3. Trong trận đôi gọi đồng đội; trong trận online gửi câu nhắn nhanh, giao cầu và đánh.
   - **Cần đạt** — Đúng lệnh gọi, đúng câu nhắn. Máy chủ nhận đủ di chuyển, điểm ngắm và cú đánh.

<a id="tc-C08-07"></a>
### C08-07 · Tay cầm Xbox và PlayStation thật

**P1** · Thủ công

**Chuẩn bị** — Một tay cầm Xbox và một DualShock 4 hoặc DualSense, nối USB và Bluetooth, trên Chrome và Edge.

1. Cắm từng tay cầm, bấm một nút ở sảnh rồi chơi một ván 11 điểm.
   - **Cần đạt** — Game nhận tay cầm, đúng kiểu nhãn nút, không nút nào lệch chức năng.
2. Để yên hai cần 10 giây, sau đó ngắm bốn góc sân và chạy theo tám hướng.
   - **Cần đạt** — Không tự trôi. Người thử ngắm được cả bốn góc trong một pha cầu và ghi nhận xét về tốc độ ngắm.
3. Tắt tay cầm Bluetooth giữa pha cầu rồi bật lại.
   - **Cần đạt** — Trận tạm dừng có lý do, chơi tiếp được sau khi nối lại.

<a id="task-C09"></a>
## C09 · Hỗ trợ di chuyển

<a id="tc-C09-01"></a>
### C09-01 · Nhân vật tự chạy tới chỗ đón cầu

**P0** · Tích hợp

**Chuẩn bị** — Bật Hỗ trợ di chuyển, đánh đơn với bot, không chạm phím di chuyển. Thử cả hai phía sân, tay thuận trái và phải.

1. Đối thủ đánh cầu vào trái, phải, sát lưới và cuối sân.
   - **Cần đạt** — Sau thời gian phản xạ 0,25 giây, nhân vật chạy bằng tốc độ đi bộ tới chỗ đánh được. Không chạy nhanh, không nhảy, không nhoài.
2. Đánh trả xong và chờ đối thủ đánh.
   - **Cần đạt** — Nhân vật tự về giữa sân, dừng hẳn, không rung qua lại.
3. Đối thủ đánh cầu rơi ra ngoài biên hơn 30 cm.
   - **Cần đạt** — Nhân vật không đuổi theo. Cầu rơi ngoài thì người chơi được điểm.

<a id="tc-C09-02"></a>
### C09-02 · Hỗ trợ chỉ có bỏ nhỏ và phông theo hai hướng

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/MoveAssist.test.ts)

**Chuẩn bị** — Bật Hỗ trợ di chuyển. Cấp cầu ở tầm cao, ngang vai và thấp. Dùng chuột rồi dùng tay cầm.

1. Ra lệnh bỏ nhỏ và phông, mỗi loại sang trái và sang phải, ở cả ba tầm cầu.
   - **Cần đạt** — Bỏ nhỏ rơi cách lưới dưới 2,5 m. Phông rơi cách lưới hơn 4,5 m, cầu thấp hoặc ngang vai thành cú nâng, không thành tạt. Hướng đúng theo góc nhìn của người chơi ở cả hai phía sân.
2. Bấm W, A, S, D, Space, E, Q, Shift và các nút tương ứng trên tay cầm.
   - **Cần đạt** — Không di chuyển, nhảy, đập, nhoài hay chạy nhanh.
3. Không ra lệnh nào trong cả pha cầu.
   - **Cần đạt** — Nhân vật chạy tới nhưng không vung vợt. Cầu rơi và mất điểm.
4. Ra lệnh trước khi đối thủ chạm cầu 0,3 giây, rồi đổi sang lệnh khác trước khi cầu tới.
   - **Cần đạt** — Lệnh sớm được giữ. Lệnh sau cùng được dùng, chỉ vung một lần.

<a id="tc-C09-03"></a>
### C09-03 · Đấu rank, đánh đôi và bài học không dùng hỗ trợ

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/MoveAssist.test.ts)

**Chuẩn bị** — Setting Hỗ trợ di chuyển đang bật.

1. Vào trận xếp hạng đơn.
   - **Cần đạt** — Nhân vật chỉ chạy theo người chơi và có đủ các cú đánh. Màn chờ và đầu trận báo hỗ trợ tắt trong xếp hạng. Không có chỗ bật lại trong trận.
2. Mở Cài đặt từ menu tạm dừng của trận xếp hạng.
   - **Cần đạt** — Ô Hỗ trợ di chuyển bị khóa và ghi rõ lý do. Lựa chọn đã lưu không đổi.
3. Vào trận đôi, rồi vào bài học Học viện.
   - **Cần đạt** — Điều khiển như khi tắt hỗ trợ.
4. Vào trận với bot, phòng bạn bè, đấu thường và tập tự do.
   - **Cần đạt** — Hỗ trợ hoạt động lại mà không phải bật lại.

<a id="tc-C09-04"></a>
### C09-04 · Bật tắt và lưu setting hỗ trợ di chuyển

**P1** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/MoveAssist.test.ts)

**Chuẩn bị** — Hồ sơ mới và một hồ sơ cũ chưa có trường này.

1. Mở hai hồ sơ và xem mục Điều khiển trong Cài đặt.
   - **Cần đạt** — Hỗ trợ di chuyển tắt ở cả hai. Tên, sao và cài đặt cũ giữ nguyên.
2. Bật hỗ trợ, tải lại trang, đổi sang hồ sơ khác rồi quay lại.
   - **Cần đạt** — Lựa chọn được lưu riêng theo từng hồ sơ.
3. Bật rồi tắt giữa trận với bot từ menu tạm dừng.
   - **Cần đạt** — Có hiệu lực ngay khi tiếp tục. Không có cú vung hay bước chạy còn sót.

<a id="tc-C09-05"></a>
### C09-05 · Hỗ trợ di chuyển không mạnh hơn mức đã định

**P1** · Hiệu năng · [Kiểm tra tự động liên quan](../tests/acceptance/MoveAssist.test.ts)

**Chuẩn bị** — Người chơi giả lập ra lệnh sau 0,35 giây, chọn ngẫu nhiên cú và hướng. Chạy mô phỏng với hạt giống cố định, ít nhất 60 pha mỗi mức bot.

1. Đo với bot Dễ, Vừa và Khó.
   - **Cần đạt** — Thắng 35–65% số pha trước bot Vừa và không quá 60% trước bot Khó. Trước bot Dễ thắng ít nhất 80%.
2. Tăng thời gian ra lệnh lên 0,9 giây.
   - **Cần đạt** — Tỷ lệ đón được cầu trong sân giảm rõ so với 0,35 giây, tức ra lệnh nhanh vẫn có ích.

<a id="tc-C09-06"></a>
### C09-06 · Chơi hết trận trên PC không dùng WASD

**P0** · Đầu cuối

**Chuẩn bị** — Bản production trên Chrome, bật Hỗ trợ di chuyển, trận bot 11 điểm.

1. Giao ngắn bằng chuột phải và giao dài bằng chuột trái, ngắm trái và phải.
   - **Cần đạt** — Cầu vào đúng ô giao, đúng loại và đúng phía.
2. Chơi đến hết ván chỉ bằng chuột.
   - **Cần đạt** — Có màn kết quả. HUD gọi đúng hai cú đánh, không nhắc phím không dùng được. Trang không có lỗi.

<a id="tc-C09-07"></a>
### C09-07 · Hỗ trợ di chuyển trong trận online thường

**P1** · Tích hợp

**Chuẩn bị** — Hai tài khoản thử, trễ 80 ms, một bên bật hỗ trợ. Mỗi bên chơi ở phía gần và phía xa một lần.

1. Đánh ít nhất 10 pha.
   - **Cần đạt** — Nhân vật chạy mượt, không giật về chỗ cũ. Cú đánh và điểm do máy chủ quyết định, hai màn hình khớp nhau.
2. Mất kết nối ngắn rồi nối lại giữa pha.
   - **Cần đạt** — Không có lệnh cũ chạy tiếp. Pha sau hỗ trợ hoạt động bình thường.

<a id="task-C10"></a>
## C10 · Màn hình dọc và vuốt để đánh

<a id="tc-C10-01"></a>
### C10-01 · Phân biệt vuốt nhẹ, vuốt mạnh và hướng vuốt

**P0** · Đơn vị

**Chuẩn bị** — Bộ nhận cử chỉ nhận tọa độ và thời gian giả lập, cỡ màn hình 390×844 và 844×390.

1. Vuốt chéo lên trái và phải, chậm rồi nhanh.
   - **Cần đạt** — Chậm là bỏ nhỏ, nhanh là phông, đúng hướng. Cùng một lực tay cho cùng kết quả ở hai cỡ màn hình.
2. Vuốt thẳng đứng ở nửa trái rồi nửa phải màn hình.
   - **Cần đạt** — Hướng lấy theo nửa màn hình nơi ngón tay nhấc lên.
3. Chạm nhẹ, vuốt xuống, và vuốt mạnh rồi dừng ngón trước khi nhấc.
   - **Cần đạt** — Chạm và vuốt xuống không ra lệnh. Vuốt rồi dừng được tính là nhẹ.
4. Đặt thêm ngón thứ hai khi đang vuốt, và để hệ thống hủy cú chạm.
   - **Cần đạt** — Mỗi lần vuốt cho tối đa một lệnh, ngón thứ hai bị bỏ qua, cú bị hủy không thành lệnh.

<a id="tc-C10-02"></a>
### C10-02 · Màn hình dọc thấy đủ sân và không bị che

**P0** · Đầu cuối

**Chuẩn bị** — Bản production, giả lập cảm ứng 390×844, 360×640 và 412×915. Đủ tám sân, chơi ở phía gần và phía xa.

1. Vào trận đơn với hỗ trợ bật và cầm dọc.
   - **Cần đạt** — Thấy đủ bốn góc sân đơn, cả hai người và vòng điểm rơi. Không có tường, đèn hay cột che sân. Không hiện lời nhắc xoay ngang.
2. Xem tỷ số, thể lực, nút tạm dừng và thông báo.
   - **Cần đạt** — Không đè lên nhau, không nằm trong vùng khuyết, không che cầu ở giữa sân.
3. Tắt hỗ trợ hoặc vào trận xếp hạng, trận đôi khi vẫn cầm dọc.
   - **Cần đạt** — Trở lại góc nhìn cũ và lời nhắc xoay ngang.

<a id="tc-C10-03"></a>
### C10-03 · Chơi hết ván bằng một ngón ở màn hình dọc

**P0** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/MoveAssist.test.ts)

**Chuẩn bị** — Bản production, giả lập cảm ứng 390×844, trận bot 11 điểm.

1. Vuốt nhẹ và vuốt mạnh để giao cầu sang trái và phải.
   - **Cần đạt** — Nhẹ là giao ngắn, mạnh là giao dài, cầu vào đúng ô.
2. Đánh đến hết ván, đấu lại rồi về sảnh.
   - **Cần đạt** — Mỗi lần vuốt hiện tên cú vừa chọn. Trang không cuộn, không phóng to. Có màn kết quả và không có lỗi.

<a id="tc-C10-04"></a>
### C10-04 · Xoay máy hoặc bị ngắt giữa lúc vuốt

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/MoveAssist.test.ts)

**Chuẩn bị** — Đang trong pha cầu ở màn hình dọc, bật hỗ trợ.

1. Đang vuốt thì xoay ngang, tiếp tục, rồi xoay dọc lại.
   - **Cần đạt** — Trận với bot tạm dừng khi xoay. Chơi tiếp được ở cả hai chiều, góc nhìn và bố cục đổi đúng, không có cú đánh từ lần vuốt dở.
2. Đang vuốt thì chuyển ứng dụng hoặc mở tạm dừng.
   - **Cần đạt** — Lần vuốt bị bỏ. Sau khi tiếp tục, lần vuốt mới hoạt động.

<a id="tc-C10-05"></a>
### C10-05 · Vuốt nhẹ và mạnh trên điện thoại thật

**P0** · Thủ công

**Chuẩn bị** — Một Android và một iPhone, cầm dọc, một tay. Người thử chưa biết ngưỡng.

1. Mỗi máy vuốt 20 lần nhẹ và 20 lần mạnh theo yêu cầu.
   - **Cần đạt** — Ít nhất 36/40 lần đúng ý người thử. Nếu chưa đạt thì chỉnh ngưỡng trong cấu hình và thử lại.
2. Chơi một ván 11 điểm.
   - **Cần đạt** — Vuốt không kích hoạt thao tác quay lại của trình duyệt. Ghi FPS, cảm nhận độ khó và các lần nhận nhầm.

<a id="task-D01"></a>
## D01 · Thử nghiệm máy chủ sớm

<a id="tc-D01-01"></a>
### D01-01 · Trận thử không cần tài khoản

**P0** · Tích hợp

**Chuẩn bị** — Máy chủ thử nghiệm, hai cửa sổ khách A và B chưa đăng nhập. Cả hai tham gia cùng một trận 11 điểm.

1. A giao hợp lệ, B đánh trả ra ngoài.
   - **Cần đạt** — Máy chủ và hai cửa sổ ghi 1–0, A giao tiếp.
2. Cho B thắng pha tiếp theo.
   - **Cần đạt** — Cả ba cùng ghi 1–1, B giao, số thứ tự pha tăng đúng một lần.

<a id="tc-D01-02"></a>
### D01-02 · Đo chi phí mô phỏng một trận

**P1** · Hiệu năng

**Chuẩn bị** — Máy chủ thử nghiệm, hai cửa sổ khách A và B chưa đăng nhập. Bật đo CPU, tick vật lý 120 Hz và gửi trạng thái 20 Hz.

1. Chạy đầu vào cố định 180 giây, đếm tick và gói gửi định kỳ.
   - **Cần đạt** — Đủ 21.600 tick và 3.600 lần gửi định kỳ mỗi khách theo thời gian mô phỏng, không tính gói bắt tay.
2. Ghi CPU/trận, p95 thời gian cho bộ khớp, va chạm, độ trễ lệnh và byte/s hai chiều.
   - **Cần đạt** — Có số liệu từng mục, cấu hình máy, thời gian thực và cảnh báo nếu p95 vòng cập nhật vượt 8,33 ms.

<a id="tc-D01-03"></a>
### D01-03 · Giới hạn nhận phòng theo tải máy chủ

**P1** · Hiệu năng

**Chuẩn bị** — Máy chủ thử nghiệm, hai cửa sổ khách A và B chưa đăng nhập. Có công cụ tạo phòng ảo, tick 120 Hz.

1. Tăng số trận đồng thời lần lượt 1, 5, 10, 20. Giữ mỗi mức 180 giây.
   - **Cần đạt** — Có p95 thời gian cập nhật tất cả phòng, độ trễ hàng đợi và bộ nhớ tại mỗi mức. Mức trên 8,33 ms được ghi quá tải.
2. Cấu hình hạn mức an toàn đã đo rồi yêu cầu thêm một trận khi đủ tải.
   - **Cần đạt** — Trận mới được xếp chờ hoặc báo đầy. Phòng đang chạy vẫn dùng tick 120 Hz và không mất kết quả.

<a id="task-D02"></a>
## D02 · Hạ tầng và tài khoản

<a id="tc-D02-01"></a>
### D02-01 · Đồng bộ hồ sơ và đăng xuất

**P0** · Đầu cuối

**Chuẩn bị** — Môi trường thử cách biệt, có hai thiết bị A và B. Cùng tài khoản có cấp 7 và avatar mặc định.

1. Trên A đặt avatar Kai, tên LacViet07, ẩn trạng thái, rồi đăng nhập trên B.
   - **Cần đạt** — B thấy đúng tên, avatar, cấp 7 và tùy chọn riêng tư.
2. Đăng xuất B, tải lại và mở hồ sơ cá nhân.
   - **Cần đạt** — B trở về màn khách hoặc đăng nhập, không hiển thị dữ liệu riêng của tài khoản cũ.

<a id="tc-D02-02"></a>
### D02-02 · Đăng ký cùng tên đồng thời

**P0** · Tích hợp

**Chuẩn bị** — Môi trường thử cách biệt, có hai thiết bị A và B. Hai tài khoản riêng, tên JerryQ123 chưa được dùng.

1. A và B cùng yêu cầu tên JerryQ123 tại một thời điểm.
   - **Cần đạt** — Chỉ một tài khoản sở hữu tên, bên kia được thông báo tên đã tồn tại.
2. Bên bị từ chối thử lại bằng tên JerryQ124 chưa dùng.
   - **Cần đạt** — Tìm từng tên trả về đúng một ID riêng biệt, tên cũ của bên thắng được giữ nguyên.

<a id="tc-D02-03"></a>
### D02-03 · Xem trước, hủy rồi ghép khách đúng một lần

**P0** · Đầu cuối

**Chuẩn bị** — Môi trường thử cách biệt, có hai thiết bị A và B. Khách A có bài 1 hai sao và áo tặng hợp lệ. Tài khoản B chưa có chúng.

1. Xem trước ghép khách A vào B rồi hủy.
   - **Cần đạt** — Bản xem trước liệt kê bài học và áo. Dữ liệu cả hai vẫn nguyên sau hủy.
2. Xác nhận ghép rồi gửi lại cùng yêu cầu sau giả lập mất phản hồi.
   - **Cần đạt** — B có đúng một áo, bài 1 hai sao, đúng một bản ghi ghép thành công.

<a id="tc-D02-04"></a>
### D02-04 · Duy trì đấu bot khi dịch vụ tài khoản gián đoạn

**P0** · Đầu cuối

**Chuẩn bị** — Môi trường thử cách biệt, có hai thiết bị A và B. Đã tải đủ tài nguyên sân mặc định và bot.

1. Tạm dừng dịch vụ tài khoản, mở game và chọn chơi khách.
   - **Cần đạt** — Sảnh báo online không khả dụng, vẫn cho phép vào đấu bot.
2. Chơi hết trận 11 điểm, khôi phục dịch vụ và đăng nhập B.
   - **Cần đạt** — Có màn kết quả bot, đăng nhập thành công, trận khách không thay đổi điểm xếp hạng.

<a id="tc-D02-05"></a>
### D02-05 · Nâng lược đồ và phục hồi bản sao

**P0** · Tích hợp

**Chuẩn bị** — Môi trường thử cách biệt, có hai thiết bị A và B. Kho dữ liệu thử phiên bản trước có 2 hồ sơ, 3 món đồ sở hữu và 1 trận.

1. Tạo bản sao, chạy nâng cấp hai lần, so ID và quan hệ.
   - **Cần đạt** — Lần hai không nhân đôi. Hai hồ sơ, ba món và trận giữ nguyên chủ sở hữu.
2. Khôi phục bản sao vào kho thử riêng, chạy nâng cấp rồi đăng nhập cả hai hồ sơ.
   - **Cần đạt** — Đọc đủ dữ liệu đã đối chiếu, không có bản ghi mồ côi hay lẫn tài sản.

<a id="task-D03"></a>
## D03 · Đồng bộ trận chính thức

<a id="tc-D03-01"></a>
### D03-01 · Đồng bộ ở RTT 40 ms, dao động 0 ms, mất gói 0%

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/OnlineSync.test.ts)

**Chuẩn bị** — Trận thường 1vs1 A gặp B, hai máy có nhật ký tick và số lệnh. Đặt bộ mô phỏng mạng theo ba giá trị trong tiêu đề. Cố định hạt ngẫu nhiên 42.

1. Chạy một trận 11 điểm có giao, chạm lưới, trả cầu sát biên và đập. Đối chiếu sau mỗi pha khi hai máy nhận trạng thái chốt.
   - **Cần đạt** — A, B và máy chủ trùng mã pha, điểm, người giao tiếp. Không có pha cộng điểm hai lần.
2. Sau điểm cuối, trả mạng về bình thường, so kết quả và ghi số lần sửa sai vị trí cùng p95 độ trễ nhập.
   - **Cần đạt** — Hai máy cùng người thắng, tỷ số và mã trận như máy chủ. Không còn lệnh chờ cho pha đã chốt. Có số liệu độ trễ và số lần hiệu chỉnh.

<a id="tc-D03-02"></a>
### D03-02 · Đồng bộ ở RTT 100 ms, dao động 20 ms, mất gói 1%

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/OnlineSync.test.ts)

**Chuẩn bị** — Trận thường 1vs1 A gặp B, hai máy có nhật ký tick và số lệnh. Đặt bộ mô phỏng mạng theo ba giá trị trong tiêu đề. Cố định hạt ngẫu nhiên 42.

1. Chạy một trận 11 điểm có giao, chạm lưới, trả cầu sát biên và đập. Đối chiếu sau mỗi pha khi hai máy nhận trạng thái chốt.
   - **Cần đạt** — A, B và máy chủ trùng mã pha, điểm, người giao tiếp. Không có pha cộng điểm hai lần.
2. Sau điểm cuối, trả mạng về bình thường, so kết quả và ghi số lần sửa sai vị trí cùng p95 độ trễ nhập.
   - **Cần đạt** — Hai máy cùng người thắng, tỷ số và mã trận như máy chủ. Không còn lệnh chờ cho pha đã chốt. Có số liệu độ trễ và số lần hiệu chỉnh.

<a id="tc-D03-03"></a>
### D03-03 · Đồng bộ ở RTT 180 ms, dao động 40 ms, mất gói 3%

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/OnlineSync.test.ts)

**Chuẩn bị** — Trận thường 1vs1 A gặp B, hai máy có nhật ký tick và số lệnh. Đặt bộ mô phỏng mạng theo ba giá trị trong tiêu đề. Cố định hạt ngẫu nhiên 42.

1. Chạy một trận 11 điểm có giao, chạm lưới, trả cầu sát biên và đập. Đối chiếu sau mỗi pha khi hai máy nhận trạng thái chốt.
   - **Cần đạt** — A, B và máy chủ trùng mã pha, điểm, người giao tiếp. Không có pha cộng điểm hai lần.
2. Sau điểm cuối, trả mạng về bình thường, so kết quả và ghi số lần sửa sai vị trí cùng p95 độ trễ nhập.
   - **Cần đạt** — Hai máy cùng người thắng, tỷ số và mã trận như máy chủ. Không còn lệnh chờ cho pha đã chốt. Có số liệu độ trễ và số lần hiệu chỉnh.

<a id="tc-D03-04"></a>
### D03-04 · Loại lệnh lặp và lệnh cũ

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/OnlineSync.test.ts)

**Chuẩn bị** — Máy chủ mô phỏng và hai máy khách, có thể ghi lệnh từng tick. A trong tầm đánh. Mốc đã xử lý là 40.

1. Gửi lệnh đánh 41 hợp lệ hai lần rồi phát lại lệnh 39.
   - **Cần đạt** — Chỉ một lần mở cửa sổ đánh và một lần tiếp xúc. Số xác nhận không lùi dưới 41.
2. Gửi lệnh di chuyển 42 sau tiếp xúc.
   - **Cần đạt** — Máy chủ xử lý 42 đúng một lần, hai máy thấy một quỹ đạo cầu.

<a id="tc-D03-05"></a>
### D03-05 · Tách hiệu ứng đứng hình và menu khỏi đồng hồ trận

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/OnlineSync.test.ts)

**Chuẩn bị** — Máy chủ mô phỏng và hai máy khách, có thể ghi lệnh từng tick. Tick vật lý 120 Hz, có thể dừng riêng phần hiển thị A.

1. Tạo đập hoàn hảo rồi mở menu A trong 2 giây mô phỏng.
   - **Cần đạt** — Máy chủ tiến 240 tick, B vẫn thấy cầu tiếp tục bay hoặc kết thúc pha.
2. Đóng menu A rồi nhận trạng thái mới nhất.
   - **Cần đạt** — A khớp trạng thái pha và điểm máy chủ. Không phát lại cú đập. Thoát trận qua menu cần cảnh báo.

<a id="tc-D03-06"></a>
### D03-06 · Sửa dự đoán di chuyển bị từ chối

**P1** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/OnlineSync.test.ts)

**Chuẩn bị** — Máy chủ mô phỏng và hai máy khách, có thể ghi lệnh từng tick. Đặt A sát giới hạn vùng di chuyển, máy chủ dùng vị trí hợp lệ đã ghi.

1. Cho A dự đoán vượt giới hạn, trì hoãn một lần gửi trạng thái, quan sát chuyển động trên B.
   - **Cần đạt** — Máy chủ giữ A trong vùng, B nội suy giữa các vị trí hợp lệ và không nhận cú đánh từ vị trí vượt giới hạn.
2. Dừng thao tác A rồi áp dụng trạng thái đầy đủ sau khi đã xác nhận hết lệnh.
   - **Cần đạt** — Tọa độ mô phỏng A khớp máy chủ trong 1 cm, không có thêm sự kiện chạm cầu.

<a id="task-D04"></a>
## D04 · Bạn bè và phòng riêng

<a id="tc-D04-01"></a>
### D04-01 · Kết bạn qua tên và mã, hủy hoặc từ chối

**P1** · Đầu cuối

**Chuẩn bị** — Ba tài khoản A, B, C trên ba phiên riêng, chưa chặn nhau. A và B chưa kết bạn, cho phép hiển thị online.

1. A tìm B bằng tên, gửi lời mời rồi hủy. Gửi lại bằng mã, B từ chối.
   - **Cần đạt** — Hai cách tìm ra cùng ID. Sau mỗi lần cả hai không còn lời mời và chưa là bạn.
2. B mời A, A chấp nhận. B đăng xuất rồi kết nối lại.
   - **Cần đạt** — Mỗi bên có đúng một quan hệ bạn bè. Trạng thái B chuyển offline rồi online sau cập nhật hiện diện.
3. A xóa bạn và chặn B, B thử gửi lại lời mời.
   - **Cần đạt** — Không còn quan hệ bạn bè, A không nhận lời mời từ B.

<a id="tc-D04-02"></a>
### D04-02 · Vào phòng bằng mã và lời mời

**P0** · Đầu cuối

**Chuẩn bị** — Ba tài khoản A, B, C trên ba phiên riêng, chưa chặn nhau. A tạo phòng riêng đơn sân Outdoor 11 điểm, C tạo phòng khác.

1. B nhập mã phòng A rồi rời phòng.
   - **Cần đạt** — B thấy đúng chủ A, sân và số điểm. Ghế trống trở lại sau khi B rời.
2. A mời B, B chấp nhận từ sảnh.
   - **Cần đạt** — B vào đúng phòng A, không vào phòng C. Chỉ có hai ghế A và B.

<a id="tc-D04-03"></a>
### D04-03 · Tranh ghế cuối và lời mời hết hạn

**P0** · Tích hợp

**Chuẩn bị** — Ba tài khoản A, B, C trên ba phiên riêng, chưa chặn nhau. Phòng A còn một chỗ. Mời B, đặt hạn thử là 60 giây.

1. Sau 61 giây B chấp nhận lời mời cũ.
   - **Cần đạt** — Thông báo hết hạn, ghế vẫn trống.
2. B và C đồng thời vào bằng mã hợp lệ.
   - **Cần đạt** — Chỉ một yêu cầu thành công. Người còn lại nhận thông báo đầy, số ghế đã dùng bằng 2.

<a id="tc-D04-04"></a>
### D04-04 · Đổi cấu hình buộc xác nhận lại

**P0** · Đầu cuối

**Chuẩn bị** — Ba tài khoản A, B, C trên ba phiên riêng, chưa chặn nhau. A chủ phòng, B sẵn sàng trước A.

1. A đổi 11 sang 21 điểm và chọn Training Center.
   - **Cần đạt** — Hai máy hiển thị cấu hình mới, trạng thái sẵn sàng bị xóa. Không bắt đầu khi mới A xác nhận.
2. B xác nhận, hai máy tải xong.
   - **Cần đạt** — Chỉ tạo một trận trên Training Center với mục tiêu 21 điểm.

<a id="tc-D04-05"></a>
### D04-05 · Chuyển chủ và phục hồi sau lỗi tải sân

**P0** · Đầu cuối

**Chuẩn bị** — Ba tài khoản A, B, C trên ba phiên riêng, chưa chặn nhau. A và B cùng phòng, chưa bắt đầu trận.

1. A rời. B dùng quyền chủ mời C rồi cùng xác nhận. Giả lập lỗi tải sân trên C.
   - **Cần đạt** — B là chủ duy nhất. C có nút thử lại hoặc về phòng. Không bắt đầu khi C chưa tải xong.
2. Khôi phục tài nguyên, C thử lại và báo sẵn sàng.
   - **Cần đạt** — B và C bắt đầu cùng mã trận. A không chiếm ghế trong trận mới.

<a id="task-D05"></a>
## D05 · Đấu thường và ghép trận đơn

<a id="tc-D05-01"></a>
### D05-01 · Ghép theo khu vực, độ trễ và trình độ

**P0** · Đầu cuối

**Chuẩn bị** — Hàng đợi đánh đơn thường trên môi trường thử độc lập. A và B cùng khu vực, ping 40 ms, chênh 10 điểm. C khác vùng, 180 ms, chênh 800. Chưa mở rộng tìm kiếm.

1. Cho cả ba tìm trận rồi A và B xác nhận.
   - **Cần đạt** — Ghép A với B, chỉ một trận được tạo. C vẫn chờ và có thể hủy.
2. Chơi đến kết quả, cả hai chọn đấu lại rồi về sảnh sau trận thứ hai.
   - **Cần đạt** — Trận sau có ID mới, bắt đầu 0–0. Hai kết quả tách biệt, không đổi rank.

<a id="tc-D05-02"></a>
### D05-02 · Hủy đồng thời với tạo đề nghị ghép

**P0** · Tích hợp

**Chuẩn bị** — Hàng đợi đánh đơn thường trên môi trường thử độc lập. A và B đang tìm trận, chưa ai xác nhận.

1. Tại lúc tạo đề nghị, gửi hủy từ A trước khi hai bên xác nhận.
   - **Cần đạt** — Không khởi chạy trận. A được giải phóng, B thoát trạng thái chờ A.
2. Cho A tham gia hàng đợi mới, chuyển tới sau hạn đề nghị cũ.
   - **Cần đạt** — Chỉ một mục tìm trận của A, không có trận hoặc lịch sử từ đề nghị cũ.

<a id="tc-D05-03"></a>
### D05-03 · Từ chối và hết thời gian xác nhận

**P1** · Đầu cuối

**Chuẩn bị** — Hàng đợi đánh đơn thường trên môi trường thử độc lập. Thời hạn xác nhận thử 15 giây.

1. A xác nhận, B từ chối. Quan sát hai bên rồi ghép lại.
   - **Cần đạt** — Không tạo trận, hai người không bị khóa trong đề nghị. Lượt mới có bộ đếm riêng.
2. Lần sau A xác nhận, B không phản hồi trong 16 giây.
   - **Cần đạt** — Đề nghị hết hạn, không có kết quả hoặc phạt thua trận, A có thể tìm lại.

<a id="tc-D05-04"></a>
### D05-04 · Không ghép người trong phòng riêng và trận đang chạy

**P0** · Tích hợp

**Chuẩn bị** — Hàng đợi đánh đơn thường trên môi trường thử độc lập, tính năng bot thay người đang bật. A và B ở phòng riêng, C tìm thường một mình.

1. C chờ qua thời gian mở rộng tìm đối thủ.
   - **Cần đạt** — Không lấy A hoặc B khỏi phòng. C được đề nghị một trận với tài khoản bot, và từ chối được như với người thật.
2. A và B bắt đầu đấu. Thử tìm thường bằng tài khoản A trên máy thứ hai.
   - **Cần đạt** — Yêu cầu bị từ chối, A chỉ có một trận đang hoạt động và không có mục tìm thường.

<a id="task-D06"></a>
## D06 · Kết nối lại, bỏ trận, lịch sử

<a id="tc-D06-01"></a>
### D06-01 · Nối lại sau 5 giây khi đang giữ cầu giao

**P0** · Tích hợp

**Chuẩn bị** — A đấu B, thời hạn giữ ghế thử 30 giây theo đồng hồ máy chủ. A ở ghế 1 và đang giữ cầu giao. Có nhật ký máy chủ.

1. Ngắt kết nối A, giữ B online.
   - **Cần đạt** — Máy chủ ghi nhận A mất kết nối và giữ liên kết ghế 1 với A hoặc kết quả đã chốt. B không bị đẩy ra ngoài.
2. Sau 5 giây kết nối lại cùng phiên và đối chiếu trạng thái đầy đủ.
   - **Cần đạt** — Đúng trận, ghế, tỷ số, người giao hoặc người thắng trên hai máy. A vẫn giữ ghế giao hợp lệ theo trạng thái mới, không sinh thêm lượt giao.

<a id="tc-D06-02"></a>
### D06-02 · Nối lại sau 25 giây khi đang đánh giữa pha

**P0** · Tích hợp

**Chuẩn bị** — A đấu B, thời hạn giữ ghế thử 30 giây theo đồng hồ máy chủ. A ở ghế 1 và đang đánh giữa pha. Có nhật ký máy chủ.

1. Ngắt kết nối A, giữ B online.
   - **Cần đạt** — Máy chủ ghi nhận A mất kết nối và giữ liên kết ghế 1 với A hoặc kết quả đã chốt. B không bị đẩy ra ngoài.
2. Sau 25 giây kết nối lại cùng phiên và đối chiếu trạng thái đầy đủ.
   - **Cần đạt** — Đúng trận, ghế, tỷ số, người giao hoặc người thắng trên hai máy. Nếu pha đã kết thúc, máy A nhận pha mới. Không phục hồi cầu đã rơi.

<a id="tc-D06-03"></a>
### D06-03 · Nối lại sau 5 giây khi vừa chốt điểm cuối

**P0** · Tích hợp

**Chuẩn bị** — A đấu B, thời hạn giữ ghế thử 30 giây theo đồng hồ máy chủ. A ở ghế 1 và vừa chốt điểm cuối. Có nhật ký máy chủ.

1. Ngắt kết nối A, giữ B online.
   - **Cần đạt** — Máy chủ ghi nhận A mất kết nối và giữ liên kết ghế 1 với A hoặc kết quả đã chốt. B không bị đẩy ra ngoài.
2. Sau 5 giây kết nối lại cùng phiên và đối chiếu trạng thái đầy đủ.
   - **Cần đạt** — Đúng trận, ghế, tỷ số, người giao hoặc người thắng trên hai máy. Hiển thị đúng màn kết quả và một bản ghi trận. Không tạo trận hoặc điểm mới.

<a id="tc-D06-04"></a>
### D06-04 · Quá hạn giữ ghế và bỏ trận chủ động

**P0** · Tích hợp

**Chuẩn bị** — Trận online A gặp B có lịch sử và nhật ký kết quả. Hai trận thử riêng, hạn 30 giây, chưa có điểm cuối.

1. Trận 1 ngắt A trong 35 giây rồi kết nối lại hai lần.
   - **Cần đạt** — Đúng một kết quả xử thua A do quá hạn. A không thể tiếp tục trận cũ.
2. Trận 2 A chọn rời, hủy ở cảnh báo rồi chọn lại và xác nhận.
   - **Cần đạt** — Hủy không kết thúc trận. Sau xác nhận ghi đúng một lần bỏ trận chủ động, B nhận kết quả.

<a id="tc-D06-05"></a>
### D06-05 · Sự cố dịch vụ khác với người chơi rời trận

**P0** · Tích hợp

**Chuẩn bị** — Trận online A gặp B có lịch sử và nhật ký kết quả. Không ai chủ động rời, đang hòa 8–8.

1. Kích hoạt mô phỏng sự cố máy chủ không thể tiếp tục trận, khôi phục dịch vụ.
   - **Cần đạt** — Trận được ghi hủy do dịch vụ, không xử thua A hay B.
2. Mở lịch sử và kiểm tra quyền tìm trận của cả hai.
   - **Cần đạt** — Không bị phạt, không đổi chuỗi thắng hoặc hạng. Cả hai được tìm trận mới.

<a id="tc-D06-06"></a>
### D06-06 · Lịch sử chính xác khi lưu kết quả lặp

**P0** · Tích hợp

**Chuẩn bị** — Trận online A gặp B có lịch sử và nhật ký kết quả. Bản ghi mẫu A thắng 11–7, pha dài nhất 9 chạm, A đập 155 km/h, B 141 km/h, thời lượng 180 giây.

1. Gửi cùng sự kiện kết thúc hai lần và đăng nhập lại.
   - **Cần đạt** — Mỗi người thấy một trận cùng ID, đúng đối thủ, điểm, pha dài và thời lượng.
2. Đối chiếu thành tích từng người với các sự kiện đánh.
   - **Cần đạt** — A có 155 và B có 141 km/h. Số trận và số thắng chỉ tăng một lần cho người tương ứng.

<a id="task-D07"></a>
## D07 · Nhắn tin và Quick Chat

<a id="tc-D07-01"></a>
### D07-01 · Cô lập phòng và kết thúc nhận tin khi rời

**P0** · Đầu cuối

**Chuẩn bị** — Ba tài khoản A, B, C đã đăng nhập, chat trên máy chủ thử. A, B trong phòng P. C ở sảnh.

1. A gửi "P-01" vào P. C tìm kênh P để đọc và gửi.
   - **Cần đạt** — Chỉ thành viên thấy P-01. C không được đọc lịch sử hoặc gửi vào P.
2. B rời rồi A gửi "P-02". Kiểm tra thông báo và danh sách kênh trên B.
   - **Cần đạt** — B không nhận P-02 hoặc thông báo của phòng đã rời.

<a id="tc-D07-02"></a>
### D07-02 · Tin riêng, tắt tiếng và chặn

**P0** · Đầu cuối

**Chuẩn bị** — Ba tài khoản A, B, C đã đăng nhập, chat trên máy chủ thử. A và B cho phép nhắn riêng.

1. A nhắn B, B tắt âm báo rồi A gửi tiếp.
   - **Cần đạt** — Tin chỉ đến B và A, C không thấy. B không nghe âm báo sau khi tắt.
2. B chặn A, A nhắn thêm rồi B mở lại cuộc trò chuyện.
   - **Cần đạt** — Không có tin mới từ A sau khi bị chặn và không có thông báo.

<a id="tc-D07-03"></a>
### D07-03 · Gõ tiếng Việt không điều khiển nhân vật

**P1** · Đầu cuối

**Chuẩn bị** — Ba tài khoản A, B, C đã đăng nhập, chat trên máy chủ thử. A đang trong trận gặp B, C đang đánh trận khác.

1. Mở chat trận trên A, gõ "WASD Q E bỏ nhỏ" bằng bộ gõ tiếng Việt, bấm Enter.
   - **Cần đạt** — Không phát sinh lệnh di chuyển, nhảy, đập hoặc nhoài. B nhận đúng nội dung một lần, C không nhận.
2. Đóng chat, giữ W rồi nhả.
   - **Cần đạt** — A tiến và dừng đúng một lần, không có lệnh cũ bị phát lại.

<a id="tc-D07-04"></a>
### D07-04 · Quick Chat trên hai loại thiết bị

**P1** · Thủ công

**Chuẩn bị** — Ba tài khoản A, B, C đã đăng nhập, chat trên máy chủ thử. A dùng PC, B dùng mobile, đang trong trận đơn.

1. Dùng lần lượt Hay lắm, Xin lỗi, Cố lên và GG ở kênh trận, chờ hết thời gian giới hạn giữa hai tin.
   - **Cần đạt** — B thấy đúng nội dung theo thứ tự, mỗi câu một lần, không cần mở bàn phím.
2. B trả lời GG qua nút chạm rồi thực hiện giao cầu.
   - **Cần đạt** — A nhận GG, thao tác chạm chat không tự giao cầu, cú giao sau đó vẫn thực hiện được.

<a id="tc-D07-05"></a>
### D07-05 · Giới hạn tần suất theo người gửi

**P0** · Tích hợp

**Chuẩn bị** — Ba tài khoản A, B, C đã đăng nhập, chat trên máy chủ thử. Thiết lập tối đa 3 tin mỗi 10 giây, tài khoản A và B có quyền gửi.

1. A gửi 4 tin trong một giây, B gửi một tin.
   - **Cần đạt** — Ba tin đầu của A và tin của B được phát. Tin thứ tư của A bị giới hạn và có phản hồi.
2. Sau 11 giây A gửi một tin mới.
   - **Cần đạt** — Tin mới hiển thị đúng một lần. Tin từng bị chặn không được phát bù.

<a id="tc-D07-06"></a>
### D07-06 · Duyệt báo cáo trước khi mở kênh chung

**P0** · Đầu cuối

**Chuẩn bị** — Ba tài khoản A, B, C đã đăng nhập, chat trên máy chủ thử. Kênh chung chỉ bật cho nhóm thử A, B và người duyệt. C ngoài nhóm.

1. A gửi tin đánh dấu thử. B báo cáo tin, người duyệt xử lý trong hàng chờ.
   - **Cần đạt** — Báo cáo chứa đúng ID tin, tác giả và lý do. Xử lý đổi trạng thái đúng báo cáo, C chưa thấy kênh.
2. Bật kênh chung cho A, B, C rồi C gửi tin mới.
   - **Cần đạt** — Cả ba nhận tin mới đúng một lần. C không xem được hàng chờ duyệt.

<a id="task-D08"></a>
## D08 · Nghiệm thu Beta đánh đơn

<a id="tc-D08-01"></a>
### D08-01 · Nghiệm thu 20 trận chéo nền tảng

**P0** · Đầu cuối

**Chuẩn bị** — Beta thử với PC Chrome, Android Chrome và iPhone Safari. Có hai tài khoản và nhật ký máy chủ.

1. Chơi 10 trận phòng riêng PC với Android, đổi bên và xen kẽ 11/21 điểm.
   - **Cần đạt** — 10/10 trận cùng tỷ số, người thắng và một bản ghi mỗi ID trên hai máy và máy chủ.
2. Chơi 10 trận thường PC với iPhone, đổi bên và tái kết nối một lần ở trận thứ 5.
   - **Cần đạt** — 10/10 trận thường có kết quả thống nhất. Tổng 20 ID khác nhau, không sai lịch sử khi vào lại.

<a id="tc-D08-02"></a>
### D08-02 · Quyền hồ sơ và quyền thao tác từng ghế

**P0** · Tích hợp

**Chuẩn bị** — Beta thử với PC Chrome, Android Chrome và iPhone Safari. B ẩn hồ sơ, A không phải chủ hồ sơ hoặc quản trị viên. Có bộ kiểm thử quyền theo phiên.

1. Đối chiếu quyền đọc mục riêng và cập nhật avatar của B bằng phiên A, rồi bằng phiên B.
   - **Cần đạt** — A không có quyền, B cập nhật được. Giá trị cuối chỉ phản ánh lựa chọn của B.
2. Trong trận A giao, gửi qua bộ kiểm thử lệnh giao của B và lệnh A ngoài lượt sau khi pha kết thúc.
   - **Cần đạt** — Máy chủ bỏ cả hai lệnh sai trạng thái, ghi nguyên nhân, không phát sinh lượt giao hay điểm mới.

<a id="tc-D08-03"></a>
### D08-03 · Lỗi lưu và quay lại bản dịch vụ trước

**P0** · Tích hợp

**Chuẩn bị** — Beta thử với PC Chrome, Android Chrome và iPhone Safari. Môi trường thử có bản cũ tương thích, bản mới và kho kết quả sao lưu.

1. Giả lập mất phản hồi ghi khi chốt 11–9. Khôi phục kết nối rồi thử lưu lại cùng mã trận.
   - **Cần đạt** — Có cảnh báo kèm mã trận, đúng một kết quả 11–9 sau phục hồi.
2. Chuyển dịch vụ về bản cũ, kiểm tra lịch sử và chơi thêm trận mới.
   - **Cần đạt** — Trận 11–9 vẫn đọc được đúng một lần, trận mới lưu được với ID riêng.

<a id="tc-D08-04"></a>
### D08-04 · Tắt riêng chat, ghép trận và toàn bộ online

**P0** · Đầu cuối

**Chuẩn bị** — Beta thử với PC Chrome, Android Chrome và iPhone Safari. Tính năng ban đầu đều bật, hai người ở sảnh.

1. Tắt chat rồi thử ghép. Sau đó bật lại chat, tắt ghép và mở phòng riêng.
   - **Cần đạt** — Khi tắt chat vẫn ghép được. Khi tắt ghép, kênh chat và phòng riêng vẫn hoạt động.
2. Tắt toàn bộ online và mở đấu bot 11 điểm.
   - **Cần đạt** — Sảnh báo trạng thái dịch vụ nhưng vẫn chơi bot đến kết quả, không cần đăng nhập.

<a id="task-D09"></a>
## D09 · Bot thay người khi tìm trận

<a id="tc-D09-01"></a>
### D09-01 · Một mình tìm trận ở cả bốn hàng chờ

**P0** · Đầu cuối

**Chuẩn bị** — Tính năng bot thay người đang bật, có 60 tài khoản bot. Chỉ có tài khoản A đang online.

1. A lần lượt tìm Đấu thường đơn, Đấu thường đôi, Xếp hạng đơn và Xếp hạng đôi.
   - **Cần đạt** — Mỗi lần có đề nghị trận sau 8–20 giây. Các đối thủ và đồng đội nhận trận sau 1–5 giây.
2. A nhận trận và đánh tới điểm cuối.
   - **Cần đạt** — Trận đủ ghế, điểm chạy đúng luật. Kết quả vào lịch sử của A đúng một lần.

<a id="tc-D09-02"></a>
### D09-02 · Người thật luôn được ghép trước bot

**P0** · Tích hợp

**Chuẩn bị** — A và B cùng tìm đơn thường, điểm trình độ chênh 800. C, D, E cùng tìm đôi thường.

1. Chờ tới khi hạn chờ của A hoặc C kết thúc.
   - **Cần đạt** — A gặp B. C, D, E ở cùng một trận, chỉ một ghế là bot.
2. Cho F tìm đơn thường khi không còn ai chờ.
   - **Cần đạt** — F gặp bot sau hạn chờ của mình.

<a id="tc-D09-03"></a>
### D09-03 · Hai người bạn tìm trận đôi khi không có đối thủ

**P0** · Tích hợp

**Chuẩn bị** — A và B lập đội đôi. Không có ai khác đang tìm.

1. A bấm tìm đối thủ và chờ hết hạn, cả hai nhận trận.
   - **Cần đạt** — A và B cùng phía, hai ghế bên kia là tài khoản bot khác nhau.
2. B mất mạng khi đối thủ đang nhận trận, rồi tìm lại sau khi có mạng.
   - **Cần đạt** — Không có trận ma và không mất điểm. Hai tài khoản bot kia lại sẵn sàng cho trận khác.

<a id="tc-D09-04"></a>
### D09-04 · Điểm hạng khi gặp bot

**P0** · Tích hợp

**Chuẩn bị** — A đã phân hạng 1540 điểm. Có bot điểm sức 1500 và 1600.

1. A thắng bot 1500 rồi thua bot 1600 trong Xếp hạng.
   - **Cần đạt** — Điểm của A đổi đúng công thức Elo theo điểm sức của từng bot, mỗi trận một lần.
2. Mở bảng xếp hạng điểm, bảng tốc độ đập và bảng thưởng mùa.
   - **Cần đạt** — Không có tài khoản bot nào. Thứ hạng của người thật không bị bot chiếm.

<a id="tc-D09-05"></a>
### D09-05 · Game không cho biết đối thủ là bot

**P0** · Tích hợp

**Chuẩn bị** — Một trận toàn người thật và một trận có bot, cùng loại hàng chờ.

1. Ghi mọi tin máy chủ gửi về máy A trong hai trận, từ tìm trận tới sau kết quả.
   - **Cần đạt** — Hai trận có cùng loại tin, cùng các trường. Không có dấu bot, ID bằng 0 hay tên “Máy”.
2. Mở lịch sử, hồ sơ đối thủ và bản xem lại, rồi tìm trong mã của trang.
   - **Cần đạt** — Không nơi nào cho biết đối thủ là bot hay online có dùng bot.

<a id="tc-D09-06"></a>
### D09-06 · Mười mức bot xếp đúng thứ tự

**P1** · Hiệu năng

**Chuẩn bị** — Mô phỏng không đồ họa, seed cố định, cả đơn và đôi.

1. Cho mỗi mức đấu với mức ngay dưới nó.
   - **Cần đạt** — Mức nào cũng thắng quá nửa số trận trước mức ngay dưới, ở cả hai thể thức.
2. Cho mức 10 đấu với bot Khó, rồi chạy lại các trận offline có seed cũ.
   - **Cần đạt** — Mức 10 thắng ít nhất 60% số trận. Trận offline giống hệt trước khi thêm mức.

<a id="tc-D09-07"></a>
### D09-07 · Sức bot theo kịp người chơi

**P1** · Hiệu năng

**Chuẩn bị** — Người chơi mô phỏng có sức cố định, nằm trong dải của mười mức, chưa có trận nào.

1. Đánh 20 trận làm quen với bot do máy chủ chọn.
   - **Cần đạt** — Bot mạnh dần khi người chơi thắng liên tiếp và nhẹ dần khi thua liên tiếp.
2. Đánh tiếp và tính tỷ lệ thắng.
   - **Cần đạt** — Người chơi thắng 35–50% số trận.

<a id="tc-D09-08"></a>
### D09-08 · Đấu lại, hết chỗ và tắt bot

**P1** · Tích hợp

**Chuẩn bị** — Đấu thường với bot. Giới hạn phòng và số tài khoản bot đặt nhỏ cho môi trường thử.

1. Sau trận, A bấm Đấu lại nhiều lần qua nhiều trận.
   - **Cần đạt** — Bot có lúc đồng ý, có lúc rời phòng. Trận đấu lại có ID mới và đổi phía sân.
2. Cho hết bot rảnh, hết phòng, rồi tắt tính năng.
   - **Cần đạt** — A chờ tiếp như khi chưa có bot, không có lỗi. Trận đang đánh không bị cắt.

<a id="tc-D09-09"></a>
### D09-09 · Tạo tài khoản bot trong Jbam

**P0** · Tích hợp

**Chuẩn bị** — Cơ sở dữ liệu Jbam thử có người dùng và thành viên thật.

1. Chạy lệnh tạo tài khoản hai lần.
   - **Cần đạt** — Có đúng 60 tài khoản, 6 cho mỗi mức, tên không trùng nhau hay trùng người dùng khác. Số thành viên của shop không đổi.
2. Thử đăng nhập bằng tài khoản bot và đọc hồ sơ của nó bằng tài khoản thường.
   - **Cần đạt** — Không đăng nhập được. Hồ sơ không có dấu bot.

<a id="task-E01"></a>
## E01 · Luật đánh đôi

<a id="tc-E01-01"></a>
### E01-01 · Giữ quyền giao và đổi ô theo điểm

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesRules.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. A1 bắt đầu giao.

1. A1 giao chéo cho B1. Đội A thắng pha.
   - **Cần đạt** — Tỷ số 1–0, A1 tiếp tục giao bên trái cho B2, A2 sang phải. B giữ nguyên ô.
2. Đội A thắng pha tiếp.
   - **Cần đạt** — Tỷ số 2–0, A1 trở về phải giao B1. Không chuyển sang A2.

<a id="tc-E01-02"></a>
### E01-02 · Đổi quyền giao luân phiên đủ bốn người

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesRules.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. A1 giao bên phải.

1. Cho B thắng pha thứ nhất và A thắng pha thứ hai.
   - **Cần đạt** — Lần lượt 0–1 do B2 giao bên trái cho A2, rồi 1–1 do A2 giao bên trái cho B2. Không đổi ô khi vừa giành quyền.
2. Cho B rồi A lần lượt thắng một pha.
   - **Cần đạt** — Lần lượt 1–2 B1 giao bên phải cho A1, rồi 2–2 A1 giao bên phải cho B1.

<a id="tc-E01-03"></a>
### E01-03 · Sai người nhận giao và quyền đón trong pha

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesRules.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. A1 giao hợp lệ cho B1 ở hai trận độc lập.

1. Trận đầu để B2 đánh trả quả giao trước B1.
   - **Cần đạt** — Một lỗi sai người nhận, A dẫn 1–0 và không có cú trả hợp lệ từ B2.
2. Trận sau B1 trả giao, A2 đánh qua rồi B2 trả.
   - **Cần đạt** — Cả ba cú hợp lệ. Sau lần đỡ giao đúng, B2 có quyền đánh cho đội B.

<a id="tc-E01-04"></a>
### E01-04 · Biên dọc đôi rộng hơn đơn ở hai phía

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesRules.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. Kiểm tra theo tọa độ mét với biên phụ bằng 0.

1. Trên cả hai nửa sân ở |z| = 4, xét x bằng ±2,80 và ±3,05.
   - **Cần đạt** — Mọi điểm trên trong sân đôi, ngoài sân đơn. Điểm ngay trên vạch đôi vẫn hợp lệ.
2. Kiểm tra ±3,051 rồi ±2,59 và chạy lại các ca biên sân đơn hiện có.
   - **Cần đạt** — ±3,051 ngoài cả hai. ±2,59 trong cả hai. Các ca sân đơn giữ nguyên kết quả.

<a id="tc-E01-05"></a>
### E01-05 · Vạch giao dài và biên cuối sân đôi

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesRules.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. Dùng cả hai hướng, |x| = 1 thuộc đúng ô chéo và biên phụ bằng 0.

1. Kiểm tra giao đôi với |z| lần lượt 1,979 / 1,98 / 5,94 / 5,941 / 6,70.
   - **Cần đạt** — Kết quả theo thứ tự ngoài, trong, trong, ngoài, ngoài ô giao.
2. Sau khi trả giao, kiểm tra pha đôi với |z| = 5,941 / 6,70 / 6,701.
   - **Cần đạt** — Hai điểm đầu trong sân và điểm cuối ngoài sân. Không áp dụng vạch giao dài cho pha đang đánh.

<a id="tc-E01-06"></a>
### E01-06 · Ô giao chéo khi đảo góc nhìn

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesRules.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. Cả hai bên lần lượt làm bên giao ở các trạng thái độc lập.

1. Ở điểm chẵn, A giao từ phải đến (-1, -3), B giao từ phải đến (1, 3). Kiểm tra cả hai đích phản chiếu ngang.
   - **Cần đạt** — Hai đích ban đầu hợp lệ. Hai đích đảo dấu x sai ô.
2. Ở điểm lẻ, chuyển giao sang trái rồi lặp lại.
   - **Cần đạt** — Kết quả đảo ngược, chỉ đích (1, -3) cho A và (-1, 3) cho B hợp lệ.

<a id="task-E02"></a>
## E02 · Bốn người và camera

<a id="tc-E02-01"></a>
### E02-01 · Đồng đội cùng vung trong một tick

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesContact.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. Cầu đang hướng về A, cả hai vợt đều trong vùng chạm.

1. Mô phỏng A2 chạm ở 2 ms, A1 ở 5 ms trong cùng tick 8,33 ms.
   - **Cần đạt** — Chỉ ghi A2 là người chạm, một sự kiện đánh và một quỹ đạo trả cầu.
2. Đảo thứ tự duyệt hai người rồi chạy lại cùng dữ liệu.
   - **Cần đạt** — Vẫn là A2, cùng hướng và tốc độ, không tạo lỗi chạm hai lần do lần vung cạnh tranh.

<a id="tc-E02-02"></a>
### E02-02 · Hòa thời điểm tiếp xúc

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesContact.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. Hai vợt cùng chạm hợp lệ ở 3 ms. Chốt quy tắc thử ưu tiên slotId nhỏ hơn.

1. Chạy mô phỏng với thứ tự [A1, A2] rồi [A2, A1].
   - **Cần đạt** — Cả hai lần chỉ A1 được chọn.
2. Phát lại 20 lần với thứ tự khởi tạo thay đổi.
   - **Cần đạt** — 20/20 lần cùng người đánh, một sự kiện và cùng trạng thái cầu sau tick.

<a id="tc-E02-03"></a>
### E02-03 · Hai lần chạm riêng biệt cùng đội

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesContact.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. A1 vừa đánh cầu, chưa chạm lưới hoặc vợt đội B.

1. Sang tick khác A2 chạm cầu trước khi qua lưới.
   - **Cần đạt** — Trọng tài ghi lỗi chạm liên tiếp, B có đúng một điểm.
2. Tiếp tục mô phỏng đến khi cầu rơi và lượt giao mới sẵn sàng.
   - **Cần đạt** — Không cộng điểm thứ hai. B giao đúng người theo tỷ số 0–1.

<a id="tc-E02-04"></a>
### E02-04 · Chạm thân trước vợt và giới hạn di chuyển

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesContact.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. A2 ở phía trước A1, đường cầu từ B cắt thân A2 trước mặt vợt A1.

1. Đưa cầu qua vị trí A2 rồi tới vợt A1.
   - **Cần đạt** — Pha kết thúc khi chạm thân A2, không có cú đánh xuyên người của A1. B nhận một điểm.
2. Trong pha tiếp, cho cả bốn người di chuyển hướng qua lưới.
   - **Cần đạt** — Không ai vượt sang nửa sân đối phương. Bóng đổ và vùng va chạm theo từng người.

<a id="tc-E02-05"></a>
### E02-05 · Kiểm tra camera từ bốn ghế

**P1** · Thủ công · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesSeatMarkers.test.ts)

**Chuẩn bị** — A1, A2 phía gần đấu B1, B2 phía xa. Ở 0–0, A1 và B1 đứng ô phải theo hướng nhìn của họ. Cả bốn chọn Kai, hai đội có dấu màu khác nhau.

1. Mở góc nhìn từng ghế ở pha giao rồi chuyển quyền.
   - **Cần đạt** — Mỗi máy theo đúng người cục bộ, phân biệt đồng đội và người giao cả trước và sau chuyển quyền.
2. Cho đồng đội đi qua giữa camera và điểm đón rồi rời khỏi tầm che.
   - **Cần đạt** — Người che mờ đi, cầu và vị trí đón vẫn rõ. Người đó hiện bình thường sau khi rời.

<a id="task-E03"></a>
## E03 · AI đồng đội và đấu đôi với bot

<a id="tc-E03-01"></a>
### E03-01 · Một người và ba bot hoàn tất cả hai thể thức

**P0** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesTeamplay.test.ts)

**Chuẩn bị** — A1 là người chơi, A2, B1 và B2 là bot. Ghi được mục tiêu di chuyển và chủ đích đón cầu. Đặt mức Vừa trước trận.

1. Đánh hết trận 11 điểm rồi đấu lại chọn 21 điểm từ sảnh.
   - **Cần đạt** — Trận đầu có người thắng hợp lệ, tối đa 15. Trận thứ hai bắt đầu 0–0 với đủ ba bot.
2. Đánh hết trận 21, kiểm tra chuỗi đổi quyền giao.
   - **Cần đạt** — Có kết quả hợp lệ, tối đa 30. Không lượt nào thiếu người giao hoặc nhận.

<a id="tc-E03-02"></a>
### E03-02 · Chuyển đội hình tấn công và phòng thủ

**P1** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesTeamplay.test.ts)

**Chuẩn bị** — A1 là người chơi, A2, B1 và B2 là bot. Ghi được mục tiêu di chuyển và chủ đích đón cầu. Đặt B1 cuối sân sẵn sàng đập và B2 giữa sân.

1. Cho B1 đập, A1 đỡ ngắn rồi B2 nâng cầu cao cho A1 tấn công.
   - **Cần đạt** — Khi B1 đập, B2 bảo vệ trước lưới. Lúc A1 chuẩn bị đập, hai bot B nhận hai vùng trái và phải riêng.
2. A1 bỏ nhỏ sang vùng gần B2 rồi tạt về phía B1.
   - **Cần đạt** — Vai đón đổi theo bên tới kịp, bot còn lại di chuyển bọc lót, không đứng chờ cùng điểm.

<a id="tc-E03-03"></a>
### E03-03 · Hai mươi quả giữa sân

**P1** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesTeamplay.test.ts)

**Chuẩn bị** — A1 là người chơi, A2, B1 và B2 là bot. Ghi được mục tiêu di chuyển và chủ đích đón cầu. Bật ghi lại, cố định 20 quả trong tầm ít nhất một bot B, gồm 10 quả lệch trái và 10 lệch phải.

1. Cấp đủ 20 quả, ghi người có thể tới, người được chọn và số lệnh vung mỗi quả.
   - **Cần đạt** — Có đủ 20 bản ghi kèm lý do từng lần bỏ cầu hoặc tranh cầu. Mỗi quả có đúng một người chịu trách nhiệm.
2. Phát lại các quả hai bot đến sát nhau và so nhật ký tiếp xúc.
   - **Cần đạt** — Không có quả nào tạo hai cú trả cho một lần đón. Lỗi đánh hụt tách riêng khỏi lỗi phân công.

<a id="tc-E03-04"></a>
### E03-04 · Bot phản ứng với ba lệnh phối hợp

**P1** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/DoublesTeamplay.test.ts)

**Chuẩn bị** — A1 là người chơi, A2, B1 và B2 là bot. Ghi được mục tiêu di chuyển và chủ đích đón cầu. Ba pha độc lập, đủ thời gian để A2 đổi vị trí.

1. A1 trong tầm với nói Để tôi ở pha một, Tôi thủ ở pha hai.
   - **Cần đạt** — Pha một A2 nhường điểm đón và che phần còn lại. Pha hai A2 chuyển sang hỗ trợ phía trước.
2. Pha ba A1 nói Lên lưới rồi hoàn tất pha.
   - **Cần đạt** — A2 nhận vị trí trước lưới, lượt giao tiếp theo dùng đúng ô giao và không giữ lệnh cũ.

<a id="task-E04"></a>
## E04 · Phòng đôi, tổ đội và chat đội

<a id="tc-E04-01"></a>
### E04-01 · Phòng riêng 1 người thật và 3 bot

**P0** · Đầu cuối

**Chuẩn bị** — Phòng đôi riêng 11 điểm, chủ là A1. Ghế người thật gồm A1. Ghế bot dự kiến gồm A2, B1, B2.

1. Mời đủ người, chọn lấp các ghế trống bằng bot nếu còn chỗ, xác nhận sẵn sàng.
   - **Cần đạt** — Chính xác bốn ghế, mỗi bên hai người, đúng danh tính và loại điều khiển từng ghế đã định. Không tự thay người thật bằng bot.
2. Chơi đến kết quả, kiểm tra số người và điểm hai đội khi trở về phòng.
   - **Cần đạt** — Điểm cuối thống nhất trên mọi máy khách, đúng người thuộc đội thắng, không phát sinh rank. Người thật giữ ghế nếu chưa rời phòng.

<a id="tc-E04-02"></a>
### E04-02 · Phòng riêng 2 người thật và 2 bot

**P0** · Đầu cuối

**Chuẩn bị** — Phòng đôi riêng 11 điểm, chủ là A1. Ghế người thật gồm A1, A2. Ghế bot dự kiến gồm B1, B2.

1. Mời đủ người, chọn lấp các ghế trống bằng bot nếu còn chỗ, xác nhận sẵn sàng.
   - **Cần đạt** — Chính xác bốn ghế, mỗi bên hai người, đúng danh tính và loại điều khiển từng ghế đã định. Không tự thay người thật bằng bot.
2. Chơi đến kết quả, kiểm tra số người và điểm hai đội khi trở về phòng.
   - **Cần đạt** — Điểm cuối thống nhất trên mọi máy khách, đúng người thuộc đội thắng, không phát sinh rank. Người thật giữ ghế nếu chưa rời phòng.

<a id="tc-E04-03"></a>
### E04-03 · Phòng riêng 3 người thật và 1 bot

**P0** · Đầu cuối

**Chuẩn bị** — Phòng đôi riêng 11 điểm, chủ là A1. Ghế người thật gồm A1, A2, B1. Ghế bot dự kiến gồm B2.

1. Mời đủ người, chọn lấp các ghế trống bằng bot nếu còn chỗ, xác nhận sẵn sàng.
   - **Cần đạt** — Chính xác bốn ghế, mỗi bên hai người, đúng danh tính và loại điều khiển từng ghế đã định. Không tự thay người thật bằng bot.
2. Chơi đến kết quả, kiểm tra số người và điểm hai đội khi trở về phòng.
   - **Cần đạt** — Điểm cuối thống nhất trên mọi máy khách, đúng người thuộc đội thắng, không phát sinh rank. Người thật giữ ghế nếu chưa rời phòng.

<a id="tc-E04-04"></a>
### E04-04 · Phòng riêng 4 người thật và 0 bot

**P0** · Đầu cuối

**Chuẩn bị** — Phòng đôi riêng 11 điểm, chủ là A1. Ghế người thật gồm A1, A2, B1, B2. Ghế bot dự kiến gồm không có.

1. Mời đủ người, chọn lấp các ghế trống bằng bot nếu còn chỗ, xác nhận sẵn sàng.
   - **Cần đạt** — Chính xác bốn ghế, mỗi bên hai người, đúng danh tính và loại điều khiển từng ghế đã định. Không tự thay người thật bằng bot.
2. Chơi đến kết quả, kiểm tra số người và điểm hai đội khi trở về phòng.
   - **Cần đạt** — Điểm cuối thống nhất trên mọi máy khách, đúng người thuộc đội thắng, không phát sinh rank. Người thật giữ ghế nếu chưa rời phòng.

<a id="tc-E04-05"></a>
### E04-05 · Đổi ghế không làm lộ tin đội

**P0** · Đầu cuối

**Chuẩn bị** — A1 và A2 thuộc đội A, B1 và B2 thuộc đội B trong phòng đôi. Bốn người thật đã vào phòng, chủ cho phép đổi đội trước trận.

1. A1 gửi tin đội "A-cũ", B1 gửi "B-cũ". Sau đó A2 và B2 đồng ý đổi đội.
   - **Cần đạt** — Tin cũ chỉ tới thành viên đội tương ứng lúc gửi. Hai người vừa đổi không được cấp lịch sử đội mới trước lúc vào. Trạng thái sẵn sàng bị xóa.
2. A1 và B1 gửi "A-mới" và "B-mới" trên kênh đội.
   - **Cần đạt** — B2 chỉ nhận A-mới, A2 chỉ nhận B-mới. Người ở đội cũ không còn nhận thông báo sai đội.

<a id="tc-E04-06"></a>
### E04-06 · Tin đội trong trận và trở lại đúng ghế

**P0** · Đầu cuối

**Chuẩn bị** — A1 và A2 thuộc đội A, B1 và B2 thuộc đội B trong phòng đôi. Bốn máy đang đấu, giữ ghế 30 giây.

1. Ngắt máy A2 đúng 25 giây, sau đó vào lại bằng cùng tài khoản.
   - **Cần đạt** — A2 về đúng ghế, đúng đội, tỷ số, người giao và vị trí theo trạng thái hiện tại. Không thêm người thứ năm.
2. A2 gửi Quick Chat Tôi thủ qua kênh đội rồi B1 gửi GG qua kênh trận.
   - **Cần đạt** — Chỉ đội A thấy Tôi thủ. Bốn máy nhận GG một lần, không đổi thứ tự giao.

<a id="task-E05"></a>
## E05 · Nghiệm thu đấu đôi

<a id="tc-E05-01"></a>
### E05-01 · Mười trận ghép lẻ và theo cặp

**P0** · Đầu cuối

**Chuẩn bị** — Bốn tài khoản thử, hai máy tính và hai điện thoại, hàng đợi thường đánh đôi. Nhật ký máy chủ có ID trận, đội, người giao từng pha.

1. Cho bốn người xếp hàng lẻ, chơi 5 trận. Đổi thiết bị theo ghế giữa các trận.
   - **Cần đạt** — 5/5 trận khởi tạo hai đội đủ ghế, không kẹt giao, tỷ số và người thắng khớp trên bốn máy.
2. Mời bạn thành hai tổ đội. Thử từ chối rồi mời lại và xác nhận, ghép thêm 5 trận.
   - **Cần đạt** — Từ chối không tạo tổ đội. Sau xác nhận, mỗi cặp luôn cùng đội. Tổng 10 ID trận riêng, 10/10 kết quả và thứ tự người giao ở bốn máy trùng máy chủ.

<a id="tc-E05-02"></a>
### E05-02 · Tiếp xúc sát nhau trên PC và điện thoại

**P0** · Tích hợp

**Chuẩn bị** — Bốn tài khoản thử, hai máy tính và hai điện thoại, hàng đợi thường đánh đôi. A1 trên PC, A2 trên điện thoại. Giả lập RTT 40 ms và 100 ms, cùng cấu hình hỗ trợ.

1. Đặt thời điểm tiếp xúc hợp lệ do mô phỏng máy chủ tính cho A2 sớm hơn A1 2 ms dù lệnh A1 đến trước.
   - **Cần đạt** — Chỉ A2 đánh trúng. Bốn máy nhận cùng sự kiện và một quỹ đạo, không đổi người đánh theo tốc độ vẽ.
2. Đảo thiết bị, giữ nguyên thứ tự tiếp xúc và thử lại khi camera bị đồng đội che.
   - **Cần đạt** — A2 vẫn chạm trước. Hỗ trợ hướng ngắm không mở rộng vùng chạm. Camera giữ điểm đón nhìn thấy được.

<a id="tc-E05-03"></a>
### E05-03 · Mất mạng giữa pha đôi và sát điểm cuối

**P0** · Đầu cuối

**Chuẩn bị** — Bốn tài khoản thử, hai máy tính và hai điện thoại, hàng đợi thường đánh đôi. A1, A2 gặp B1, B2. Thời gian giữ chỗ 30 giây.

1. Ngắt B2 trong 5 giây giữa pha, kết nối lại rồi so bốn trạng thái.
   - **Cần đạt** — B2 giữ ghế, trạng thái hội tụ về cùng người giao và điểm. Không xử thua khi chưa hết hạn.
2. Ngắt A1 ngay sau điểm cuối rồi vào lại sau 25 giây.
   - **Cần đạt** — Bốn máy xem cùng kết quả trận, không mở lại pha cũ hoặc ghi thêm kết quả.

<a id="tc-E05-04"></a>
### E05-04 · So tải trận đơn và đôi cùng sân

**P1** · Hiệu năng

**Chuẩn bị** — Bốn tài khoản thử, hai máy tính và hai điện thoại, hàng đợi thường đánh đôi. Cùng máy, sân Professional Arena, cấu hình thấp, cùng hạt ngẫu nhiên.

1. Đo 10 phút mỗi loại 1vs1 và 2vs2. Lưu p95 khung hình, CPU máy chủ, GPU, bộ nhớ và số lượt vẽ.
   - **Cần đạt** — Có bảng so sánh hai lượt, ít nhất 95% khung dưới 34 ms trên từng máy thử. Ghi rõ thiết bị và phiên bản.
2. Đổi 10 lần giữa hai thể thức, đo p95 vòng cập nhật máy chủ ở tải đã chọn.
   - **Cần đạt** — Không tích lũy model nhân vật ngoài trận. p95 vòng mô phỏng không vượt ngân sách 8,33 ms ở 120 Hz.

<a id="tc-E05-05"></a>
### E05-05 · Hồi quy đánh đơn và đủ 12 bài sau khi đánh đôi

**P0** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/SinglesAfterDoubles.test.ts)

**Chuẩn bị** — Bốn tài khoản thử, hai máy tính và hai điện thoại, hàng đợi thường đánh đôi. Đã hoàn tất một trận 2vs2, giữ ứng dụng mở.

1. Quay về đấu đơn, thử giao đúng ô và đánh vào biên dọc x = 2,80 m, |z| = 4 m.
   - **Cần đạt** — Chỉ có hai người. Cú sát biên đôi bị gọi ngoài trong trận đơn. Không hiển thị đồng đội hoặc tin đội cũ.
2. Chạy lại 12 kịch bản mẫu đạt và 12 kịch bản trượt của Academy.
   - **Cần đạt** — 12/12 bài chấm đúng cả hai mẫu, không có người thứ ba, điểm trận đôi hoặc lệnh AI đồng đội làm thay đổi lượt tập.

<a id="task-F01"></a>
## F01 · Luật xếp hạng và mùa giải

<a id="tc-F01-01"></a>
### F01-01 · Phân hạng riêng theo thể thức

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/Ranking.test.ts)

**Chuẩn bị** — Bật luật thử 5 trận đầu. Kai chưa có điểm công khai.

1. Ghi 4 trận đơn xếp hạng hợp lệ và 1 trận hủy.
   - **Cần đạt** — Đếm 4/5 trận đơn, 0/5 trận đôi. Kai chưa có bậc đơn chính thức.
2. Ghi trận đơn hợp lệ thứ năm và một trận đôi hợp lệ.
   - **Cần đạt** — Hiện bậc đơn theo điểm sau trận thứ năm. Bậc đôi vẫn ở trạng thái phân hạng 1/5.
3. Cho người mới 1500 điểm thắng người đã phân hạng 1500 điểm, rồi tính lại khi cả hai đã phân hạng.
   - **Cần đạt** — Trận đầu: người mới lên 1532, đối thủ còn 1484. Khi cả hai đã phân hạng: 1516 và 1484.

<a id="tc-F01-02"></a>
### F01-02 · Elo đơn cho hai đối thủ ngang trình

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/Ranking.test.ts)

**Chuẩn bị** — Dùng luật thử K = 32, Kai và Mai đều 1500 điểm đơn, đã phân hạng.

1. Cho Kai thắng Mai 21–19.
   - **Cần đạt** — Kai đạt 1516 và Mai còn 1484, tổng bằng 3000.
2. Khôi phục dữ liệu đầu vào và cho Mai thắng 21–0.
   - **Cần đạt** — Mai đạt 1516, Kai còn 1484. Cách biệt tỷ số không làm đổi mức cộng trừ.

<a id="tc-F01-03"></a>
### F01-03 · Thắng đối thủ cao hơn 400 điểm

**P1** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/Ranking.test.ts)

**Chuẩn bị** — Dùng Elo thang 400, K = 32 và làm tròn gần nhất trong cấu hình thử. A có 1400 điểm, B có 1800.

1. Tính biến động khi A thắng.
   - **Cần đạt** — A nhận 29 điểm, B mất 29 điểm, kết quả 1429 và 1771.
2. Với cùng điểm ban đầu tính lại khi B thắng.
   - **Cần đạt** — A mất 3 điểm, B nhận 3 điểm, kết quả 1397 và 1803.

<a id="tc-F01-04"></a>
### F01-04 · Elo đôi theo trung bình đội và làm tròn một lần

**P0** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/Ranking.test.ts)

**Chuẩn bị** — Luật thử K = 32, thang 400. Đội X có 1200 và 1600 điểm đôi, Y có 1750 và 1850.

1. Tính điểm đại diện trước trận.
   - **Cần đạt** — Điểm X bằng 1400, Y bằng 1800, không lấy điểm người lập đội.
2. Cho X thắng và đối chiếu cả 4 biến động.
   - **Cần đạt** — X đạt 1229 và 1629, Y còn 1721 và 1821. Bốn điểm đơn giữ nguyên.

<a id="tc-F01-05"></a>
### F01-05 · Biên của cả bảy bậc xếp hạng

**P1** · Đơn vị · [Kiểm tra tự động liên quan](../tests/acceptance/Ranking.test.ts)

**Chuẩn bị** — Nạp bảng ngưỡng thử trong roadmap, dùng người chơi đã hoàn tất phân hạng.

1. Tra lần lượt 1299, 1474, 1624, 1749, 1874, 1999 điểm.
   - **Cần đạt** — Theo thứ tự trả về Đồng, Bạc, Vàng, Bạch Kim, Kim Cương, Cao Thủ.
2. Tra lần lượt 1300, 1475, 1625, 1750, 1875, 2000 điểm.
   - **Cần đạt** — Theo thứ tự trả về Bạc, Vàng, Bạch Kim, Kim Cương, Cao Thủ, Huyền Thoại.

<a id="tc-F01-06"></a>
### F01-06 · Phân biệt bỏ trận với lỗi máy chủ

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Ranking.test.ts)

**Chuẩn bị** — Mô phỏng hai tài khoản 1500 điểm, đã phân hạng. Bật luật thử giữ chỗ 30 giây, bỏ trận tính thua, K = 32.

1. Ngắt A trong 31 giây khi máy chủ khỏe và B còn kết nối.
   - **Cần đạt** — A còn 1484, B đạt 1516, lý do kết thúc là bỏ trận, chỉ có một kết quả.
2. Khởi tạo lại cặp 1500 điểm và mô phỏng lỗi dịch vụ làm cả hai mất kết nối 31 giây.
   - **Cần đạt** — Trận bị hủy vì dịch vụ, hai điểm giữ 1500 và không ghi phạt cá nhân.

<a id="task-F02"></a>
## F02 · Ghép rank và ghi điểm

<a id="tc-F02-01"></a>
### F02-01 · Tách hàng đợi, ưu tiên ping và mở rộng điểm

**P0** · Tích hợp

**Chuẩn bị** — Dùng cấu hình thử ngưỡng ping 100 ms, chênh tối đa 50 trong 20 giây đầu, sau đó 100. A đơn 1500/40 ms.

1. Cho B đơn 1505/170 ms, C đơn 1580/50 ms và D đôi 1500/40 ms cùng đợi 19 giây.
   - **Cần đạt** — A chưa được ghép. B quá ping, C ngoài ngưỡng ban đầu, D khác thể thức.
2. Đưa đồng hồ hàng đợi qua giây 20.
   - **Cần đạt** — Ghép A với C đúng một lần. B và D vẫn chờ đúng hàng.

<a id="tc-F02-02"></a>
### F02-02 · Tổ đội bạn bè không bị tách và luôn được ghép người thật trước

**P0** · Đầu cuối

**Chuẩn bị** — A và B lập đội đôi cùng khu vực với C, D. C vào lẻ. D chưa xếp hàng. Bot thay người đang tắt ở bước 1 và 2.

1. Cho A+B và C chờ hết một chu kỳ mở rộng tìm đối thủ.
   - **Cần đạt** — Không bắt đầu trận ba người. Hai bạn vẫn là một đội.
2. Cho D đủ điều kiện xếp hàng rồi cả bốn xác nhận.
   - **Cần đạt** — A+B gặp C+D. Bốn ghế gắn bốn tài khoản và không ai còn trong hàng chờ.
3. Bật bot thay người, cho A+B và C chờ quá hạn.
   - **Cần đạt** — A+B cùng phía, C ở phía kia với một đồng đội bot. Không ai bị tách khỏi bạn mình.

<a id="tc-F02-03"></a>
### F02-03 · Kiểm tra phiên bản và cấu hình trận chung

**P0** · Tích hợp

**Chuẩn bị** — Hàng rank thử dùng bản v2, 21 điểm, sân Outdoor, mức hỗ trợ chuẩn. A chạy v2, B chạy v1.

1. Cho cả hai tìm trận.
   - **Cần đạt** — B thấy yêu cầu cập nhật, không lập trận khác phiên bản và không ghi thua.
2. Cập nhật B lên v2 nhưng giữ cài đặt đấu máy 11 điểm, hỗ trợ cao rồi ghép lại.
   - **Cần đạt** — Hai máy cùng nhận cấu hình rank 21 điểm, Outdoor và mức hỗ trợ chuẩn trước giao cầu.

<a id="tc-F02-04"></a>
### F02-04 · Kiểm tra chủ ghế, lượt giao và nhịp đánh

**P0** · Tích hợp

**Chuẩn bị** — Máy chủ đang chờ A giao ở 0–0. Bộ kiểm thử đưa lệnh giả lập vào hàm nhận input của trận.

1. Đưa lệnh của B yêu cầu ghế A, sau đó lệnh giao từ ghế B.
   - **Cần đạt** — Cả hai không thể phát cầu, điểm 0–0, A vẫn giữ quyền giao.
2. Cho A giao hợp lệ rồi lặp lệnh trong cùng tick và thử đánh khi pha đã chốt.
   - **Cần đạt** — Chỉ có một lần phóng cầu. Lệnh sau khi chốt không tái mở pha hoặc tạo điểm mới.

<a id="tc-F02-05"></a>
### F02-05 · Ghi kết quả đúng một lần khi lỗi và thử lại

**P0** · Tích hợp

**Chuẩn bị** — Trận R1 có A, B đều 1500 điểm và đã phân hạng, luật thử K = 32. A thắng. Kho thử có thể giả lập giao dịch lỗi.

1. Làm giao dịch chốt R1 lỗi trước khi cập nhật lịch sử.
   - **Cần đạt** — Không có bản ghi kết quả công khai hoặc biến động dở dang. Cả hai vẫn 1500.
2. Gửi lại cùng kết quả ba lần, hai lần đồng thời.
   - **Cần đạt** — Chỉ có một trận R1, một biến động mỗi tài khoản và đúng lý do thắng/thua. Điểm 1516 và 1484.

<a id="tc-F02-06"></a>
### F02-06 · Không cộng điểm cho hoạt động ngoài rank

**P0** · Tích hợp

**Chuẩn bị** — Kai đã phân hạng, 1540 đơn và 1420 đôi. Chụp số bản ghi biến động hiện có.

1. Thắng lần lượt bot, phòng riêng và đấu thường, cả đơn lẫn đôi.
   - **Cần đạt** — Hai điểm giữ 1540 và 1420, sổ biến động không tăng.
2. Kết thúc bài tập cục bộ 3 sao rồi nhận sự kiện hủy trận rank.
   - **Cần đạt** — Không tăng số trận phân hạng, điểm hay chuỗi thắng rank.

<a id="task-F03"></a>
## F03 · Bảng xếp hạng và hồ sơ

<a id="tc-F03-01"></a>
### F03-01 · Phân trang khi bằng điểm và người xem ngoài top

**P1** · Đầu cuối

**Chuẩn bị** — Tạo 25 tài khoản đánh đơn, top 20, trang 10 dòng. Vị trí 10–11 bằng điểm, luật thử ưu tiên người đạt trước. Kai đứng 25.

1. Xem trang 1, trang 2 rồi tải lại hai trang khi dữ liệu không thay đổi.
   - **Cần đạt** — Có đúng 20 ID khác nhau, vị trí 10 thuộc người đạt trước, hai trang giữ nguyên thứ tự.
2. Tìm vị trí bản thân bằng tài khoản Kai.
   - **Cần đạt** — Hiện Kai hạng 25 và điểm tương ứng ở khu vực của tôi, không thay người hạng 20.

<a id="tc-F03-02"></a>
### F03-02 · Bộ lọc máy chủ, bạn bè, mùa giải và thể thức

**P1** · Đầu cuối

**Chuẩn bị** — Kai không có bạn. Máy chủ X có A đứng đầu đơn mùa 1, B đầu đơn mùa 2 và C đầu đôi mùa 2. D đứng đầu máy chủ Y.

1. Chọn X, đổi mùa 1 đơn → mùa 2 đơn → mùa 2 đôi.
   - **Cần đạt** — Người đứng đầu lần lượt A, B, C. D không xuất hiện.
2. Mở tab bạn bè rồi kết bạn C và tải lại.
   - **Cần đạt** — Ban đầu có trạng thái chưa có bạn. Sau kết bạn chỉ C và bản thân nếu có dòng riêng, không lẫn A hoặc B.

<a id="tc-F03-03"></a>
### F03-03 · Gắn tốc độ đập và chuỗi thắng đúng người

**P0** · Tích hợp

**Chuẩn bị** — Bốn người đánh đôi. A và B cùng dùng Kai. A đập 170 km/h, B đập 215 km/h, đối thủ C đập 230 km/h.

1. Ghi kết quả và mở bảng tốc độ đập.
   - **Cần đạt** — Kỷ lục A là 170, B là 215, C là 230, kể cả khi người chơi trùng model.
2. Cho A có chuỗi kết quả thắng, thắng, thua, thắng trong đúng bốn trận đã chốt.
   - **Cần đạt** — Hồ sơ A có 3/4 trận thắng, tỷ lệ 75%, chuỗi hiện tại 1, chuỗi tốt nhất 2. Có đủ bốn dòng lịch sử.

<a id="tc-F03-04"></a>
### F03-04 · Chỉ công khai thành tích tập được xác nhận

**P0** · Tích hợp

**Chuẩn bị** — Kai có bài tập 10/10 cục bộ chưa đồng bộ. Bảng công khai dùng các phiên được máy chủ xác nhận.

1. Đăng nhập rồi mở hồ sơ cá nhân và bảng bài học.
   - **Cần đạt** — Hồ sơ riêng giữ kỷ lục 10/10. Bảng công khai không có kết quả này.
2. Hoàn thành phiên được xác nhận 8/10 và nhận lại cùng mã phiên hai lần.
   - **Cần đạt** — Trên bảng có một kết quả 8/10 cho Kai. Kỷ lục riêng 10/10 vẫn còn.

<a id="tc-F03-05"></a>
### F03-05 · Hồ sơ riêng tư trên hai thiết bị

**P0** · Đầu cuối

**Chuẩn bị** — A có avatar, cấp 9, lịch sử và thành tích. Quyền xem lịch sử và thành tích chỉ dành cho chủ hồ sơ. B là người lạ.

1. A mở hồ sơ trên desktop và xem các mục đã lưu.
   - **Cần đạt** — Avatar, cấp 9, đủ lịch sử và thành tích đúng tài khoản.
2. B mở hồ sơ A từ bảng xếp hạng trên điện thoại sau khi A lưu cài đặt.
   - **Cần đạt** — Chỉ có các trường công khai. Không có dòng lịch sử, thành tích bị ẩn hoặc dữ liệu của A trong phản hồi cho B.

<a id="task-F04"></a>
## F04 · Kho đồ trực tuyến và phần thưởng

<a id="tc-F04-01"></a>
### F04-01 · Mua đúng số dư và gửi lại cùng phiếu

**P0** · Tích hợp

**Chuẩn bị** — Ví A có 300 xu, chưa có vợt V1 giá 300, mã mua M1.

1. Xác nhận M1 đồng thời trên hai phiên cùng tài khoản.
   - **Cần đạt** — Số dư bằng 0, một dòng trừ 300 và một quyền sở hữu V1.
2. Mở lại shop, gửi lại M1 sau khi mất phản hồi rồi hỏi mua V1 bằng phiếu mới.
   - **Cần đạt** — Phiếu cũ trả về cùng giao dịch. Phiếu mới báo đã sở hữu. Số dư và kho giữ nguyên.

<a id="tc-F04-02"></a>
### F04-02 · Không đủ xu và tranh chấp số dư

**P0** · Tích hợp

**Chuẩn bị** — A có 299 xu, giày 300 xu, áo 200 xu, quần 200 xu. Chưa sở hữu món nào.

1. Xác nhận mua giày.
   - **Cần đạt** — Thông báo thiếu xu. Ví còn 299, không có dòng trừ hoặc quyền sở hữu giày.
2. Đồng thời mua áo và quần bằng hai mã riêng.
   - **Cần đạt** — Chỉ một món thành công. Ví còn 99, món còn lại không vào kho và báo thiếu xu.

<a id="tc-F04-03"></a>
### F04-03 · Nhập đồ khách theo phiên bản danh mục

**P0** · Tích hợp

**Chuẩn bị** — Bộ khách gồm vợt miễn phí V1, áo A1 đã ngừng dùng, giày G1 chưa sở hữu và quần Q1 được phép. Có đồ mặc định hợp lệ cho mọi ô.

1. Liên kết hồ sơ khách vào tài khoản dùng danh mục mới.
   - **Cần đạt** — Giữ V1 và Q1, dùng mặc định cho hai ô còn lại. Không cấp A1, G1 hoặc xu.
2. Đăng nhập thiết bị thứ hai và lặp lại đồng bộ hồ sơ khách.
   - **Cần đạt** — Hai thiết bị cùng bộ đồ hợp lệ. Không nhân đôi vật phẩm hoặc phát sinh giao dịch.

<a id="tc-F04-04"></a>
### F04-04 · Mặc thử, hủy và lưu bộ trang bị

**P1** · Đầu cuối

**Chuẩn bị** — A đang mặc bộ X trên máy tính, sở hữu bộ Y. Điện thoại dùng cùng tài khoản.

1. Mặc thử Y rồi hủy trên máy tính và tải lại hồ sơ.
   - **Cần đạt** — Nhân vật trở về X. Điện thoại vẫn hiển thị X. Không trừ xu.
2. Chọn Y, lưu làm bộ mặc sẵn và tải một trận trên điện thoại sau đồng bộ.
   - **Cần đạt** — Cả sảnh và trận dùng Y ở đúng bốn ô. Đăng nhập lại vẫn giữ Y.

<a id="tc-F04-05"></a>
### F04-05 · Cộng XP và xu một lần cho trận hợp lệ

**P0** · Tích hợp

**Chuẩn bị** — Cấu hình thử mỗi trận hợp lệ nhận 50 XP và 20 xu. A có 100 XP, 10 xu.

1. Chốt trận M rồi gửi lại sự kiện M sau khi khởi động lại dịch vụ.
   - **Cần đạt** — A có 150 XP và 30 xu. Có đúng một phần thưởng gắn với M.
2. Nhận thêm kết quả trận hủy và kiểm tra sổ thưởng.
   - **Cần đạt** — Số dư và XP giữ nguyên. Không có dòng thưởng cho trận bị hủy.

<a id="task-F05"></a>
## F05 · Cửa hàng, nhiệm vụ, sự kiện

<a id="tc-F05-01"></a>
### F05-01 · Xem giá, thử phụ kiện và hủy xác nhận

**P1** · Đầu cuối

**Chuẩn bị** — Shop có băng tay, băng đầu, tất và vệt cầu giá lần lượt 10, 20, 30, 40 xu. A có 100 xu.

1. Lần lượt xem thử bốn món, mở xác nhận và hủy mua.
   - **Cần đạt** — Đúng vật phẩm và giá trên mỗi màn hình. Sau khi hủy ví còn 100, chưa sở hữu món nào.
2. Mua đủ bốn món bằng xu và mặc chúng trong sảnh.
   - **Cần đạt** — Ví còn 0, bốn món hiển thị đúng vị trí hoặc hiệu ứng, mỗi món có một giao dịch.

<a id="tc-F05-02"></a>
### F05-02 · Đổi ngày và tuần theo đồng hồ máy chủ

**P0** · Tích hợp

**Chuẩn bị** — Nhiệm vụ ngày thắng 1 trận và tuần thắng 3 trận. Đặt mốc thử 00:00 UTC mỗi ngày, tuần mới thứ Hai. Bắt đầu thứ Bảy 23:59 UTC.

1. Thắng một trận, đổi giờ máy lên 7 ngày rồi đăng nhập lại khi máy chủ chưa qua mốc.
   - **Cần đạt** — Tiến độ ngày 1/1, tuần 1/3, hai mốc làm mới hiển thị đúng thời điểm theo múi giờ người chơi.
2. Đưa máy chủ sang Chủ nhật 00:00 UTC, sau đó thứ Hai 00:00 UTC.
   - **Cần đạt** — Chủ nhật ngày về 0/1 và tuần vẫn 1/3. Thứ Hai cả hai về 0. Mỗi mốc làm mới một lần.

<a id="tc-F05-03"></a>
### F05-03 · Nhận thưởng ngày, tuần và thư mùa đồng thời

**P0** · Tích hợp

**Chuẩn bị** — Cùng tài khoản trên hai máy, số dư 0, đã đủ điều kiện nhận 10 xu ngày, 30 xu tuần và 100 xu qua thư mùa.

1. Cả hai máy cùng bấm nhận mỗi phần thưởng.
   - **Cần đạt** — Ví có 140 xu, ba dòng cộng theo ba nguồn riêng. Cả hai máy hiện đã nhận sau đồng bộ.
2. Đăng xuất, đăng nhập lại và mở lại thư mùa đã nhận.
   - **Cần đạt** — Thư không cho nhận lại, hai nhiệm vụ vẫn đánh dấu đã nhận, số dư giữ 140.

<a id="tc-F05-04"></a>
### F05-04 · Kiểm tra biên thời gian sự kiện

**P1** · Đầu cuối

**Chuẩn bị** — Sự kiện thử mở 09:00 và đóng 10:00 UTC, tính thời điểm mở, loại thời điểm đóng. Máy khách ở UTC+7.

1. Xem lịch lúc máy chủ 08:59:59 rồi đúng 09:00.
   - **Cần đạt** — Lịch hiển thị 16:00–17:00 giờ địa phương. Nút tham gia chỉ bật tại 16:00.
2. Thử tham gia mới lúc 09:59:59 và 10:00 UTC với hai tài khoản chưa tham gia.
   - **Cần đạt** — Tài khoản đầu vào được, tài khoản sau thấy sự kiện kết thúc và không được ghi danh.

<a id="tc-F05-05"></a>
### F05-05 · Ngoại hình không làm thay đổi điểm chạm

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/CosmeticReplay.test.ts)

**Chuẩn bị** — Bản ghi 10 pha có đập nhảy, phòng thủ, cứu sát biên và chạm lưới. Cố định tick, đầu vào, seed và phiên bản.

1. Chạy bản ghi với bộ mặc định rồi với vợt, giày, áo, quần, phụ kiện và hiệu ứng mới.
   - **Cần đạt** — Từng pha có cùng tick tiếp xúc, người đánh, điểm rơi theo sai số 1 mm của ca thử, phán quyết và tỷ số.
2. Tắt vệt cầu, hiệu ứng đập và ăn mừng, chạy lại bản ghi.
   - **Cần đạt** — Ba hiệu ứng không hiển thị. Vị trí vùng va chạm, loại cú đánh và kết quả không đổi.

<a id="task-F06"></a>
## F06 · Phát hành mùa đầu

<a id="tc-F06-01"></a>
### F06-01 · Chốt mùa và phát thưởng đúng một lần

**P0** · Tích hợp

**Chuẩn bị** — Mùa thử S1 có A đứng đầu, thưởng 100 xu. S2 bắt đầu 12:00 UTC và yêu cầu phân hạng mới. S1 đóng trước đó một giây.

1. Chốt S1, chạy lại cùng tác vụ chốt và mở S2.
   - **Cần đạt** — Một ảnh bảng S1 đã khóa, một quyền nhận thưởng 100 xu cho A, S2 ghi 0/5 trận phân hạng.
2. Xử lý lại bản ghi trận cuối S1 rồi chơi một trận hợp lệ tại S2.
   - **Cần đạt** — Bảng S1 và thưởng cũ không đổi, S2 tăng lên 1/5 và không nhập lẫn điểm trận cũ.

<a id="tc-F06-02"></a>
### F06-02 · Hoàn tác điểm sai có dấu vết

**P0** · Tích hợp

**Chuẩn bị** — R1 đã ghi nhầm kết quả ở hai tài khoản 1500 điểm thành 1516 và 1484. Không có trận sau R1. Người điều hành có quyền hoàn tác trên máy chủ thử.

1. Hoàn tác R1 với ghi chú kiểm thử và kiểm tra bảng.
   - **Cần đạt** — Hai tài khoản về 1500, bảng cập nhật theo điểm gốc. Lịch sử còn R1 và thao tác bù với tác nhân, thời gian, lý do, giá trị trước và sau.
2. Lặp lại yêu cầu hoàn tác R1.
   - **Cần đạt** — Không bù điểm lần thứ hai. Lịch sử có thể truy ra yêu cầu đã xử lý.

<a id="tc-F06-03"></a>
### F06-03 · Khôi phục dữ liệu mùa trên môi trường biệt lập

**P0** · Tích hợp

**Chuẩn bị** — Bản sao thử có 6 người, 8 trận, 16 biến động và 6 phần thưởng. Ghi lại tổng số dư và bảng điểm trước sao lưu.

1. Khôi phục sang cơ sở dữ liệu thử trống và mở bảng mùa cũ.
   - **Cần đạt** — Có đúng 6 người, 8 trận, 16 biến động và 6 phần thưởng. Điểm từng người và tổng ví khớp bản sao.
2. Khởi động dịch vụ cấp thưởng và chạy lại tác vụ chốt mùa trên bản phục hồi.
   - **Cần đạt** — Không phát sinh phần thưởng hoặc giao dịch trùng. Các liên kết trận, mùa và người nhận còn đủ.

<a id="tc-F06-04"></a>
### F06-04 · Tạm khóa rank độc lập với đấu thường

**P0** · Đầu cuối

**Chuẩn bị** — Một cặp xếp hàng đơn, một đội đôi đang chờ. Không có trận đang đánh. Hệ thống thử cho phép tắt riêng chế độ rank.

1. Tắt rank, thử xếp hàng cả hai thể thức và kiểm tra người đang chờ.
   - **Cần đạt** — Không lập trận rank mới. Người chờ nhận thông báo, thoát hàng không bị phạt.
2. Chơi xong một trận thường, sau đó mở lại rank và xếp hàng.
   - **Cần đạt** — Trận thường có kết quả, không đổi điểm rank. Hàng rank hoạt động lại, không khôi phục yêu cầu chờ cũ.

<a id="tc-F06-05"></a>
### F06-05 · Đối soát số liệu vận hành mùa thử

**P1** · Tích hợp

**Chuẩn bị** — Dùng cửa sổ thống kê trống 5 phút và mã mùa thử riêng. Có thể phát sự kiện đo thử với ID duy nhất.

1. Phát 2 lần bỏ trận khác nhau, 1 báo cáo, 1 cảnh báo điểm, 1 lỗi máy chủ. Gửi lặp một ID bỏ trận.
   - **Cần đạt** — Bảng giám sát ghi 2 lần bỏ trận và mỗi loại còn lại 1, có thể đối chiếu mã nguồn sự kiện.
2. Ghi ba mẫu chờ 10, 20, 30 giây và ba mẫu 30, 45, 60 FPS. Lọc theo mùa thử.
   - **Cần đạt** — Có 3 mẫu mỗi loại, trung vị chờ 20 giây và 45 FPS. Các mẫu không xuất hiện khi lọc mùa khác.

<a id="task-G01"></a>
## G01 · Mở rộng lên tám sân

<a id="tc-G01-01"></a>
### G01-01 · Tải và đổi đủ tám sân

**P1** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/Courts.test.ts)

**Chuẩn bị** — Danh mục thử gồm Jerry Outdoor, Training Center, Professional Arena, School Court, Sunset Park, Rooftop Court, Night Stadium, Championship Arena. Xóa bộ đệm tài nguyên của phiên thử.

1. Mở từng sân từ sảnh, giao một quả, về sảnh rồi đổi sang sân kế tiếp.
   - **Cần đạt** — Cả tám sân đúng tên và cảnh, có một lưới, một mặt sân, một bảng điểm hoạt động. Tài nguyên riêng của sân chưa chọn không tải đồng loạt.
2. Chọn lại sân đầu và đấu lại trên PC và điện thoại.
   - **Cần đạt** — Chơi tiếp đúng sân đã chọn, điểm đặt lại 0–0, không còn cảnh hoặc bảng điểm sân trước.

<a id="tc-G01-02"></a>
### G01-02 · Mọi sân có cùng phán quyết đơn và đôi

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Courts.test.ts)

**Chuẩn bị** — Nạp kịch bản chuẩn trong hệ tọa độ mét của sân với biên đơn 2,59 m và đôi 3,05 m. Thử từng bên trên tám sân.

1. Mô phỏng cầu rơi lúc đang đánh tại x = 2,59 rồi 2,80 và 3,20 m ở giữa nửa sân còn lại.
   - **Cần đạt** — Tại 2,59 m cầu trong sân cả hai thể thức. Tại 2,80 m chỉ trong sân đôi. Tại 3,20 m đều ngoài. Cả tám sân giống nhau.
2. Phát lại một pha chạm mép lưới qua sân và một pha chạm thân người với cùng seed.
   - **Cần đạt** — Mọi sân khớp sân chuẩn về người thắng, lý do, thứ tự va chạm và điểm cuối pha.

<a id="tc-G01-03"></a>
### G01-03 · Khả năng nhìn cầu ở sân sáng, tối và khán đài

**P1** · Thủ công

**Chuẩn bị** — Có ảnh tham chiếu từ cả hai góc camera và tám sân, điện thoại nằm ngang. Tắt vệt cầu để kiểm tra mức cơ bản.

1. Phát ba kiểu cầu phông cao, tạt ngang và sát lưới tại mỗi sân, dừng ở đỉnh, qua lưới và trước khi rơi.
   - **Cần đạt** — Có thể chỉ đúng vị trí cầu ở cả ba mốc mà không bật chỉ báo. Ghi ảnh và sân nếu cầu chìm vào nền.
2. Bật bóng, chuyển camera sang cả hai phía, chạy lùi sát biên và nhảy đập.
   - **Cần đạt** — Không có vật thể khán đài, mái hoặc tường che tâm ngắm, người điều khiển hay điểm tiếp xúc. Bóng không bị nhân đôi.

<a id="tc-G01-04"></a>
### G01-04 · Chọn sân rank theo ngân sách khung hình

**P1** · Hiệu năng · [Kiểm tra tự động liên quan](../tests/acceptance/Courts.test.ts)

**Chuẩn bị** — Máy Android tầm trung và iPhone thật ở cấu hình thấp. Mục tiêu thử mỗi máy ít nhất 95% khung hình dưới 34 ms. Có hồ sơ mô phỏng sân trượt ngưỡng 94%.

1. Chạy 10 phút trên mỗi sân cần xét, lưu mẫu theo sân, phiên bản, thiết bị và phần trăm khung hình đạt.
   - **Cần đạt** — Có kết quả riêng từng máy cho đủ tám sân, tách thời gian tải khỏi lúc đang chơi.
2. Áp cấu hình danh sách rank với một sân có hồ sơ 94% và một sân có hồ sơ đạt 95% trên cả hai máy, mọi tiêu chí khác đều đạt.
   - **Cần đạt** — Sân 94% bị loại khỏi tập chọn sân rank. Sân 95% vẫn đủ điều kiện. Sảnh không tự xóa các sân chơi thường.

<a id="task-G02"></a>
## G02 · Xem lại và highlight

<a id="tc-G02-01"></a>
### G02-01 · Tái tạo trận đơn và đôi theo phiên bản

**P0** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Replay.test.ts)

**Chuẩn bị** — Trận đơn S kết thúc 21–19, trận đôi D kết thúc 15–14 ở luật 11 điểm. Lưu đội, seed, cấu hình, tick, mốc và sự kiện gốc.

1. Mở từng bản ghi ở phiên bản tương thích và phát từ đầu.
   - **Cần đạt** — Đúng số người, sân, trang bị, đội, thứ tự giao và điểm từng pha theo bản ghi.
2. Phát tới cuối rồi mở lại lần nữa.
   - **Cần đạt** — S kết thúc 21–19, D kết thúc 15–14, không ghi thêm kết quả, XP hay biến động rank.

<a id="tc-G02-02"></a>
### G02-02 · Tua, đổi góc và chọn đúng highlight

**P1** · Đầu cuối · [Kiểm tra tự động liên quan](../tests/acceptance/Replay.test.ts)

**Chuẩn bị** — Trận đôi có pha thứ 3 dài nhất với 17 lần chạm, pha thứ 7 có cú đập cao nhất 210 km/h của ghế B2. Có dữ liệu chuẩn trước từng điểm.

1. Mở mục pha dài nhất rồi mục đập nhanh nhất.
   - **Cần đạt** — Mở đúng pha 3 và pha 7. Tốc độ 210 km/h thuộc B2, không gán cho đồng đội.
2. Tua ngược về đầu pha 3, chuyển qua 4 góc rồi tua tiếp sang pha 7.
   - **Cần đạt** — Mỗi lần tua khôi phục đúng điểm, người giao, vị trí cầu theo mốc. Đổi góc không làm phát lại hoặc bỏ qua điểm.

<a id="tc-G02-03"></a>
### G02-03 · Quyền xem, hạn lưu và riêng tư tin nhắn

**P0** · Tích hợp

**Chuẩn bị** — Replay R chỉ cho thành viên trận, hết hạn 12:00 UTC. A đã chơi, B là người ngoài. Trong trận có tin riêng chứa chuỗi QA-PRIVATE-712.

1. Lúc 11:59, A xem replay, B thử mở cùng liên kết. Kiểm tra nội dung bản ghi thử.
   - **Cần đạt** — A xem được, B không được cấp nội dung. Không có tin riêng hoặc chuỗi QA-PRIVATE-712 trong dữ liệu replay hay giao diện.
2. Lúc 12:00, A mở lại liên kết sau khi hết hạn.
   - **Cần đạt** — Không trả dữ liệu mới. Hiện trạng thái hết hạn và có thể quay lại lịch sử.

<a id="tc-G02-04"></a>
### G02-04 · Không phát sai khi bản ghi không tương thích hoặc thiếu dữ liệu

**P1** · Tích hợp · [Kiểm tra tự động liên quan](../tests/acceptance/Replay.test.ts)

**Chuẩn bị** — Chuẩn bị R1 dùng phiên bản mô phỏng đã ngừng hỗ trợ, R2 thiếu một đoạn sự kiện giữa hai mốc kèm tổng kiểm tra không khớp.

1. Mở R1 bằng trình phát hiện hành.
   - **Cần đạt** — Thông báo không tương thích, không phát bằng luật hiện tại hoặc ghi đè tệp gốc.
2. Mở R2 và tua qua đoạn thiếu.
   - **Cần đạt** — Phát hiện dữ liệu thiếu, không tự dựng tỷ số sai. Có thể đóng trình phát và mở replay hợp lệ.

<a id="task-G03"></a>
## G03 · Câu lạc bộ

<a id="tc-G03-01"></a>
### G03-01 · Tạo, tìm, xin gia nhập và duyệt thành viên

**P1** · Đầu cuối

**Chuẩn bị** — A, B, C là ba tài khoản thử. CLB Shuttle-17 chưa tồn tại, chế độ duyệt thủ công.

1. A tạo CLB, B tìm bằng tên và gửi hai lần yêu cầu gia nhập.
   - **Cần đạt** — A là chủ duy nhất. Có một yêu cầu chờ của B và B chưa được quyền xem chat nội bộ.
2. A duyệt B rồi từ chối yêu cầu riêng của C.
   - **Cần đạt** — B có vai trò thành viên, xuất hiện một lần trong danh sách. C vẫn ở ngoài CLB, không còn yêu cầu chờ.

<a id="tc-G03-02"></a>
### G03-02 · Phân quyền và chuyển chủ duy nhất

**P0** · Tích hợp

**Chuẩn bị** — CLB có chủ A, quản lý B, thành viên C. Theo cấu hình thử, quản lý duyệt người mới và chỉ chủ được chuyển quyền hoặc giải tán.

1. Cho C thử duyệt đơn, B duyệt thay rồi thử chuyển chủ cho C.
   - **Cần đạt** — C không duyệt được. B duyệt thành công nhưng không thể tự chuyển chủ. A vẫn là chủ.
2. A xác nhận chuyển chủ cho B và cả ba đăng nhập lại.
   - **Cần đạt** — B là chủ duy nhất. A mất quyền chỉ dành cho chủ, C không đổi quyền. Không có khoảng trống chủ sau khi tải lại.

<a id="tc-G03-03"></a>
### G03-03 · Thu hồi quyền chat ngay khi rời hoặc bị loại

**P0** · Tích hợp

**Chuẩn bị** — A là chủ, B và C đang mở chat CLB trên hai thiết bị. Mọi người nhận tin thử đầu tiên.

1. B tự rời và A loại C, sau đó A gửi một tin mới.
   - **Cần đạt** — Cả B và C không nhận tin mới trên phiên đang mở, danh sách thành viên chỉ còn A.
2. B và C thử gửi tin, tải lại kênh và đăng nhập lại.
   - **Cần đạt** — Không tin nào được phát vào CLB, không tải được lịch sử nội bộ và cả hai không còn kênh CLB.

<a id="tc-G03-04"></a>
### G03-04 · Giao hữu liên CLB chỉ cập nhật thành tích riêng

**P1** · Đầu cuối

**Chuẩn bị** — Hai CLB X và Y có đội đôi, mỗi thành viên 1500 rank đôi. Bảng giao hữu mùa này trống.

1. X mời Y thi đấu giao hữu, Y nhận lời và X thắng 21–17.
   - **Cần đạt** — Hai CLB có cùng kết quả và đối thủ, X ghi một thắng, Y một thua trên bảng giao hữu.
2. Mở lại kết quả và so bảng thành tích, lịch sử rank cả bốn người.
   - **Cần đạt** — Không cộng lại trận giao hữu. Bốn người vẫn 1500, không có bản ghi biến động rank.

<a id="tc-G03-05"></a>
### G03-05 · Hủy thao tác và xác nhận giải tán CLB thử

**P0** · Đầu cuối

**Chuẩn bị** — Dùng CLB tạm không tham gia giải, A là chủ, B là thành viên. Có cơ chế xác nhận giải tán.

1. A chọn giải tán rồi hủy ở bước xác nhận.
   - **Cần đạt** — CLB còn tìm thấy, B vẫn trong danh sách và nhận được tin thử.
2. A bắt đầu lại, xác nhận giải tán CLB tạm và B tải lại.
   - **Cần đạt** — CLB không còn nhận thành viên, lời mời hết hiệu lực, kênh chat ngừng hoạt động. Không ảnh hưởng CLB khác.

<a id="task-G04"></a>
## G04 · Giải đấu cộng đồng và liên CLB

<a id="tc-G04-01"></a>
### G04-01 · Khóa đăng ký cá nhân và đại diện CLB

**P1** · Đầu cuối

**Chuẩn bị** — Giải đơn thử tối đa 6 người, mở cả cá nhân và CLB. A đã đăng ký cá nhân. X là quản lý có quyền đăng ký đại diện CLB.

1. X đăng ký lại A, sau đó đăng ký thành viên B chưa có trong giải.
   - **Cần đạt** — A chỉ có một suất. B có đúng một suất ghi rõ CLB đại diện.
2. Điền đủ 6 người, chốt danh sách rồi cho C xin vào và A thử thay đổi suất.
   - **Cần đạt** — Danh sách 6 người giữ nguyên. C và A nhận thông báo đã khóa. Không xáo trộn hạt giống.

<a id="tc-G04-02"></a>
### G04-02 · Nhánh đơn 6 người có hai suất miễn

**P0** · Tích hợp

**Chuẩn bị** — Giải loại trực tiếp có hạt giống 1–6. Luật thử ưu tiên suất miễn cho hai hạt giống đầu và đặt họ ở hai nửa khác nhau.

1. Sinh nhánh rồi kiểm tra vòng đầu, bán kết và chung kết.
   - **Cần đạt** — Khung 8 vị trí có hai suất miễn cho 1, 2. Có 2 trận vòng đầu, 2 bán kết, 1 chung kết. Suất miễn không tạo trận giả.
2. Ghi 5 kết quả hợp lệ lần lượt theo nhánh.
   - **Cần đạt** — Mỗi trận có đúng một người đi tiếp, hai hạt giống đầu chỉ có thể gặp ở chung kết. Có một nhà vô địch.

<a id="tc-G04-03"></a>
### G04-03 · Giải đôi 8 cặp không trùng người

**P0** · Tích hợp

**Chuẩn bị** — Tạo 8 cặp từ 16 tài khoản khác nhau ở các CLB. Luật thử mỗi người chỉ được góp mặt một cặp.

1. Thử thay một người của cặp 8 bằng thành viên cặp 1 rồi chốt đội hình hợp lệ ban đầu.
   - **Cần đạt** — Từ chối trùng người. Danh sách cuối đủ 16 người, 8 cặp và không có suất miễn.
2. Chạy 4 tứ kết, 2 bán kết và 1 chung kết, chuyển kết quả tự động.
   - **Cần đạt** — Có 7 trận. Từng cặp đi tiếp giữ nguyên hai ID và CLB. Đúng một cặp vô địch.

<a id="tc-G04-04"></a>
### G04-04 · Điểm danh và xử lý đối thủ vắng

**P1** · Tích hợp

**Chuẩn bị** — Cấu hình thử hết hạn lúc 10:00 UTC, đội đủ mặt được đi tiếp khi đối phương vắng, không tự tạo tỷ số. X có mặt cả hai, Y mới có một người.

1. Kiểm tra lúc 09:59:59, sau đó cho bộ xử lý điểm danh chạy hai lần lúc 10:00.
   - **Cần đạt** — Trước hạn chưa phân thắng. Đến hạn X đi tiếp một lần với lý do đối thủ vắng, không ghi trận thi đấu giả.
2. Thành viên còn lại của Y điểm danh lúc 10:01.
   - **Cần đạt** — Hệ thống báo trễ, không mở lại trận hoặc ghi thêm suất. Nhật ký lưu thời điểm và quyết định.

<a id="tc-G04-05"></a>
### G04-05 · Tạm giữ nhánh khi tranh chấp kết quả

**P0** · Tích hợp

**Chuẩn bị** — Áp dụng quy tắc thử khóa trận kế tiếp cho tới khi duyệt tranh chấp. Trận bán kết X gặp Y vừa ghi X thắng. Chung kết chưa khởi tranh.

1. Y khiếu nại trong thời hạn và người tổ chức thử cho chung kết bắt đầu.
   - **Cần đạt** — Bán kết hiện đang xét, chung kết chưa được khởi tranh và chưa cấp thưởng.
2. Người có quyền sửa kết quả thành Y thắng với lý do trên dữ liệu thử rồi đóng khiếu nại.
   - **Cần đạt** — Y thay X đúng một suất chung kết. Có nhật ký người xử lý, thời gian, lý do, kết quả trước và sau.

<a id="tc-G04-06"></a>
### G04-06 · Công bố và cấp thưởng vô địch một lần

**P0** · Tích hợp

**Chuẩn bị** — Chung kết đôi có đội thắng A+B. Cấu hình thử mỗi người thắng nhận 100 xu, số dư đầu của cả 4 người bằng 0.

1. Nhận hai sự kiện cùng mã trận chung kết rồi chạy tác vụ công bố.
   - **Cần đạt** — Bảng giải có một nhà vô địch là A+B, mỗi người thắng nhận 100 xu. Hai người thua giữ 0 xu.
2. Chạy lại tác vụ sau khởi động lại và mở hồ sơ từng người.
   - **Cần đạt** — Có đúng hai bản ghi thưởng toàn giải, mỗi người thắng một huy hiệu, không thêm xu hoặc nhân đôi danh hiệu.

# Game cầu lông chibi 3D — Spec thiết kế

Ngày: 2026-12-19 · Trạng thái: chờ duyệt · Thư mục dự án: `d:\jerry\game_cau_long\badminton\`

## 0. Tóm tắt một đoạn

Game cầu lông 3D chạy trên trình duyệt máy tính. Người chơi điều khiển một nhân vật chibi (Kai), góc nhìn thứ ba thấp sau lưng, xoay camera bằng chuột. Cầu bay tới **vòng ngắm** mà tâm màn hình chiếu xuống sân. Kiểu đánh (đập, phông, bỏ nhỏ, tạt, vợt cầu, bỏ nhỏ lưới) do **nút bấm × độ cao quả cầu lúc chạm** quyết định. Mỗi cú vung có **cửa sổ thời gian thật**: đánh sai thời điểm thì cầu lệch và yếu, không có ai sửa hộ. Bản đầu gồm **chế độ tập** (máy bắn cầu) và **đấu đơn với máy (bot), 21 điểm**, đúng luật cầu lông cơ bản. Cảm hứng về thể loại, góc camera và cảm giác chơi lấy từ *just volleyball* (temkosoft). Hình ảnh, nhân vật và giao diện là của riêng mình.

## 1. Mục đích và lý do

- Người dùng muốn một game cầu lông có nhân vật chibi, gameplay và góc nhìn tham khảo just volleyball, đổi môn thành cầu lông.
- Bối cảnh (Claude suy ra, người dùng chưa xác nhận): Kai được tạo ra như "nhân vật tay vợt chibi gốc cho game cầu lông" của thương hiệu Jerry Badminton. Game là sản phẩm/nhân vật đại diện cho kênh.
- Thư mục đã có game bóng chuyền 3D (`volleyball/`) chạy tốt, tập trung vào cảm giác điều khiển. Game cầu lông kế thừa khung kỹ thuật đã kiểm chứng đó.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu (v1)**
1. Một trận đánh đơn với bot, từ giao cầu đến hết ván 21 điểm, đúng luật cơ bản.
2. Cảm giác đánh "đã tay": trúng thời điểm thì cầu đi đúng vòng ngắm, cú đập có khựng hình, tiếng "chát", rung camera.
3. Cầu bay như cầu thật: lao nhanh rồi hãm mạnh, rơi gần thẳng đứng, đầu cầu luôn hướng về phía trước.
4. Nhân vật chibi dễ thương, đọc được động tác: nhìn dáng là biết đang đập, bỏ nhỏ hay vợt cầu.
5. Chế độ tập để luyện từng kỹ năng, có số liệu (tốc độ cầu, sai lệch thời điểm theo ms).
6. 60 FPS ổn định trên máy tính tầm trung.

**Không làm trong v1**
- Chơi online, 2 người cùng máy, đánh đôi.
- Tùy biến nhân vật, tiền tệ, mở khóa, xếp hạng, replay.
- Điện thoại/cảm ứng, tay cầm (gamepad).
- Nhạc nền (chỉ có tiếng động tổng hợp).
- Dùng lại rig cũ của Jade-Chibi.glb (chỉ có 3 xương, không đủ để tạo dáng).
- Camera tự bám theo cầu (phím V của bản bóng chuyền). Nó kéo vòng ngắm đi lung tung, mâu thuẫn với cách ngắm.

**Phản mục tiêu (game vẫn chạy nhưng coi như thất bại nếu…)**
- Bấm lúc nào cũng ra cú đẹp (tự ngắm, tự trúng). Mất kỹ năng là mất game.
- Cầu bay như quả bóng: không hãm tốc, rơi theo đường parabol đều.
- Camera giành quyền điều khiển, hoặc chuột có độ trễ hay độ "mượt" làm ngắm chậm.
- Bot gian lận: dịch chuyển tức thời, nhìn trước tương lai hoàn hảo, không bao giờ hỏng.
- Trông như bản sao just volleyball: chép bố cục giao diện, màu vòng chỉ báo, nhân vật hay sân của họ.

## 3. Tham khảo

Nguồn: [trang Steam just volleyball](https://store.steampowered.com/app/5037200/just_volleyball/), [bài review của RealSport101](https://realsport101.com/article/just-volleyball-review-breakout-indie-game-serves-an-ace), [games.gg](https://games.gg/just-volleyball/) và ảnh chụp màn hình trên Steam.

**Lấy ý tưởng (thể loại, cơ chế):**
- Camera thứ ba thấp, sát sau lưng, góc rộng; đối thủ và lưới nằm giữa khung hình.
- Ngắm bằng con trỏ, điểm ngắm hiện thành vòng trên sân, đổi màu theo trong hay ngoài sân.
- Di chuyển hoàn toàn thủ công (WASD), thanh thể lực cho chạy nhanh và nhào cứu.
- Phím hướng đổi tính chất cú đánh (ví dụ giữ S biến cú mạnh thành cú cao sâu).
- Thời điểm và vị trí quyết định chất lượng cú đánh; dễ chơi, khó giỏi; lỗi trông buồn cười chứ không ức chế.
- Bot luyện tập "tạm được", không vô dụng cũng không bất khả chiến bại.
- Quả bóng/cầu có chỉ báo vị trí và vệt bay để luôn theo dõi được.

**Không lấy:** tên, nhân vật, sân, màu sắc, giao diện, âm thanh của họ. Vòng chỉ báo quanh quả cầu dùng màu và hình riêng (xem 6.11).

## 4. Ràng buộc

- Chạy trực tiếp trên trình duyệt desktop (Chrome/Edge mới), không cần cài đặt.
- Stack giống bản bóng chuyền: **Three.js, TypeScript, Vite, Vitest, lil-gui, Web Audio API**. Không dùng file âm thanh, mọi âm thanh tổng hợp bằng code.
- Mô phỏng bước cố định **120 Hz**, tách khỏi tốc độ khung hình (dùng lại `GameLoop` của bản bóng chuyền).
- Mọi thông số gameplay nằm trong một object config duy nhất, chỉnh được trực tiếp trong bảng lil-gui (F3).
- Giao diện tiếng Việt.
- Model dựng trong Blender bằng script (`scripts/`), xuất `.glb`. Blender điều khiển qua Blender MCP (đã cấu hình trong `.mcp.json`). Blender không có trong PATH.
- Dự án độc lập trong `badminton/` với git riêng, giống `volleyball/`. Không sửa `volleyball/` hay `island-game/`.

## 5. Các hướng đã cân nhắc

### 5.1 Cách ngắm — người dùng đã chọn: **vòng ngắm trên sân**
| Hướng | Đánh đổi |
|---|---|
| **Vòng ngắm trên sân** (đã chọn) | Chuột xoay camera; tia từ tâm màn hình chạm sàn tạo vòng ngắm; cầu được giải quỹ đạo để rơi đúng vòng, sai thời điểm thì lệch. Dễ hiểu, giống game tham khảo nhất, người mới vẫn đánh trúng sân. |
| Hướng camera + lực vật lý (như bản bóng chuyền) | Nhiều kỹ năng hơn, nhưng cầu có lực cản rất mạnh nên điều khiển độ dài cú đánh bằng lực tay cực khó; người mới đánh hỏng liên tục. |

### 5.2 Cử động nhân vật — người dùng đã chọn: **tạo dáng bằng code**
| Hướng | Đánh đổi |
|---|---|
| **Tạo dáng bằng code trên các khối rời** (đã chọn) | Kai vốn ghép từ khối rời (game đảo đã làm vậy với `KaiRig`). Dáng là hàm của thời gian hành động, chạy trong bước mô phỏng, nên khoảnh khắc mặt vợt chạm cầu khớp tuyệt đối với cửa sổ thời gian. Tay chân cứng hợp chất chibi. Nhanh và dễ chỉnh. |
| Gắn xương trong Blender + clip AnimationMixer | Mềm mại hơn (khuỷu, gối), nhưng phải dựng lại cả hai model, làm clip mù bằng script, và đồng bộ khung chạm cầu với logic rất khó. |

### 5.3 Nền tảng code — Claude chọn: **dự án mới, chép và sửa module từ bản bóng chuyền**
| Hướng | Đánh đổi |
|---|---|
| **Dự án mới, chép module đã kiểm chứng** (chọn) | Giữ vòng lặp, input, va chạm quét, solver, âm thanh, fx, HUD, debug panel đã có test. Hai game độc lập, không lo sửa bên này hỏng bên kia. |
| Fork nguyên `volleyball/` rồi sửa | Kéo theo rất nhiều thứ phải xóa (block, set, receive, Rapier, bộ xương người lớn). |
| Viết lại từ đầu | Mất công làm lại những phần đã chạy tốt. |

### 5.4 Vật lý nhân vật — Claude chọn: **bỏ Rapier**
Sân cầu lông là mặt phẳng, chướng ngại duy nhất là lưới và biên nhà thi đấu. Di chuyển động học trên mặt phẳng + kẹp vị trí là đủ, bỏ được bước khởi tạo WASM và một lớp phụ thuộc. Camera chỉ cần kẹp trong hộp nhà thi đấu.

## 6. Thiết kế chi tiết

Hệ trục: đơn vị mét, Y hướng lên. Lưới nằm ở z = 0. **Sân người chơi z > 0**, sân đối thủ z < 0. Trục x chạy ngang sân. Nhìn từ sân người chơi về phía lưới là hướng −z.

### 6.1 Sân và nhà thi đấu
- Kích thước theo chuẩn BWF: dài 13.40 (mỗi nửa 6.70); rộng đánh đôi 6.10, rộng đánh đơn 5.18. Vạch giao cầu ngắn cách lưới 1.98. Vạch giao cầu dài đánh đôi cách vạch cuối 0.76 (vẽ cho đủ sân, đánh đơn không dùng). Vạch giữa chia ô giao cầu. Vạch rộng 0.04 m; kích thước tính đến **mép ngoài** vạch (vạch thuộc phần sân trong).
- Lưới: cao 1.524 ở giữa, 1.55 ở cột; cột đặt trên biên dọc đánh đôi; mép trên có dải băng trắng 0.075 m. Lưới dạng lưới mắt cáo (texture alpha) + băng trắng.
- Nhà thi đấu (Claude chọn phong cách): thảm sân xanh lá đậm, vạch trắng; sàn gỗ quanh sân; tường và trần sáng, đèn trần dạng dải; khán đài thấp hai bên có bóng người khán giả low-poly (instanced). Bóng đổ mềm từ một đèn chính. Tông màu sáng, vui, hợp với chibi. Có thể thử `Jade-Arena.glb` có sẵn; nếu không hợp thì dựng thủ tục bằng code (xem mục 9).
- Hình ảnh kiểu toon: vật liệu `MeshToonMaterial` 3 nấc sáng cho nhân vật, vợt, cầu, kèm viền đen bằng vỏ lật mặt (inverted hull, ~0.012 m theo tỷ lệ model). Môi trường dùng vật liệu thường, ít chi tiết để nhân vật nổi bật.

### 6.2 Nhân vật chibi
- **Kai** (người chơi): dùng `Kai-Chibi.glb` có sẵn (tóc cam xoăn, băng đô xanh, áo trắng sọc xanh, vợt ở tay phải). Trong Blender cao ~1.0 m, trong game phóng **×1.4 → cao ~1.4 m** (đầu to, cỡ 40% chiều cao).
- **Tầm với kiểu arcade (người dùng chọn):**
  - Giữ đúng kích thước sân và lưới thật. Bù chiều cao chibi bằng **vợt phóng to 25%** (phóng khối `Racket` quanh cán lúc chạy) và **bật nhảy cao 1.1 m**.
  - Đứng đất, giơ vợt thẳng lên: tâm mặt vợt cao ~1.62 m, ngang tầm lưới. Ở đỉnh cú nhảy: ~2.7 m.
  - Hệ quả có chủ đích: cú đập mạnh thật sự là **đập nhảy** (tốn thể lực). Đứng đất chỉ có **đập nửa lực**, đi gần phẳng.
- **Đối thủ (bot)**: một nhân vật chibi gốc mới, tên tạm **"Mai"** (nữ, tóc đen buộc đuôi ngựa, áo đỏ trắng). Dựng bằng script `scripts/build_mai_chibi.py`, phỏng theo `build_kai_chibi.py`, **giữ đúng quy ước tên khối** của Kai (`Head`, `Hair*`, `Torso`, `Arm_L/R`, `Hand_L/R`, `Leg_L/R`, `Shoe_*`, `Racket`…). Nhờ vậy cùng một code rig chạy được cho cả hai. Xuất `Mai-Chibi.glb` + ảnh xoay vòng (turnaround) để duyệt hình trước khi đưa vào game.
- Vật liệu PBR bóng trong glb được thay lúc chạy bằng vật liệu toon cùng màu gốc + viền.
- **Rig tạo dáng (`ChibiRig`)**, mở rộng từ `KaiRig` của game đảo: gom khối theo tên quanh các khớp:
  - `root`: dịch chuyển/nghiêng cả thân, nhún.
  - `hips`: nghiêng hông.
  - `torso`: xoắn thân trên. Khớp mới so với KaiRig, cần cho cú vung.
  - `head`
  - `armL`, `armR`: khớp vai xoay 3 trục, vợt dính theo `armR`.
  - `legL`, `legR`: khớp hông.

  Tay là một khối liền, không có khuỷu; ở tỷ lệ chibi chấp nhận được. Dáng tay, vợt và đường vung phải đọc rõ.
- **Danh sách dáng (pose)**, mỗi dáng là hàm thuần `(thời gian, tham số) → góc khớp`, trộn mượt giữa các dáng:
  - **Di chuyển:** đứng chờ (nhún nhẹ), bước ngang trái/phải, chạy tiến, lùi, chạy nhanh, nhảy (lên/đỉnh/rơi), tiếp đất (bẹp nhẹ kiểu squash).
  - **Vung vợt:** thuận tay và trái tay (trái tay là bản lật), mỗi họ có dáng tích lực và dáng vung:
    - trên đầu: đập, phông, bỏ nhỏ; đập nhảy khi ở trên không
    - ngang hông: tạt, chặn
    - dưới thấp: vợt cầu, bỏ nhỏ lưới
  - **Giao cầu:** giao thấp tay (thả cầu bằng tay trái, vung từ dưới lên), giao ngắn và giao dài.
  - **Lunge** (bước dài một chân), **nhào cứu** (nằm sấp, tay vợt duỗi), **đứng dậy**.
  - **Sau pha bóng:** ăn mừng (nhảy giơ vợt), tiếc nuối (cúi đầu).
- Nét chibi (Claude chọn): squash & stretch khi tiếp đất, khi nhảy, khi vung mạnh; đầu trễ nhẹ theo thân (lò xo); vệt mờ theo đầu vợt khi vung.

### 6.3 Camera và vòng ngắm
- Camera thứ ba sau lưng, xoay tự do bằng chuột qua Pointer Lock, **không làm mượt input chuột**. Mặc định nhìn về phía lưới.
- Thông số mặc định (chỉnh trong config): FOV 72°, khoảng cách 3.4 m (lăn chuột 2.2–6 m), điểm nhìn cao 1.15 m, độ cao camera tối thiểu 0.35 m, chạy nhanh +5° FOV. Camera bám vị trí nhân vật có giảm chấn nhẹ, nhưng góc xoay theo chuột ngay lập tức. Camera bị kẹp trong hộp nhà thi đấu.
- Rung camera theo xung: cú đập, tiếp đất mạnh, cầu cắm sàn gần người chơi.
- **Vòng ngắm:** tia từ camera qua tâm màn hình (có tâm ngắm nhỏ) cắt mặt sàn tại điểm ngắm.
  - Nếu tia không chạm sàn trong 22 m (đang ngước nhìn lên cao), điểm ngắm đặt trên sàn theo hướng yaw của camera, cách người chơi 22 m (rồi bị kẹp như dưới).
  - Điểm ngắm luôn được hiển thị bằng một vòng tròn phẳng trên sàn: **xanh** khi nằm trong sân đối thủ (khi giao cầu: trong ô giao cầu hợp lệ), **đỏ** khi ở ngoài. Vòng được phép nằm ngoài sân: đánh ra ngoài là lỗi của người chơi.
  - Nếu điểm ngắm nằm bên sân mình, nó bị đẩy sang cách lưới 0.5 m theo hướng ngắm.
- Nhân vật **quay mặt theo hướng camera** (yaw, tối đa 720°/s), di chuyển kiểu strafe; chân chạy dáng bước ngang/lùi theo hướng vận tốc so với thân. Lý do: tay vợt luôn hướng mặt về lưới; quay người theo hướng chạy trông sai với cầu lông.

### 6.4 Di chuyển, nhảy, lunge, nhào, thể lực
| Thông số | Giá trị mặc định |
|---|---|
| Đi | 4.0 m/s |
| Chạy nhanh (Shift, tốn thể lực) | 5.8 m/s |
| Gia tốc đất / hãm | 30 / 36 m/s² |
| Gia tốc trên không | 5 m/s² |
| Trọng lực nhân vật | 22 m/s² |
| Nhảy (Space) | cao **1.1 m** (arcade, bay ~0.63 s); bộ đệm input 120 ms; coyote 70 ms; khởi động 60 ms |
| Lunge (Q) | lao 1.6 m trong 0.22 s theo hướng đang di chuyển (đứng yên thì về phía trước), vùng chạm của vợt +0.35 m trong 0.3 s, hồi 0.35 s |
| Nhào cứu (Q khi đang chạy nhanh) | lao 2.6 m trong 0.35 s, nằm sàn, đứng dậy 0.8 s, vùng chạm của vợt +0.5 m |
| Đang vung vợt | tốc độ di chuyển ×0.5 |

- Nhân vật bị kẹp trong nửa sân của mình kéo dài thêm 2.5 m ra sau và 1.5 m ra hai bên; không qua được mặt phẳng lưới (z ≥ 0.25 cho người chơi, z ≤ −0.25 cho bot).
- **Thể lực:** tối đa 100.

  | Hành động | Tốn |
  |---|---|
  | Chạy nhanh | 18/giây |
  | Lunge | 15 |
  | Nhào | 35 |
  | Đập nhảy | 25 |

  Hồi 22/giây sau 0.6 s không tốn. Không đủ thể lực thì hành động không xảy ra và thanh nhấp nháy đỏ (đập nhảy hạ thành đập thường). Bot chịu cùng luật.

### 6.5 Quả cầu: vật lý và va chạm
- Mô hình lực: `a = g + (−k·|v|·v)`, với k = g / v_t². Vận tốc giới hạn mặc định **v_t = 6.8 m/s**, tương đương k ≈ 0.212 m⁻¹. Không có Magnus/xoáy trong v1. Tích phân giống `integrateBall` của bản bóng chuyền ở 120 Hz.
- Bán kính va chạm với sàn/lưới/thân người: 0.034 m (váy cầu). Khối lượng không cần cho mô hình trên.
- **Hướng hiển thị:** đầu cầu (đế bần) luôn quay theo vận tốc. Ngay sau mỗi cú đánh, cầu "lật" từ hướng cũ sang hướng mới trong ~60 ms (chỉ là hình ảnh).
- **Sàn:** chạm sàn lần đầu là kết thúc pha bóng. Điểm rơi là vị trí đế cầu lúc chạm. Cầu nảy nhẹ, nằm lại trên sàn.
- **Gọi trong/ngoài:** trong nếu điểm rơi nằm trong biên đánh đơn (khi giao cầu: trong ô giao cầu chéo hợp lệ) **cộng bán kính đế cầu 0.0125 m**, tức chạm vạch là trong.
- **Lưới:**
  - Phần lưới mắt cáo hấp thụ (vận tốc ×0.1, cầu rơi xuống chân lưới).
  - Dải băng trên cùng (0.075 m) làm cầu "lăn lưới": bật lên nhẹ (vận tốc ×0.25, đẩy lên trên), có thể rơi sang bất kỳ bên nào.
  - Cột lưới là vật cản cứng.
  - Va chạm dùng quét liên tục (swept sphere) như bản bóng chuyền, không xuyên lưới ở tốc độ đập.
- **Thân người:** mỗi nhân vật có 2 capsule (thân + chân) theo tỷ lệ chibi. Cầu chạm thân là **lỗi của người bị chạm** và kết thúc pha bóng. Vợt chạm cầu không tính là chạm thân.
- **Biên nhà thi đấu/trần:** cầu bay ra khỏi hộp nhà thi đấu hoặc chạm trần (cao 12 m) là ngoài, lỗi của người đánh.

### 6.6 Đánh cầu
**Input**
- **Chuột trái — đánh mạnh:** giữ để tích lực (0–0.35 s, vợt kéo ra sau), thả để vung. Bấm nhanh = vung với lực tối thiểu.
- **Chuột phải — đánh nhẹ:** vung ngay khi bấm, không tích lực.
- **Giữ S lúc thả chuột trái — cú cao sâu** (phông/vợt cầu). Cùng tinh thần "phím lùi đổi kiểu cú" của game tham khảo.

**Chọn họ động tác (không phải tự ngắm).** Lúc bắt đầu vung (thả chuột trái/bấm chuột phải), game dự đoán vị trí quả cầu tại thời điểm chạm lý tưởng (= lúc bắt đầu vung + thời gian vung × pha lý tưởng):
- **Vùng cao:** cầu ở ≥ 1.25 m.
- **Vùng giữa:** 0.55–1.25 m.
- **Vùng thấp:** < 0.55 m.

Ngưỡng tính theo nhân vật cao 1.4 m: vai ~0.74 m, đỉnh đầu 1.4 m.
- **Thuận tay/trái tay:** cầu ở bên phải thân (bên tay vợt) là thuận tay, bên trái là trái tay. Trái tay mất 15% tốc độ và cộng 20% độ tản.

Họ động tác chỉ quyết định dáng vung và đường đi của mặt vợt.

**Đường vung uốn về phía cầu, có giới hạn (Claude chọn).** Dáng vung nhận đầu vào là điểm chạm dự đoán. Vai và thân xoay để đưa tâm mặt vợt tới gần điểm đó, nhưng chỉ dời được tối đa:
- ±0.30 m theo chiều dọc
- ±0.35 m sang ngang
- ±0.25 m trước/sau

so với đường vung chuẩn của họ động tác. Cầu nằm ngoài giới hạn này thì mặt vợt không tới được và cú vung trượt. Vị trí đứng vẫn quan trọng, nhưng không cần đặt cầu đúng trên một đường cung mảnh (với tay một khối liền, đường cung cố định sẽ trượt liên tục và gây ức chế). Lunge/nhào cộng thêm vào các giới hạn này (xem 6.4).

**Bảng cú đánh**
| Vùng chạm | Chuột trái | Chuột trái + S | Chuột phải |
|---|---|---|---|
| Cao, trên không | **Đập nhảy** (nhanh nhất, dốc nhất, tốn 25 thể lực) | Phông tấn công (thấp, nhanh) | Bỏ nhỏ nhanh (cắt) |
| Cao, dưới đất | **Đập nửa lực** (gần phẳng) | **Phông sâu** | **Bỏ nhỏ** |
| Giữa | **Tạt cầu** (thẳng, nhanh) | Vợt cầu cao | **Chặn/đẩy nhẹ** |
| Thấp | **Vợt cầu** (cao về cuối sân) | Vợt cầu | **Bỏ nhỏ lưới** (nếu cách lưới ≤ 2.5 m), không thì chặn nhẹ |

**Hồ sơ quỹ đạo** (mọi cú đều nhắm điểm đích = vòng ngắm + độ tản)
| Cú | Cách giải | Thông số mặc định |
|---|---|---|
| Phông sâu | theo đỉnh quỹ đạo | đỉnh 6.0 m |
| Phông tấn công | theo đỉnh | đỉnh 4.0 m |
| Vợt cầu | theo đỉnh | đỉnh 5.5 m |
| Bỏ nhỏ | theo đỉnh | đỉnh = max(điểm chạm, 1.524) + 0.35; đích bị kẹp ≤ 4.5 m sau lưới |
| Bỏ nhỏ nhanh | theo đỉnh | đỉnh = điểm chạm + 0.1 (đi xuống ngay) |
| Bỏ nhỏ lưới | theo đỉnh | đỉnh = 1.524 + 0.2; đích kẹp ≤ 2.6 m sau lưới |
| Chặn/đẩy nhẹ | theo đỉnh | đỉnh 1.9 m; đích kẹp ≤ 4.0 m |
| Tạt cầu | theo tốc độ | 24 m/s × lực |
| Đập nửa lực | theo tốc độ, góc bắn −15° đến +8° | 30 m/s × lực |
| Đập nhảy | theo tốc độ, góc bắn −45° đến −3° (luôn đi xuống) | 52 m/s × lực |

- "Theo đỉnh" dùng `solveLaunchWithDrag` (chép từ bản bóng chuyền, đổi sang mô hình lực của cầu).
- "Theo tốc độ" là solver mới: tìm góc bắn với tốc độ cố định sao cho rơi đúng đích, có tính lực cản.
- Với cú "theo tốc độ":
  - Góc bắn bị kẹp trong khoảng cho phép. Đích xa hơn tầm thì cầu bay theo góc giới hạn và **rơi ngắn** (hoặc dài) **hơn vòng ngắm**.
  - Quỹ đạo thật (có lực cản và trọng lực) vướng lưới thì cầu **đâm lưới thật**.
  - Ví dụ kiểm chứng: đập nhảy chạm ở 2.7 m, cách lưới 3 m, rơi trong sân đối thủ khoảng 3–4 m sau lưới.
- Lực = 0.7 + 0.3 × độ tích lực (chỉ chuột trái).
- Đích nằm ngoài tầm của cú thì bị kẹp về điểm gần nhất trong tầm theo hướng ngắm (cầu rơi ngắn), không tự đổi sang cú khác.

**Thời điểm và vùng chạm của vợt**
- Mỗi cú vung kéo dài 0.24 s (đánh nhẹ 0.18 s). Pha chạm lý tưởng ở 50% thời lượng. Vùng chạm hoạt động từ 15% đến 90%:
  - cú mạnh: sớm tối đa 84 ms, muộn tối đa 96 ms
  - cú nhẹ: sớm 63 ms, muộn 72 ms
- Vùng chạm là một quả cầu bán kính **0.20 m** đặt ở tâm mặt vợt (tính từ dáng ngay trong bước mô phỏng). Va chạm quét giữa quỹ đạo quả cầu và đường đi của tâm mặt vợt trong mỗi bước 1/120 s. Mỗi cú vung chạm tối đa một lần.
- **Sai lệch thời điểm** e = thời điểm chạm thực − thời điểm chạm lý tưởng.

  | Hạng | Điều kiện | Hệ số thời điểm |
  |---|---|---|
  | **Hoàn hảo** | \|e\| ≤ 25 ms | 1.0 |
  | **Tốt** | ≤ 55 ms | 0.85 |
  | **Sớm/Muộn** | > 55 ms, còn trong vùng hoạt động | 0.55 |
  | **Trượt** | cầu không chạm vùng chạm trong vùng hoạt động | không đánh trúng |

- **Độ chuẩn tâm** c = 1 − (khoảng cách **gần nhất** từ tâm cầu tới tâm mặt vợt trong bước chạm) / bán kính vùng chạm. Dùng khoảng cách gần nhất, không dùng điểm chạm đầu tiên, vì điểm chạm đầu tiên luôn nằm trên mặt quả cầu vùng chạm nên c sẽ luôn ≈ 0.
- **Chất lượng** q = hệ số thời điểm × (0.6 + 0.4·c).
- **Hệ quả:**
  - tốc độ cú "theo tốc độ" × (0.6 + 0.4q)
  - độ tản điểm đích: bán kính ngẫu nhiên tối đa 0.15 m (hoàn hảo), 0.6 m (tốt), 1.6 m (sớm/muộn), nhân thêm (1.6 − 0.6c)
  - **lệch có hướng**, áp dụng cho mọi hạng, tỷ lệ với s = min(1, |e| / 80 ms):
    - **sớm** kéo cầu chéo qua thân (sang trái với người thuận tay phải) tới 0.5·s m và dài hơn tới 0.4·s m
    - **muộn** đẩy sang phải tới 0.5·s m, ngắn hơn tới 0.4·s m và đỉnh thấp hơn tới 0.25·s m (dễ đâm lưới với bỏ nhỏ, bỏ nhỏ lưới)

  Không có cơ chế nào kéo cầu về trong sân.
- Hiển thị: chữ hạng ("HOÀN HẢO", "TỐT", "SỚM 68ms", "MUỘN 74ms", "TRƯỢT") bật lên cạnh nhân vật; cú đập hiện tốc độ km/h.

### 6.7 Giao cầu
- Đầu mỗi pha bóng, hai nhân vật được đặt vào đúng ô giao/ô nhận (xem 6.8). Người giao di chuyển tự do trong ô của mình cho tới khi bắt đầu giao; người nhận di chuyển trong ô nhận cho tới khi cầu được đánh.
- **Chuột trái = giao dài** (đỉnh 6.0 m về cuối ô), **chuột phải = giao ngắn** (đỉnh 1.524 + 0.25, rơi gần vạch giao cầu ngắn).
- **Bấm nút = tung nhẹ cầu lên** bằng tay trái: từ tay ~0.85 m lên đỉnh ~1.3 m. **Thả nút = vung** từ dưới lên (Claude chọn).
  - Khoảnh khắc chạm lý tưởng là khi cầu rơi xuống ngang 0.9 m (dưới 1.15 m theo luật), khoảng 0.59 s sau khi bấm. Muốn chạm đúng khoảnh khắc đó thì phải thả nút khoảng 0.47 s sau khi bấm.
  - Thời điểm chấm như mục 6.6. Thả quá sớm hay muộn thì cầu lệch hoặc trượt hẳn.
  - Vung trượt là lỗi giao cầu. Không vung mà để cầu rơi xuống sàn thì giao lại, không mất điểm.
- Vòng ngắm xanh khi nằm trong ô giao chéo hợp lệ. Giao rơi ngoài ô là lỗi.
- Bot giao sau 1.2–2.0 s kể từ khi vào vị trí.

### 6.8 Luật và tính điểm (đánh đơn)
- Mỗi pha bóng một điểm (rally point). Ván **21 điểm**, ở 20–20 phải hơn 2 điểm, đến 29–29 thì điểm tiếp theo thắng (30). Tùy chọn ván ngắn **11 điểm** (10–10 hơn 2, tối đa 15), do Claude đề xuất cho chơi nhanh. Mặc định 21. Trận 1 ván.
- Người thắng pha bóng giao tiếp. Điểm người giao chẵn thì giao từ ô phải (theo góc nhìn của người giao), lẻ thì ô trái. Người nhận đứng ô chéo. Pha đầu tiên: người chơi giao.
- **Ô giao đánh đơn:** từ vạch giao cầu ngắn tới vạch cuối, giữa vạch giữa và biên dọc đánh đơn.
- **Nghỉ giữa ván:** khi một bên đạt 11 điểm thì hiện "Nghỉ giữa ván" 3 giây (bấm bất kỳ để bỏ qua). Không đổi sân trong trận 1 ván.
- **Lỗi** (điểm cho đối phương):
  - cầu rơi ngoài sân
  - cầu chạm lưới rồi rơi bên sân người đánh
  - cầu chạm thân người
  - cầu rơi trong sân mình mà không đỡ
  - giao hỏng: rơi ngoài ô, trượt, chạm lưới rồi rơi bên mình
  - cầu ra khỏi nhà thi đấu hoặc chạm trần
- **Không kiểm tra trong v1:** chạm lưới bằng người/vợt (bị chặn vật lý), vợt qua lưới, đánh hai lần (mỗi cú vung chạm tối đa một lần), cố tình trì hoãn.
- **Kết thúc pha bóng:** thời gian chậm lại còn 30% trong 0.35 s; hiện chữ gọi lỗi ("TRONG!", "NGOÀI", "CHẠM LƯỚI", "CHẠM NGƯỜI", "GIAO HỎNG"); dấu điểm rơi ở lại trên sàn; hai nhân vật làm dáng ăn mừng/tiếc nuối. Sau 2.0 s màn hình mờ nhanh, đặt lại vị trí, vào pha giao tiếp theo.
- **Hết ván:** màn hình kết quả có tỷ số, cú đập nhanh nhất, số cú thắng trực tiếp, số lỗi tự đánh hỏng, sai lệch thời điểm trung bình; các nút "Đấu lại" và "Về menu".

### 6.9 Bot (đối thủ máy)
- Bot điều khiển nhân vật bằng **cùng hệ thống** với người chơi (di chuyển, thể lực, vung vợt, vùng chạm, bảng cú đánh). Nó sinh ra "ý định" mỗi bước mô phỏng: hướng di chuyển, hướng mặt, điểm đích, sự kiện bấm/thả nút. Không có đường tắt vật lý.
- **Nhận thức:** bot chỉ "thấy" cú đánh mới sau một thời gian phản xạ. Dự đoán quỹ đạo có sai số, sai số giảm dần khi cầu tới gần.
- **Đón cầu:** mô phỏng trước quỹ đạo để tìm điểm cầu đi qua vùng chạm ưa thích mà bot kịp tới; chạy tới đó (được chạy nhanh, lunge, nhào nếu cần và đủ thể lực).
- **Chọn cú** theo tình huống, có trọng số ngẫu nhiên:
  - cầu cao và bot ở giữa/trước sân: thường đập
  - cầu cao ở cuối sân: phông hoặc bỏ nhỏ
  - cầu thấp: vợt cầu hoặc bỏ nhỏ lưới
  - cầu ngang hông: tạt hoặc chặn
- **Chọn đích:** khoảng trống xa người chơi nhất trong các góc sân, cộng độ tản theo độ khó.
- **Bấm nút:** bot bấm sao cho sai lệch thời điểm theo phân phối chuẩn N(0, σ). Vào vị trí kém thì vẫn trượt như người.
- **Về vị trí giữa** (z ≈ −3.0, x = 0) sau mỗi cú đánh. Giao cầu: Khó giao ngắn là chính, Dễ giao dài là chính.
- **Ba mức độ khó** (chọn ở menu):

  | Mức | Phản xạ | Tốc độ so với người chơi | σ thời điểm | Độ tản đích |
  |---|---|---|---|---|
  | Dễ | 280 ms | 85% | 60 ms | ×1.6 |
  | Vừa | 200 ms | 93% | 38 ms | ×1.0 |
  | Khó | 140 ms | 100% | 22 ms | ×0.6 |

### 6.10 Chế độ tập
Bên sân đối thủ có một **máy bắn cầu** (vật thể, không phải nhân vật). Các vùng mục tiêu trên sân đối thủ (góc cuối, góc lưới, dọc biên) phát sáng khi được nhắm và tính điểm khi cầu rơi trúng.
1. **Đập cầu:** máy bắn cầu cao (vợt cầu) tới vị trí ngẫu nhiên nửa sân sau của người chơi.
2. **Phòng thủ:** máy đập/tạt về phía người chơi, đếm số lần đỡ qua lưới.
3. **Trên lưới:** máy bắn cầu ngắn sát lưới để tập bỏ nhỏ lưới, chặn và vợt cầu.
4. **Giao cầu:** người chơi giao vào các mục tiêu trong ô giao.
5. **Tự do:** bấm T để máy bắn một quả, R để đặt lại cầu.

Chung cho mọi chế độ:
- Phím B bật/tắt tự bắn; nhịp bắn chỉnh trong menu (1.5–5 s).
- Số liệu: số cú trúng/trượt, cú đập nhanh nhất (km/h), sai lệch thời điểm trung bình, điểm mục tiêu.
- Trong chế độ tập, dấu điểm rơi dự đoán luôn bật.

### 6.11 Giao diện, menu, chỉ báo (tiếng Việt)
**Menu chính**
- Đấu với máy (chọn độ khó Dễ/Vừa/Khó, ván 21/11 điểm)
- Tập luyện (chọn chế độ)
- Cài đặt
- Điều khiển

**HUD trong trận**
```
┌──────────────────────────────────────────────┐
│            KAI  12 ● : 9  MAI                │  ← tỷ số, chấm = người đang giao
│                                              │
│                  (Mai)                       │
│        ─────────── lưới ───────────          │
│                    +      ← tâm ngắm         │
│               ( ◯ )  ← vòng ngắm xanh/đỏ     │
│                 Kai                          │
│  THỂ LỰC ▓▓▓▓▓▓░░          HOÀN HẢO · 168km/h│
└──────────────────────────────────────────────┘
```

**Chỉ báo quả cầu** (Claude chọn thiết kế riêng)
- Bóng đổ tròn ngay dưới cầu.
- Vệt bay màu vàng chanh (đỏ cam khi đập).
- Vòng chỉ báo màu vàng có viền xanh dương quanh cầu khi nó ở xa.
- Mũi tên ở mép màn hình khi cầu ra ngoài khung nhìn.
- Dấu điểm rơi dự đoán trên sàn (vòng nét đứt). Trong trận tắt/bật trong Cài đặt, mặc định bật ở độ khó Dễ, tắt ở Vừa/Khó.

**Menu tạm dừng** (Esc, thả chuột): Tiếp tục, Cài đặt, Về menu.

**Cài đặt:** độ nhạy chuột, đảo trục dọc, âm lượng, hiện điểm rơi dự đoán.

**Màn hình điều khiển:**

| Phím | Tác dụng |
|---|---|
| WASD | Di chuyển |
| Shift | Chạy nhanh |
| Space | Nhảy |
| Chuột trái | Đánh mạnh (giữ để tích lực) |
| Chuột phải | Đánh nhẹ |
| Giữ S khi đánh mạnh | Cú cao sâu |
| Q | Lunge (khi chạy nhanh: nhào) |
| Esc | Tạm dừng |
| F3 | Debug |
| Chế độ tập: T / R / B / 1–5 | Bắn cầu / đặt lại / tự bắn / chọn chế độ |

### 6.12 Âm thanh và hiệu ứng (tổng hợp, không dùng file)
**Âm thanh**
- "Chát" khi vợt chạm cầu: cao độ và độ to theo tốc độ; cú hoàn hảo có thêm tiếng "ting".
- "Bùng" trầm cho cú đập.
- "Lụp" nhẹ cho bỏ nhỏ.
- Tiếng cầu chạm sàn, tiếng lưới.
- Tiếng giày rít khi đổi hướng gấp (đã có `SquealDetector`).
- Tiếng còi khi bắt đầu ván.
- Tiếng khán giả ồ lên với pha dài trên 10 cú đánh, vỗ tay khi ghi điểm.

**Hiệu ứng**
- Khựng hình (hit-stop) 50 ms cho cú đập hoàn hảo, 25 ms cho cú hoàn hảo khác.
- Rung camera khi đập.
- Tia sáng nhỏ ở điểm chạm.
- Bụi nhẹ khi lunge, nhào, tiếp đất.
- Dấu điểm rơi.

### 6.13 Debug và chỉnh thông số
- F3 bật lớp debug: FPS, trạng thái nhân vật, vùng chạm vợt và capsule thân dạng khung dây, quỹ đạo dự đoán, sai lệch thời điểm, và quyết định của bot (vùng chạm định đón, cú chọn).
- Bảng lil-gui chỉnh mọi nhóm config trực tiếp: cầu, di chuyển, camera, cú đánh, bot.
- `DevHooks` (chỉ bản dev) để Playwright điều khiển game và kiểm tra trong trình duyệt, giống bản bóng chuyền.

## 7. Kiến trúc và phần dùng lại

```
badminton/
  src/
    main.ts
    game/        Game (nối hệ thống, thứ tự tick), GameLoop*, GameConfig, GameEvents*, Feedback*, DevHooks*
    core/        InputState*, InputManager*, AudioManager* (thêm âm cầu lông), math*
    shuttle/     ShuttlePhysics (mô hình lực + hướng đầu cầu), ShuttleCollision (sàn/lưới/thân, dùng swept primitives*), ShuttleController
    player/      PlayerController (strafe, kẹp nửa sân), MovementController*, JumpController*, Stamina, LungeDiveSystem,
                 ChibiRig (gom khối theo tên quanh khớp), PoseLibrary + poses/ (di chuyển, vung, giao, ăn mừng), RacketHitbox, BodyHitbox*
    shots/       SwingSystem (tích lực, họ động tác, cửa sổ thời gian), ShotTable (nút × vùng → cú), ShotSolver (theo đỉnh*, theo tốc độ), ShotOutcome (q, độ tản, sớm/muộn), ServeSystem
    match/       RallyReferee (trong/ngoài, lỗi), MatchRules (điểm, người giao, ô giao), MatchFlow (giao → pha bóng → gọi điểm → đặt lại → hết ván)
    ai/          BotPerception, BotBrain (đón cầu, chọn cú, chọn đích, độ khó), BotController (ý định → input ảo)
    training/    Feeder, TrainingManager, TargetZones*, TrainingStats*
    camera/      CameraController* (bỏ Rapier, bỏ chế độ bám cầu), AimRing
    environment/ Court, Net, Hall, Lighting, ToonMaterials
    fx/          ShuttleTrail*, RacketSwoosh, Particles*, ImpactMarker*, CameraImpulse*, HitStop
    ui/          MainMenu, HUD, PauseMenu*, ResultScreen, SettingsMenu, ControlsScreen, DebugPanel*, TuningPanel*
  public/models/ kai.glb, mai.glb, (shuttle.glb nếu dùng model Shuttlecock-Web.glb)
  scripts/       sync-models.mjs (chép glb từ thư mục cha)
  tests/         Vitest, mỗi module có logic một file test
```

- Dấu `*` là module chép từ `volleyball/src` rồi sửa (đổi tên ball → shuttle, bỏ Rapier). Còn lại là module mới.
- Thứ tự một bước mô phỏng (120 Hz):
  1. lấy input (người) / ý định (bot)
  2. hệ thống hành động (vung, giao, lunge/nhào)
  3. di chuyển và nhảy
  4. tính dáng và vị trí mặt vợt
  5. tích phân cầu + va chạm (vợt, thân, lưới, sàn)
  6. trọng tài kiểm tra kết thúc pha bóng
  7. luồng trận đấu
  8. phát sự kiện

  Khung hình chỉ nội suy và vẽ.
- Script Blender mới đặt ở thư mục cha `scripts/` cạnh `build_kai_chibi.py`; glb xuất ra thư mục cha; `sync-models.mjs` chép vào `public/models`.

## 8. Kiểm thử và tiêu chí nghiệm thu

**Kiểm thử đơn vị (Vitest), tối thiểu:**
- Cầu rơi tự do đạt 6.8 ± 0.1 m/s; cú đập 52 m/s chậm dưới 15 m/s trong vòng 0.5 s.
- Solver theo đỉnh và theo tốc độ rơi trong 0.3 m quanh đích (khi đích trong tầm); đập không bao giờ có vận tốc đi lên.
- Bảng cú đánh trả đúng cú cho từng tổ hợp nút × vùng × trên không × khoảng cách lưới.
- Hạng thời điểm, q, độ tản và lệch sớm/muộn đúng công thức.
- Trọng tài: chạm vạch là trong, ô giao chéo đúng theo điểm chẵn/lẻ, lưới rơi bên mình là lỗi, chạm thân là lỗi.
- Tính điểm: 20–20, 29–29 → 30, ván 11; người thắng pha bóng giao tiếp.
- Thể lực: tốn/hồi đúng; không đủ thì không lunge/nhào, đập nhảy hạ cấp.
- Bot: điểm đón dự đoán nằm trên quỹ đạo thật; độ khó đổi phản xạ, tốc độ, σ.

**Kiểm tra trong trình duyệt (Playwright + DevHooks), có ảnh chụp:**
- Vào trận, giao cầu, đánh qua lại; bot đỡ được cú phông và vợt cầu thường xuyên ở mức Vừa.
- Cú đập nhảy hoàn hảo, tích lực đầy, hiện ≥ 150 km/h (tối đa 52 m/s ≈ 187 km/h) và cắm sân đối thủ.
- Bỏ nhỏ muộn đâm lưới; phông ngắm ra ngoài thì vòng đỏ và bị gọi NGOÀI.
- Ván chạy hết tới màn hình kết quả.

**Tiêu chí cảm giác (người dùng chơi thử duyệt):**
- Chuột không trễ.
- Trúng thời điểm thì cảm thấy "đã".
- Nhìn dáng đoán được cú.
- Bot Dễ thắng được sau vài trận, bot Khó thử thách.

**Hiệu năng:** ≥ 60 FPS trên máy tầm trung ở 1080p; mỗi khung dưới 300 draw call (gộp khối tĩnh của nhân vật theo khớp nếu cần).

## 9. Để lại cho người dựng
- Giá trị tinh chỉnh cụ thể (tốc độ, đỉnh quỹ đạo, cửa sổ thời gian, thông số bot) là điểm khởi đầu. Chỉnh trong trình duyệt và ghi lại thay đổi kèm lý do.
- Dùng `Jade-Arena.glb` làm nhà thi đấu hay dựng thủ tục bằng code: người dựng thử và chọn, miễn đạt phong cách 6.1 và hiệu năng.
- Dùng `Shuttlecock-Web.glb` hay tự dựng quả cầu bằng code: chọn cái nào trông rõ hơn ở cỡ nhỏ trên màn hình.
- Chi tiết tạo hình của Mai (khuôn mặt, kiểu tóc cụ thể, phụ kiện): trong khung ở 6.2, có ảnh xoay vòng để người dùng duyệt.
- Cấu trúc nội bộ module, tên hàm, cách chia file test.

## 10. Quyết định Claude tự chọn (người dùng chưa nói, cần kiểm tra khi đọc)
1. Dự án mới `badminton/` chép module từ bản bóng chuyền; bỏ Rapier.
2. Nhân vật quay mặt theo camera và di chuyển kiểu strafe.
3. Kai cao ~1.4 m trong game, vợt to hơn 25%, nhảy 1.1 m (cách bù tầm với do người dùng chọn; các con số do Claude đặt). Đối thủ là nhân vật mới "Mai" dựng theo quy ước tên khối của Kai.
4. Bảng cú đánh: chuột trái = mạnh (giữ tích lực), chuột phải = nhẹ, giữ S = cú cao sâu; họ động tác chọn tự động theo độ cao cầu; đứng đất chỉ đập nửa lực.
5. Cú vung 0.24 s, cửa sổ hoạt động 15–90%, hạng ±25/±55 ms, vùng chạm vợt 0.20 m, độ tản tối đa 0.15/0.6/1.6 m, lệch sớm/muộn tỷ lệ theo sai lệch.
5b. Đường vung uốn về phía cầu trong giới hạn ±0.30/±0.35/±0.25 m.
5c. Giao cầu: bấm tung cầu, thả vung; để cầu rơi không vung thì giao lại.
6. Có thanh thể lực (chạy nhanh, lunge, nhào, đập nhảy).
7. Vòng ngắm theo tâm màn hình; ngước nhìn lên thì điểm ngắm dời ra xa (tối đa 22 m) — người chơi phải hạ tầm nhìn để ngắm, đó là một kỹ năng.
8. Trận 1 ván 21 điểm (thêm tùy chọn ván 11). Bot 3 mức độ khó.
9. Bỏ chế độ camera tự bám cầu.
10. Phong cách toon + viền, nhà thi đấu thảm xanh, chỉ báo cầu màu vàng/xanh dương riêng.

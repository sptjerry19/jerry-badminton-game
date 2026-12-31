# Workflow V3 — Full 3D Reconstruction

## Quy tắc ưu tiên (ghi đè các quy tắc V1 bên dưới khi mâu thuẫn)

Lệnh mặc định không tham số: UPGRADE FULL RECONSTRUCTION, mục tiêu photorealistic realtime. CREATE cũng dùng chuẩn này. Chỉ dùng POLISH khi người dùng yêu cầu chỉnh nhẹ. AUTO tối đa hai nhánh độc lập. Không tự đổi reasoning; ưu tiên Medium cho triển khai, High cho thiết kế và QA nếu host cho phép.

### 0. Phạm vi và hợp đồng
- Kiểm kê toàn bộ asset nhìn thấy, kể cả geometry sinh bằng code, GLB, texture, rig, môi trường và fallback. Truy vết từ runtime đến nguồn tạo asset; xác định lệnh build/export và cache.
- Lưu baseline runtime, cận cảnh từng asset, clay render (vật liệu trung tính), wireframe, pose và số đo hiệu năng. Ghi camera, ánh sáng, độ phân giải và phiên bản.
- Lập asset manifest: ID, source, runtime path, mức chất lượng, reference, lỗi, phương án REBUILD/REPLACE/REFINE/KEEP, tiêu chí và trạng thái. KEEP chỉ khi có bằng chứng đạt mục tiêu; không giữ mesh chỉ vì đã tồn tại.
- Cho phép đổi phong cách chibi sang người thật theo mục tiêu photorealistic; giữ nhận diện, màu đội, tên, gameplay, API, luật, collision, điểm tiếp xúc vợt/cầu và khả năng điều khiển. Không sửa test để hợp thức hóa lỗi.
- Dùng ảnh tham chiếu thật nhiều góc, asset có giấy phép phù hợp, hoặc tự dựng bằng Blender. Ghi nguồn và giấy phép. Không tự nhận có công cụ/asset nếu chưa kiểm tra.

### 1. Geometry gate — bắt buộc trước khi polish
- Tái dựng hình bao, tỷ lệ, cấu trúc giải phẫu/cơ khí/kiến trúc. Không dùng primitive ghép sơ sài làm asset chính cuối cùng. Không coi subdivision đơn thuần là tái dựng.
- Nhân vật: mesh cơ thể, mặt, mắt, tóc, bàn tay, trang phục, giày; retopology, UV, skin weights, rig tương thích hoặc retarget. Kiểm tra các pose và chuyển động thực tế.
- Môi trường: kết cấu thật, độ dày, các lớp kiến trúc, ghế, lối đi, lan can, trần, đèn, bảng điểm. LOD/impostor được phép ở xa nếu không lộ tại camera gameplay.
- Props: kích thước, chi tiết cấu tạo, điểm gắn và pivot. Bake chi tiết high-poly sang normal/AO khi phù hợp.
- QA so clay render và silhouette trước/sau cùng camera, pose, ánh sáng. Phải chỉ ra lỗi hình học đã sửa trên từng asset cần rebuild. Không chấp nhận chỉ đổi màu, đèn, hậu kỳ hoặc tăng polygon.
- Nếu không đạt gate, không đánh dấu hoàn tất; sửa lại hoặc báo blocker.

### 2. Điều phối
| Agent | Đầu ra | Phụ thuộc |
|---|---|---|
| L | manifest, reference, hợp đồng runtime, tích hợp | baseline |
| G1 | nhân vật, rig, animation | hợp đồng rig |
| G2 | kiến trúc, sân, khán đài | hợp đồng kích thước |
| G3 | vợt, cầu, props, crowd variants | hợp đồng pivot |
| M | PBR, UV bake, texture | mesh/UV đã chốt |
| C | ánh sáng, camera, hậu kỳ | blockout; hoàn thiện sau M |
| P | LOD, nén, benchmark | asset tích hợp |
| Q | review độc lập, gameplay regression | mỗi gate |
G1/G2/G3 có thể song song trên file riêng, AUTO tối đa hai nhánh. M có thể thử shader sớm nhưng bake sau UV. L là người duy nhất merge. Không ghi đè thay đổi người dùng. Một GPU thì xếp hàng render.

### 3. Jerry Badminton — hướng triển khai nếu nhận diện đúng repo
- Kiểm tra scripts/characters và quy trình xuất GLB; sửa nguồn sinh asset, không chỉ sửa bản export. Xác minh loader dùng GLB mới, không rơi về fallback.
- src/court/Venues.ts: championship() dùng ring/crowd texture; dựng lại tầng ghế, lối đi, cấu trúc mái và crowd theo LOD. src/court/Structures.ts: thay các khối thô nổi bật bằng geometry có cấu tạo.
- src/court/CourtView.ts: nâng cấp thảm, vật liệu và chi tiết nhưng giữ kích thước sân/đường biên. src/court/Lighting.ts: cân sáng sau khi geometry đạt. src/court/CourtScoreboard.ts: giữ cập nhật điểm, tránh bị che.
- Kiểm tra các đường dẫn trên còn đúng ở branch hiện hành. Áp dụng toàn bộ asset trong phạm vi người dùng yêu cầu, không chỉ arena mẫu.
- Mục tiêu thử nghiệm 60 FPS desktop, 30 FPS mobile với preset thích hợp; ghi thiết bị và số đo, không tự tuyên bố đạt. Không đánh đổi khả năng nhìn cầu, lưới và đường biên. RTX 5060 8GB là đích desktop, không giả định GPU này có sẵn.

### 4. Nghiệm thu bắt buộc
- GATE A: manifest đầy đủ, reference và baseline.
- GATE B: geometry mới đạt reference ở clay render, cận cảnh và gameplay camera.
- GATE C: vật liệu, ánh sáng, bóng, phản chiếu, chiều sâu, camera, hậu kỳ theo 12 mục bên dưới.
- GATE D: build/export/load runtime; xác nhận URL/hash hoặc định danh asset mới và không fallback. Kiểm tra animation, collision, gameplay, test hiện có.
- GATE E: ảnh before/after cùng camera/pose, cận cảnh, clip gameplay nếu có, benchmark và danh sách asset đã thay. QA phải xem ảnh thật; thiếu khả năng xem thì CHƯA XÁC MINH.
- Không lấy số dòng code, polygon, build pass hoặc pixel difference làm bằng chứng duy nhất về chất lượng. Không lấy render Blender thay cho runtime game.
- Không giới hạn cứng hai vòng sửa cho full reconstruction. Chia milestone, lưu checkpoint; mặc định hai vòng mỗi milestone để kiểm soát hạn mức, nếu chưa đạt thì đổi phương án hoặc báo CHƯA ĐẠT và tiếp tục khi có ngân sách. Không tự hạ chuẩn, không hứa chạy vô hạn.
- Bàn giao nguồn, asset xuất, manifest, ảnh, số đo, test, blocker. Không tự push/deploy nếu chưa được yêu cầu.

---

## Quy trình nền và 12 tiêu chuẩn (áp dụng sau các quy tắc V3)

# Quy trình tạo mới và nâng cấp mô hình 3D

Dùng cho Blender, Three.js và WebGL. Một agent có thể lần lượt đảm nhiệm các vai trò. Khi có nhiều agent, chia việc theo tài nguyên mà từng người được sửa. Chỉ agent điều phối được ghi bản tích hợp cuối.

## 1. Bắt đầu bằng một yêu cầu

Đặt tệp này ở thư mục gốc dự án hoặc chỉ rõ đường dẫn khi giao việc. Thay phần trong ngoặc vuông. Bỏ các dòng tùy chọn nếu dự án đã có quy ước.

```text
Đọc workflow.md và đảm nhiệm vai trò L. Triển khai đến bước bàn giao.
Nhiệm vụ = [CREATE hoặc UPGRADE] [tên mô hình và đường dẫn]
Mục đích = [ảnh tĩnh, game, hoạt cảnh hoặc tài nguyên 3D dùng lại]
Tham chiếu = [ảnh, thư mục, kích thước hoặc mô tả]
Ưu tiên = [2–3 đặc điểm nhìn thấy được]
Giữ nguyên = [phong cách, rig, camera, API hoặc giới hạn khác]
Đầu ra = [định dạng, nền tảng và mục tiêu hiệu năng nếu có]
Điều phối = AUTO. Cho phép dùng agent phụ cho các phần độc lập.
Tự kiểm tra bản thật, sửa lỗi và báo cáo kèm bằng chứng.
```

**Ví dụ tạo mới**

> Đọc workflow.md. CREATE một cây vợt chibi theo ảnh trong refs/racket/ để dùng trong game Three.js. Giữ đầu vợt hình oval, đúng vị trí tay cầm và màu nhận diện. Bàn giao bản Blender và GLB đã kiểm tra trong game. Chạy AUTO, được phép chia agent.

**Ví dụ nâng cấp**

> Đọc workflow.md. UPGRADE car.blend. Sửa cảm giác sơn nhựa và phần kính quá tối. Giữ nguyên dáng xe, kích thước và góc máy gốc. Chạy SERIAL. Lưu bản mới và ảnh so sánh cùng góc.

### Chọn cách chạy

| Chế độ | Cách điều phối |
|---|---|
| SERIAL | Một agent thực hiện các vai trò theo thứ tự ở mục 3. Dùng khi sửa nhỏ hoặc phải thao tác trực tiếp trên một tệp. |
| AUTO | Mặc định chạy tuần tự. Khi được phép và có công cụ, tách tối đa hai nhánh độc lập cùng lúc để tiết kiệm hạn mức. |
| PARALLEL | Chạy đồng thời mọi nhánh đã đủ đầu vào, trong giới hạn tài nguyên và quyền được cấp. Chờ tại các điểm tích hợp. |
| MANUAL | L viết phiếu giao việc cho từng phiên. Mỗi phiên chỉ thực hiện vai trò được giao và trả phiếu bàn giao. L ghép kết quả khi người dùng yêu cầu tiếp tục. |

Đây là quy ước giao việc trong tài liệu. Nếu công cụ không hỗ trợ tạo agent, dùng SERIAL hoặc mở các phiên riêng theo MANUAL. Có thể bắt đầu ở mức suy luận Medium và dành High cho lỗi khó. Tệp này không tự đổi cấu hình model.

## 2. L xác định phạm vi và lưu mốc ban đầu

1. Đọc yêu cầu, quy ước dự án và phần mã hoặc scene liên quan. Xác định công cụ có thể chạy, khả năng xem ảnh, thiết bị đích và định dạng cần giao. Bảo toàn thay đổi đang có của người dùng.
2. Chọn thư mục làm việc riêng cho lần chạy, ví dụ `work/3d/vot-01/`. Dùng tên phiên bản mới nếu đã tồn tại. Các đường dẫn bên dưới tính từ thư mục này.
3. Chốt các mục có thể kiểm tra trong `brief.md`. Ghi ảnh chuẩn, đặc điểm nhận diện, kích thước, trục, đơn vị, pivot, tên object và material slot, vùng UV, rig, góc máy, đích xuất và phần cấm sửa. Ghi rõ chi tiết phải suy đoán khi thiếu ảnh. Chỉ hỏi khi thiếu quyết định làm thay đổi đáng kể sản phẩm.
4. Chọn nhánh phù hợp bên dưới. Chụp hoặc render bằng công cụ thật. Lưu thiết lập tái tạo ảnh trong `brief.md`, gồm camera, pose, khung hình, độ phân giải, ánh sáng, quản lý màu và seed nếu có.
5. Ghi vai trò cần chạy, đầu vào, tệp được sửa và trạng thái trong `status.md`. L là người duy nhất cập nhật tệp này. Với mỗi đầu việc, ghi một trong các trạng thái Chờ đầu vào, Sẵn sàng, Đang làm, Chờ kiểm tra, Hoàn tất hoặc Bị chặn. Với việc nhỏ, có thể gộp cả hai ghi chú vào một tệp.

| Nhánh | Mốc ban đầu | Điều kiện để làm chi tiết |
|---|---|---|
| CREATE · Tạo mới | G dựng khối thô đúng tỷ lệ. Lưu ảnh ở `baseline/` và ghi rõ đây là bản dựng thô. | Đối chiếu hình bao, kích thước và các mốc chính với ảnh hoặc mô tả. L chốt khối, pivot và tên bộ phận. |
| UPGRADE · Nâng cấp | Lưu ảnh gốc ở `baseline/` và số đo hiệu năng nếu cần. Tạo bản làm việc riêng. | L xác định lỗi có thể quan sát, thứ tự ưu tiên và phần cần giữ. Nếu không thể render bản gốc, ghi lý do và tránh kết luận so sánh thiếu bằng chứng. |

Với UPGRADE, chỉ mở các nhánh cần thiết. Ví dụ, khi sơn xe trông như nhựa, thử vật liệu dưới ánh sáng trung tính trước khi quyết định chỉnh đèn. Nếu hình khối đạt yêu cầu thì giữ nguyên mesh.

## 3. Phân vai và thứ tự thực hiện

| Mã | Vai trò | Phần được ghi | Kết quả trả cho L |
|---|---|---|---|
| L | Điều phối và tích hợp | Brief, trạng thái, scene chính, mã dùng chung và bản phát hành | Phạm vi, bản tích hợp, quyết định nghiệm thu |
| G | Hình học | `geo/` | Khối thô, mesh, UV, pivot, thông tin rig và slot |
| M | Vật liệu | `mat/` | Texture, shader, quy tắc gán slot và ảnh mẫu |
| C | Camera và ánh sáng | `look/` | Camera, đèn, môi trường, hậu kỳ và cấu hình kiểm tra |
| P | Hiệu năng và xuất tệp | `perf/` | Cấu hình xuất, bản tối ưu riêng, số đo và cách đo |
| Q | Kiểm tra hình ảnh | `qa/` | Ảnh đối chiếu, lỗi theo mức độ và kết quả kiểm lại |

### Chạy tuần tự

1. **L** chốt yêu cầu và mốc ban đầu. **G** dựng khối thô nếu tạo mới.
2. **G** hoàn thiện mesh và UV. **M** tạo, gán và kiểm tra vật liệu trên mesh đã chốt.
3. **C** hoàn thiện ánh sáng, camera và hậu kỳ. **L** tích hợp các thành phần.
4. **P** đo, tối ưu nếu cần và xuất bản thử. **Q** xem bản tích hợp trong môi trường đích.
5. **L** giao lại lỗi cho đúng vai trò. Chạy lại phần chịu ảnh hưởng và bước kiểm tra cuối trước khi bàn giao.

### Chạy song song

Khi chia thủ công, giao G mục 02, M các mục 03, 06, 08, C các mục 04, 05, 06, 07, 09, 10, P mục 11 và Q mục 12. L giữ mục 01 và quyết định nghiệm thu. M và C cùng kiểm tra phản chiếu ở mục 06 nhưng mỗi bên chỉ sửa phần của mình.

| Đợt | Công việc có thể chạy cùng lúc | Điểm phải chờ |
|---|---|---|
| 1 · Sau khi chốt khối | G làm mesh và UV. M thử shader trên mẫu. C dựng đèn và camera trên bản sao khối thô. P chuẩn bị phép đo. | M chỉ bake texture theo mesh sau khi G chốt UV, topology và phiên bản mesh. |
| 2 · Sau khi chốt mesh | M hoàn thiện texture. C kiểm tra bố cục và bóng bằng vật liệu trung tính. P kiểm tra kích thước, rig và khả năng xuất. | L nhận đủ các phần đã chọn, xác nhận cùng phiên bản rồi ghép vào scene chính. |
| 3 · Sau khi tích hợp | Q kiểm tra ảnh. P đo trên cùng bản tích hợp ở phiên riêng hoặc nối tiếp nếu dùng chung GPU. | Mọi thay đổi sau lần đo phải được kiểm lại trên bản cuối. |
| 4 · Sau khi có lỗi | Các vai trò sửa lỗi độc lập trên bản sao riêng. | Nếu G đổi UV hoặc topology, thông báo cho M và P để tạo lại dữ liệu phụ thuộc trước khi L ghép. |

**Quy tắc tránh xung đột**

- Không để hai agent lưu cùng một tệp `.blend`, `.glb`, texture, scene hoặc module. Với Blender, giao collection riêng trong bản sao hoặc script độc lập. Với Three.js, tách module hoặc dùng worktree riêng nếu dự án hỗ trợ.
- L ghép theo thứ tự mesh, vật liệu, ánh sáng, camera, hậu kỳ rồi cấu hình xuất. Kiểm tra tên trùng, đường dẫn texture và phiên bản sau mỗi lần ghép. Nếu hai thay đổi đụng cùng tài nguyên, L xếp chúng nối tiếp.
- Mỗi agent ghi kết quả vào thư mục của mình. Khi chạy nhiều phiên, ghi mã bản đầu vào trong phiếu bàn giao. L loại bản đã lỗi thời và chỉ yêu cầu làm lại phần bị ảnh hưởng.
- Trên một GPU, xếp hàng các lượt render nặng. Đo hiệu năng khi GPU không bận tác vụ khác.

## 4. Mười hai nhiệm vụ kiểm soát chất lượng

Dùng mã số để giao việc. Mỗi vai trò chỉ xử lý các mục liên quan. Ghi lý do khi bỏ qua một mục có ảnh hưởng đến yêu cầu.

### 01 · L — Chất lượng tổng thể

Đánh giá ở kích thước người dùng thực sự nhìn thấy. Xếp ưu tiên cho hình dáng, tỷ lệ, đặc điểm nhận diện, khả năng đọc hình và lỗi nổi bật. Chọn tối đa ba mục tiêu chính cho mỗi lượt sửa. Giữ phong cách gốc, kể cả các tỷ lệ cách điệu có chủ ý.

### 02 · G — Hình học và bề mặt

So hình bao ở góc chính diện, bên và ba phần tư. Kiểm tra normals, đường nối, mặt trùng, xuyên mesh, độ cong và biến dạng khi tạo dáng. Chỉ bevel hoặc subdivision ở nơi cải thiện đường viền hay vệt sáng. Kiểm tra pivot, tỷ lệ và UV sau khi xuất.

### 03 · M — Vật liệu PBR

Tách các bề mặt có tính chất khác nhau. Kiểm tra base color, roughness, metallic, normal và chi tiết độ cao khi cần. Phân biệt dữ liệu màu với bản đồ thông số. Kiểm tra hướng normal, độ giãn UV, tỷ lệ vân và cách engine đích đọc từng kênh texture.

### 04 · C — Ánh sáng

Chọn hướng sáng chính theo hình khối và bối cảnh. Thêm ánh sáng bù, viền hoặc môi trường khi có tác dụng. Kiểm tra vùng sáng bị cháy và vùng tối mất chi tiết. Với game, kiểm tra cả lúc nhân vật quay lưng hoặc di chuyển ra mép sân.

### 05 · C — Bóng đổ

Xem sát chân đế, bánh xe, bàn chân và vùng giao nhau. Sửa vật thể lơ lửng, bóng tách chân, rò sáng, sọc và rung khi camera di chuyển. Điều chỉnh độ mềm, phạm vi bóng và bias phù hợp tỷ lệ cảnh. Tránh cộng dồn nhiều lớp AO gây viền đen.

### 06 · M và C — Phản chiếu

M kiểm tra độ nhám, Fresnel và đặc tính kính hoặc kim loại. C bố trí nguồn sáng và môi trường để đường phản chiếu diễn tả được hình khối. Xem ít nhất hai góc khi độ phản chiếu là tiêu chí chính. Đối chiếu trong engine đích sau khi xuất.

### 07 · C — Chiều sâu

Tách chủ thể với nền bằng tương phản, bố cục và khoảng cách. Chỉ dùng sương, ánh sáng thể tích hoặc độ sâu trường ảnh khi phù hợp. Với game cầu lông, kiểm tra quả cầu, lưới và đường biên vẫn đọc được trong chuyển động.

### 08 · M — Khắc phục bề mặt trông như nhựa

Kiểm tra tỷ lệ vân, độ rộng vệt sáng và sự khác biệt giữa các vật liệu. Thêm biến thiên nhẹ ở roughness hoặc normal khi có cơ sở từ ảnh mẫu. Giữ bề mặt sạch cho phong cách chibi. Không tự thêm bụi, vết xước hoặc lão hóa.

### 09 · C — Camera và bố cục

Khớp góc chụp, tiêu cự, phối cảnh và vị trí chủ thể với ảnh chuẩn. Giữ một camera kiểm tra cố định. Nếu cần thay camera trình bày, xuất riêng ảnh góc mới. Với game, kiểm tra vật cản và khả năng nhìn thấy chủ thể ở các tỷ lệ màn hình mục tiêu.

### 10 · C — Hậu kỳ và quản lý màu

Kiểm tra phơi sáng, tone mapping, khử răng cưa và chuyển đổi màu đầu ra. So ảnh bật và tắt hiệu ứng. Giảm bloom, độ sắc hoặc tương phản nếu mất chi tiết. Kiểm tra đường biên mảnh, tóc, dây vợt và các bề mặt sáng khi chuyển động.

### 11 · P — Hiệu năng và tài nguyên GPU

Xác nhận thiết bị thực tế. Nếu đích là RTX 5060 8 GB nhưng máy đo dùng GPU khác, ghi tên máy đo và để kết quả trên RTX ở trạng thái chưa xác minh.

- **Blender** — Thử Cycles GPU và OptiX khi khả dụng. Dùng preview nhẹ, adaptive sampling và denoise khi phù hợp. Ghi thời gian render, độ phân giải, samples và VRAM nếu đo được. Kiểm tra chi tiết nhỏ sau khử nhiễu.
- **Three.js / WebGL** — Đo ở cùng camera, độ phân giải, tỷ lệ điểm ảnh và đoạn chuyển động sau khi tải xong. Ghi FPS hoặc thời gian khung hình, draw calls, số tam giác và dung lượng tải. Chọn LOD, instancing, nén texture hay giảm phạm vi bóng theo nguyên nhân đo được.
- **Xuất tài nguyên** — Mở lại tệp xuất trong ứng dụng đích. Kiểm tra texture, scale, trục, pivot, rig và animation nếu có. Ghi rõ hiệu ứng nào phụ thuộc scene hoặc shader riêng.

### 12 · Q — Kiểm chứng trực quan

Mở và xem ảnh render thật. Ưu tiên góc sử dụng chính, góc ba phần tư và cận cảnh khu vực vừa sửa. Với mô hình xem được mọi phía, bổ sung trước, sau, trái, phải và trên khi cần. Với hoạt cảnh, xem cả chuyển động giữa các tư thế.

So bản nâng cấp với ảnh gốc cùng điều kiện, chỉ thay yếu tố đang đánh giá. So bản tạo mới với ảnh tham chiếu và yêu cầu đã chốt. Nếu không có công cụ xem ảnh, ghi rõ phần chưa kiểm chứng và bàn giao ảnh đã tạo nếu có.

## 5. Vòng sửa và điều kiện bàn giao

- **Tiết kiệm hạn mức** — Dùng preview cạnh dài khoảng 960 px cho lượt đầu. Gom các sửa đổi liên quan trước khi render. Chỉ mở lại ảnh, mã và vùng thay đổi cần thiết. Kiểm tra cận cảnh ở độ phân giải đích khi lỗi quá nhỏ để thấy trong preview.
- **Xử lý lỗi** — Q ghi góc nhìn, vị trí lỗi, ảnh bằng chứng, mức ảnh hưởng, người phụ trách và điều kiện kiểm lại. Sửa lỗi làm hỏng chức năng hoặc sai hình dáng trước, rồi đến lỗi dễ thấy và tinh chỉnh.
- **Giới hạn vòng lặp** — Mặc định tối đa hai vòng sửa sau preview đầu. Nếu cùng lỗi lặp lại, đổi cách chẩn đoán. Hết ngân sách mà còn lỗi bắt buộc thì lưu bản tốt nhất, ghi việc còn lại và đánh dấu chưa đạt. Người dùng có thể đổi giới hạn này.
- **Kiểm tra cuối** — Render hoặc chạy bản cuối đúng cấu hình đích. Nếu tối ưu khiến hình ảnh xấu đi, so với mốc đã lưu và khôi phục riêng thay đổi gây lỗi. Giữ nguyên các thay đổi khác của người dùng.

### Ví dụ chia việc khi nâng cấp xe

Nếu lỗi chính là thân xe sơn bóng như nhựa, L khóa camera và lưu ảnh gốc. M thử độ nhám mới trong khi C dựng môi trường kiểm tra trên bản sao. L xem lần lượt bản chỉ đổi sơn, bản chỉ đổi ánh sáng và bản kết hợp ở cùng góc. Giữ thay đổi giải quyết được lỗi. Q kiểm tra lại ở góc ba phần tư và cận cảnh nắp ca-pô. Chỉ gọi G nếu vệt phản chiếu vẫn gãy do bề mặt mesh.

### Danh sách nghiệm thu của L

- [ ] Đúng phạm vi, tỷ lệ, đặc điểm nhận diện và phong cách đã chốt.
- [ ] Không phát hiện lỗi hình học, texture, ánh sáng hay camera gây ảnh hưởng ở góc sử dụng chính.
- [ ] Mở được bản bàn giao và kiểm tra chức năng liên quan trong môi trường đích.
- [ ] Có ảnh đối chiếu và kết quả đo cho từng yêu cầu hiệu năng đã đặt ra.
- [ ] Tệp nguồn, tệp xuất theo yêu cầu và tài nguyên phụ thuộc có đường dẫn rõ ràng.
- [ ] Liệt kê phần chưa kiểm chứng, giới hạn và cách tái tạo kết quả.

Đánh dấu **ĐẠT** khi mọi tiêu chí bắt buộc có bằng chứng. Dùng **CHƯA ĐẠT** nếu còn lỗi bắt buộc và **CHƯA XÁC MINH** nếu thiếu điều kiện kiểm tra. Ghi riêng các tiêu chí không áp dụng. Build thành công chỉ xác nhận bước build.

## 6. Phiếu dùng khi chia agent thủ công

L sao chép mẫu dưới đây cho từng agent. Chỉ gửi phần brief liên quan và đường dẫn đầu vào cần dùng.

```text
Đọc workflow.md, mục 3 và các nhiệm vụ được giao ở mục 4.
Vai trò = [G / M / C / P / Q]
Thư mục lần chạy và bản đầu vào = [...]
Nhiệm vụ số = [...]
Phần phải giữ nguyên = [...]
Chỉ được ghi vào = [...]
Có thể làm ngay = [...]
Phải chờ = [đầu ra cụ thể của agent khác hoặc không có]
Điều kiện hoàn thành = [...]
Không ghi scene chính. Trả phiếu bàn giao theo mẫu bên dưới.
```

**Mẫu bàn giao cho L hoặc cho phiên tiếp theo**

```text
Vai trò và phiên bản đầu vào =
Việc đã hoàn thành =
Tệp đầu ra và cách tích hợp =
Ảnh đã xem, phép đo và điều kiện kiểm tra =
Lỗi còn lại hoặc phần chưa xác minh =
Thay đổi ảnh hưởng đến agent khác =
Bước tiếp theo và điều kiện để tiếp tục =
```

Khi tiếp tục ở phiên mới, L đọc trạng thái và phiếu mới nhất, kiểm tra phiên bản đầu vào rồi tiếp tục từ bước chưa hoàn thành. Báo cáo cuối cho người dùng gồm bản bàn giao, ảnh so sánh, điều đã cải thiện, số đo thực tế và các giới hạn còn lại.

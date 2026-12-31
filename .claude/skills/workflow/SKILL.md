---
name: workflow
description: "Tái dựng toàn bộ đồ họa 3D (Blender, Three.js, WebGL) theo Workflow V3 khi người dùng gọi workflow. Mặc định UPGRADE FULL RECONSTRUCTION hướng photorealistic realtime, qua năm cổng nghiệm thu A–E. Giữ gameplay, rig và API."
argument-hint: "[upgrade | create <đối tượng> | polish] [mục tiêu hoặc giới hạn]"
disable-model-invocation: true
---

# Workflow V3 · Tái dựng 3D toàn phần

Đọc hết [quy trình V3](references/workflow.md) trước khi làm. Đường dẫn đầy đủ là `${CLAUDE_SKILL_DIR}/references/workflow.md`. Phần "Quy tắc ưu tiên" ở đầu tài liệu luôn thắng phần "Quy trình nền" bên dưới.

## 1. Chọn chế độ

| Lệnh | Chế độ |
|---|---|
| Không tham số, hoặc `upgrade` | UPGRADE FULL RECONSTRUCTION, mục tiêu photorealistic realtime, AUTO |
| `create <đối tượng>` | CREATE, cùng chuẩn chất lượng |
| `polish`, hoặc người dùng nói rõ chỉ chỉnh nhẹ | POLISH: chỉnh vật liệu, ánh sáng, chi tiết trên mesh sẵn có |

- Bắt đầu ngay, không chờ thêm tin nhắn và không dừng ở bước in hướng dẫn. Tôn trọng yêu cầu chỉ xem hoặc chỉ giải thích.
- Không tự chuyển sang POLISH vì việc lớn, thiếu công cụ hay thiếu ngân sách. Gặp các trường hợp đó thì báo blocker.
- Phạm vi là **mọi asset nhìn thấy được**, không phải một scene mẫu. Người dùng nêu mục tiêu hẹp hơn thì theo họ.
- Không đưa văn bản người dùng thẳng vào lệnh shell.

### Quy tắc cũ bị V3 thay thế

Phần quy trình nền vẫn còn các câu sau. Ở UPGRADE và CREATE, bỏ qua chúng:

| Câu cũ | Thay bằng |
|---|---|
| Tối đa ba mục tiêu hoặc thay đổi mỗi lượt | Xử lý hết manifest, chia theo milestone |
| Hình khối đạt thì giữ mesh, chỉ mở nhánh cần thiết | KEEP phải có bằng chứng đạt mục tiêu |
| Giữ phong cách gốc, giữ sạch kiểu chibi | Được chuyển sang người thật; giữ nhận diện, màu đội và tên |
| Tối đa hai vòng sửa | Hai vòng cho **mỗi milestone**, chưa đạt thì đổi phương án |

## 2. Phần không được đổi

- Gameplay, luật, va chạm, kích thước sân và đường biên, điểm tiếp xúc vợt với cầu, API, khả năng điều khiển, rig (hoặc retarget tương thích), đường dẫn công khai.
- Khả năng nhìn rõ cầu, lưới và đường biên. Không đánh đổi lấy hình ảnh.
- Không sửa test để hợp thức hóa lỗi. Không nâng phiên bản phụ thuộc. Không ghi đè việc đang dở của người dùng.
- Commit, push, xóa tệp, triển khai và cài phần mềm: chỉ khi người dùng duyệt đúng thao tác đó.

## 3. Năm cổng, làm theo thứ tự

Tạo `work/3d/upgrade-<YYYYMMDD-HHMMSS>/`. Ghi `brief.md`, `manifest.md`, `status.md` tại đó. Chưa qua cổng trước thì không coi cổng sau là đạt.

### GATE A · Kiểm kê, tham chiếu, mốc gốc

1. Kiểm tra công cụ thật có chạy được không: Blender, trình duyệt có GPU, công cụ xem ảnh, công cụ nén GLB. Ghi phiên bản hoặc ghi "không có". Không tự nhận có thứ chưa kiểm tra.
2. Lập manifest **từ runtime**: duyệt cây scene đang chạy ở từng cảnh và từng preset để lấy danh sách, rồi truy ngược về nguồn. Không chép danh sách từ trí nhớ hay từ lần chạy trước. Gồm cả hình sinh bằng mã, GLB, texture, rig, môi trường và fallback.
3. Mỗi dòng manifest: ID, nguồn, đường dẫn runtime, lệnh build/export và cache, mức chất lượng, tham chiếu, lỗi nhìn thấy, `REBUILD` / `REPLACE` / `REFINE` / `KEEP`, tiêu chí, trạng thái. Ghi bằng chứng cho mỗi `KEEP`.
4. Lấy ảnh tham chiếu thật nhiều góc. Ghi nguồn và giấy phép của mọi ảnh và asset ngoài.
5. Chụp mốc gốc cho **từng asset**: runtime, cận cảnh, clay (vật liệu trung tính), wireframe, các pose. Đo hiệu năng. Ghi camera, ánh sáng, độ phân giải, phiên bản.

### GATE B · Hình học

Bắt buộc đạt trước khi làm vật liệu, ánh sáng hay hậu kỳ cho asset đó.

- Dựng lại hình bao, tỷ lệ và cấu tạo thật theo mục 1 của V3. Sửa ở nguồn sinh asset, không chỉ ở tệp xuất.
- So clay và hình bao trước/sau, cùng camera, pose và ánh sáng. Viết ra lỗi hình học nào đã sửa trên từng asset `REBUILD`.
- **Không đạt** nếu chỉ đổi màu, đèn, hậu kỳ, tăng số đa giác, subdivision, hoặc ghép khối cơ bản sơ sài làm asset chính.

### GATE C · Hình ảnh

Vật liệu PBR, ánh sáng, bóng, phản chiếu, chiều sâu, camera và hậu kỳ theo 12 mục của tài liệu. Chỉ bake sau khi chốt UV.

### GATE D · Chạy trong game

- Build, export, tải trong runtime. Đối chiếu URL và hash, hoặc định danh, để chứng minh game dùng asset mới và không rơi về fallback.
- Kiểm tra hoạt ảnh, va chạm, gameplay và toàn bộ test hiện có.

### GATE E · Bằng chứng bàn giao

- Ảnh trước/sau cùng camera và pose, cận cảnh, clip gameplay nếu quay được, số đo hiệu năng, danh sách asset đã thay.
- Phải mở và xem ảnh thật. Render Blender không thay cho ảnh trong game.
- Số dòng mã, số đa giác, build đạt hay độ lệch điểm ảnh không phải bằng chứng duy nhất về chất lượng.
- Mục tiêu thử: 60 FPS desktop, 30 FPS mobile. Ghi rõ máy đo. Máy đích không có thì để CHƯA XÁC MINH.
- Đo xen kẽ bản cũ và bản mới, có cảnh đối chứng, vì GPU đổi xung nhịp làm lệch số đo rời.

## 4. Kết luận

| Kết luận | Khi nào |
|---|---|
| **CHƯA ĐẠT** | Có lỗi bắt buộc hoặc cổng nào đó không đạt |
| **CHƯA XÁC MINH** | Không có lỗi đã biết, nhưng có phần không kiểm tra được. Ghi phần nào và vì sao |
| **ĐẠT** | Mọi cổng và mọi dòng manifest trong phạm vi đều có bằng chứng |

- Nhiều kết luận cùng lúc thì lấy dòng cao hơn trong bảng.
- Bước hay asset nào bị bỏ qua phải được nêu tên trong `status.md` và trong câu trả lời.
- Xong một milestone thì báo "xong milestone", kèm số asset đã xong trên tổng manifest. Không gọi đó là hoàn tất, không ghi ĐẠT cho cả lần chạy.
- POLISH chỉ được kết luận cho phạm vi POLISH, không tính là đã tái dựng.

## 5. Điều phối

- Vai trò và phụ thuộc theo bảng ở mục 2 của V3 (L, G1, G2, G3, M, C, P, Q). AUTO chạy tối đa hai nhánh cùng lúc, trên tệp riêng. Chỉ L ghép. Một GPU thì xếp hàng render và đo.
- Mỗi milestone là một nhóm asset đi trọn các cổng. Lưu checkpoint trong `status.md` để phiên sau tiếp tục.
- Sau hai vòng mà chưa đạt: đổi phương án, hoặc ghi CHƯA ĐẠT cùng việc còn lại. Không hạ chuẩn.
- **Blocker**, ví dụ thiếu Blender hoặc asset có giấy phép: nêu đã kiểm tra gì, asset nào bị chặn và các lựa chọn. Tiếp tục phần không bị chặn. Chỉ hỏi khi câu trả lời làm đổi đáng kể sản phẩm.

Với Jerry Badminton, đọc mục 3 của V3 và kiểm tra lại các đường dẫn ở branch hiện hành.

## 6. Báo cáo

Trả lời bằng tiếng Việt, trừ khi người dùng chọn ngôn ngữ khác. Nêu kết luận trước, rồi: bảng cổng A–E, số asset đã xong trên tổng, tệp nguồn và tệp xuất, ảnh trước/sau, số đo và máy đo, blocker, phần còn lại.

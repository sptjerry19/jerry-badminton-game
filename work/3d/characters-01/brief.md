# Nhân vật · lần chạy 01

Nhiệm vụ: UPGRADE · Asset: 8 nhân vật (thân, đầu, trang phục, bàn tay) · Điều phối: SERIAL
Phong cách đã duyệt: A, hoạt hình 3D cao cấp như ảnh sảnh (người dùng duyệt 2026-12-31, cùng changeset trong manifest)
Ưu tiên nhìn thấy được: 1. vai, tay áo, dáng người liền khối · 2. bàn tay có ngón, cầm vợt thật · 3. đầu, tóc, mặt riêng cho từng người
Giữ nguyên: tên và vị trí khớp, vợt và hộp bao khung vợt, điểm chạm, màu đội, tên node và vật liệu, tủ đồ, API, luật, test
Ngoài phạm vi: vợt (giữ), cầu, sân, khán giả, đèn sân

## Tham chiếu
| File | Góc | Nguồn | Dùng cho |
|---|---|---|---|
| prototypes/ui-review/01-sanh.png | trước, hơi chếch | ImageGen, tạo cho dự án (design/arena-art.md) | Dáng, tỷ lệ, vải, tay cầm vợt của Kai |
| public/models/roster/*.webp | chân dung | render model hiện tại | Giữ nhận diện |
Phải đoán: mặt sau, mặt bên, lòng bàn tay (ảnh sảnh chỉ có một góc).

## Tái tạo ảnh
Commit 258e959. Server dev cổng 5181. Preset high, pixelRatio theo trình duyệt test.
- `tools/render.py`: clay, 4 góc, orthographic · `tools/wire.py`: wireframe
- `tools/poses.html` + `poses.js`: 12 pose, loader và đèn của game, 1600x1000
- `tools/capture.js`: trong trận, Jerry Outdoor, 4 camera cố định, 900x900

## Công cụ
Blender 5.3.1 (E:\blender.exe) · Chrome 159, Playwright · RTX 5060 8 GB · không có Blender MCP

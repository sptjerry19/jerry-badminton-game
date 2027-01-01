# Dựng người thật

Tám nhân vật và khán giả dựng từ cơ thể, da, tóc, quần áo CC0 của MakeHuman, đặt lên đúng các khớp của game. Dựng GLB chỉ cần Node; Blender (đã chạy với 5.3.1) dùng để nướng bóng khuôn mặt, xuất `.blend` và chuyển mocap.

## Chuẩn bị

1. Tải [mã nguồn MakeHuman](https://github.com/makehumancommunity/makehuman); đặt `MAKEHUMAN_DATA` tới thư mục `makehuman/data` trong đó.
2. Tải và giải nén gói `makehuman_system_assets_cc0.zip` từ files.makehumancommunity.org; đặt `MAKEHUMAN_ASSETS` tới thư mục giải nén.

## Lệnh

| Lệnh | Kết quả |
|---|---|
| `node scripts/characters/human/build.mjs [id…]` | `public/models/athlete.glb` (Kai), `public/models/roster/*.glb`, `source-manifest.json` |
| `node scripts/characters/human/crowd.mjs` | `public/models/crowd.glb` |
| `python3 -I scripts/characters/human/textures.py "$MAKEHUMAN_ASSETS" public/models/human [tên…]` | ảnh da, tóc, vải (cần Pillow) |
| `python3 scripts/characters/human/hair-strands.py public/models/human/hair-strands.webp` | ảnh sợi tóc của tám nhân vật, tự vẽ, không dùng ảnh ngoài |
| `HEADS=<thư mục> node …/build.mjs`, `blender --background --factory-startup --python …/head-bake.py -- <thư mục>`, `python3 …/heads.py "$MAKEHUMAN_ASSETS" <thư mục> public/models/human [id…]` | ảnh mặt `head-*.webp` của tám người, chạy theo đúng thứ tự này; cần khi đổi hình đầu, tóc, màu da |
| `KTX2_ENCODER=<thư mục có node_modules/ktx2-encoder 0.6.0> node …/ktx.mjs [tên…]` | ảnh `.ktx2` cho điện thoại, ảnh mặt 1024, còn lại 512; chạy lại khi ảnh `.webp` cùng tên đổi |
| `BLENDER=<tệp chạy Blender> node …/blend.mjs <athlete\|id> <ra.blend> [xoay.png]` | cảnh Blender của một người: lưới, ảnh, 61 xương, máy quay bốn góc |
| `blender --background <ra.blend> --python …/retarget.py -- <capture.json> <thư mục ra>` | chuyển một bản mocap BVH, FBX, GLB thành khung hình chính cho `Strokes.ts` |
| `node scripts/shoot-previews.mjs [địa chỉ] [tên…]` | ảnh đại diện, ảnh tám sân, `docs/jerry-court.*` và ảnh nền lúc tải (tên `loading`, ghi `public/ui/night-poster.webp`, dùng cho cả màn hình tải lẫn sảnh), chụp từ game đang chạy (`npm run dev`) |

`build.mjs` ghi chung một `source-manifest.json`. Dựng nhiều nhân vật cùng lúc bằng nhiều lệnh thì chạy thêm một lượt đủ tám người ở cuối.

## Mocap

Chưa có bản quay thật nào. Muốn nhập thì điền một tệp như `capture.example.json`. `retarget.py` từ chối nếu thiếu nguồn, chủ sở hữu, giấy phép, quyền dùng thương mại hoặc sự đồng ý của người diễn. Chạy với `--self-test` để kiểm đường nhập: sai số góc lớn nhất 1,16°.

## Cần giữ khi sửa

- `looks.mjs` là nơi chỉnh dáng người, tóc, bộ đồ. Màu gốc `GEAR` phải trùng `src/wardrobe/GearPaint.ts`; `tests/GearPaint.test.ts` kiểm tra.
- GLB không chứa ảnh, chỉ ghi tên ảnh trong `userData.maps`. Trình duyệt nạp chúng qua `src/player/HumanTextures.ts`; máy chủ và test đọc GLB mà không cần ảnh.
- Mặt vợt giữ tâm `(0, .365, 0)`, vì game tính điểm chạm từ đó. Trên sân vợt dài 69 cm, mặt khoảng 21 × 26 cm, như vợt thật; đổi cỡ thì sửa `W`, `H`, `BUTT` trong `racket.mjs`.
- Độ săn chắc của nam nằm ở `athlete(k)` trong `looks.mjs` (`k` càng lớn càng nhiều cơ). `tank: true` cắt áo ba lỗ. Vị trí vai, khuỷu, hông, gối nằm ở `drawn()` trong `body.mjs`, độ thon của ngực, hông, tay, chân, đầu ở `SLIM`; một nhân vật chỉnh riêng bằng `wide` (nửa bề rộng vai) và `slim` trong `looks.mjs`. Khán giả không dùng tỷ lệ này. Xemesis có `slim` riêng để vẫn đậm người.
- Khớp, tầm vợt và điểm cầm là của game. `src/player/HumanBody.ts` chỉ giải xương cho phần da nhìn thấy (cả tay và chân), nên chơi online không lệch với máy chủ. Khuỷu và gối vẽ ra gập đúng góc của game: tay, chân chỉ co giãn tối đa 8 %, quá mức đó mới đổi góc. Vì vậy đừng làm cánh tay trong `drawn()` dài hơn tầm với của game, nếu không khuỷu sẽ luôn gập và tay trông cong vẹo. Cẳng tay xoay theo bản lề khuỷu và lòng bàn tay bám cán vợt; đừng lấy góc xoay từ khớp của game, vì khi đập nó lật cẳng tay tới 134° trong một khung hình.
- Thứ tự `BONES` trong `mesh.mjs` và `HumanBody.ts` phải giống nhau.
- `rig.mjs` chạy sau cùng, chia trọng số cho 12 xương phụ (eo, cổ, bắp tay, háng, khuỷu, gối, mũi giày). Danh sách `HELPERS` nối tiếp `BONES` theo cùng thứ tự trong `HumanBody.ts`. Giày gập ở ức bàn chân: `BALL` của `rig.mjs`, `BALL` của `HumanBody.ts` và `SHOE.ball` của `src/player/motion/Footwork.ts` phải cùng một chỗ, nếu không mũi giày sẽ hở sàn. `tests/PlayerMotion.test.ts` kiểm tra.
- Mặt của MessBa, RoNalđộ, PewPew và Xemesis là mặt hư cấu, không dựng theo người thật.
- `hair.mjs` mọc tóc thành từng lọn theo kiểu `cut` trong `looks.mjs`; `tailor.mjs` cắt áo quần từ mẫu gốc: vải phẳng, nới dần về gấu, vài nếp gấp lớn, gấu thẳng và có độ dày. Đừng quay lại mô phỏng vải: nó làm áo nhăn vụn và gấu răng cưa. Cả hai cho cùng kết quả ở mọi lần chạy. Khán giả và áo khoác của Xemesis vẫn dùng dáng gốc, khán giả dùng `hair:` thay cho `cut`.
- Dải màu ở vạt áo là một phần của vải, không dán đè, nên nếp gấp không chọc qua. Đổi vải thì xem lại từ phía sau ở tư thế chạy, đập và bỏ nhỏ: nách, vạt áo và ống quần là chỗ dễ thủng.
- Đổi hình nhân vật thì chạy lại `shoot-previews.mjs` cho người đó; đổi Kai thì chạy thêm tên `loading`.
- Khung xương có 61 xương: 19 xương chính, 12 xương phụ, 30 xương ngón tay. Ngón tay nối sau `HELPERS`, cùng thứ tự ở `mesh.mjs` và `HumanBody.ts`.
- `subdivide.mjs` chia mịn mặt và bàn tay. Ảnh pháp tuyến của da, áo, áo khoác để 1024, vì 2048 không nhìn khác mà tốn bộ nhớ.
- `save()` trong `build.mjs` làm tròn tọa độ tới 0,03 mm và màu tới 1/256 để tệp nhỏ hơn. Các điểm ngoài cùng của vợt phải giữ nguyên từng bit: game lấy tâm mặt vợt từ đó, làm tròn là trận cùng hạt giống sẽ khác đi.
- Ảnh có bản KTX2 được liệt kê trong `src/player/phonePictures.json`. Chỉ máy cảm ứng dùng chúng; thiếu tệp hoặc không giải nén được thì game tự dùng WebP. Bộ giải nén tự đóng sau 2 giây không có việc, vì mỗi luồng giữ hàng chục MB.

# Dựng người thật

Tám nhân vật và khán giả dựng từ cơ thể, da, tóc, quần áo CC0 của MakeHuman, đặt lên đúng các khớp của game. Không cần Blender.

## Chuẩn bị

1. Tải [mã nguồn MakeHuman](https://github.com/makehumancommunity/makehuman); đặt `MAKEHUMAN_DATA` tới thư mục `makehuman/data` trong đó.
2. Tải và giải nén gói `makehuman_system_assets_cc0.zip` từ files.makehumancommunity.org; đặt `MAKEHUMAN_ASSETS` tới thư mục giải nén.

## Lệnh

| Lệnh | Kết quả |
|---|---|
| `node scripts/characters/human/build.mjs [id…]` | `public/models/athlete.glb` (Kai), `public/models/roster/*.glb`, `source-manifest.json` |
| `node scripts/characters/human/crowd.mjs` | `public/models/crowd.glb` |
| `python3 -I scripts/characters/human/textures.py "$MAKEHUMAN_ASSETS" public/models/human [tên…]` | ảnh da, tóc, vải (cần Pillow) |

## Cần giữ khi sửa

- `looks.mjs` là nơi chỉnh dáng người, tóc, bộ đồ. Màu gốc `GEAR` phải trùng `src/wardrobe/GearPaint.ts`; `tests/GearPaint.test.ts` kiểm tra.
- GLB không chứa ảnh, chỉ ghi tên ảnh trong `userData.maps`. Trình duyệt nạp chúng qua `src/player/HumanTextures.ts`; máy chủ và test đọc GLB mà không cần ảnh.
- Mặt vợt giữ tâm `(0, .365, 0)` và đường bao cũ, vì game tính điểm chạm từ đó.
- Khớp, tầm vợt và điểm cầm là của game. `src/player/HumanBody.ts` chỉ giải xương cho phần da nhìn thấy, nên chơi online không lệch với máy chủ.
- Thứ tự `BONES` trong `mesh.mjs` và `HumanBody.ts` phải giống nhau.
- Mặt của MessBa, RoNalđộ, PewPew và Xemesis là mặt hư cấu, không dựng theo người thật.
- Đổi hình nhân vật thì chụp lại ảnh đại diện `public/models/roster/*.webp`.

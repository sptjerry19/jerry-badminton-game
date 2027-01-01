# Manifest

Runtime: `src/player/CharacterCatalog.ts` → `CharacterLoader.ts`. Lệnh: `npm run build:character`.
Mọi nhân vật dùng chung thân `athlete-body.glb` (`scripts/athlete.mjs`) và `scripts/characters/assemble.mjs`.

| ID | Nguồn sinh | Runtime path | Tam giác | Phương án | Trạng thái |
|---|---|---|---|---|---|
| Thân chung: cổ, tay, bàn tay, chân | scripts/athlete.mjs | trong mọi GLB | — | REBUILD | Đã dựng |
| Áo, tay áo, quần, giày | scripts/characters/gear.py | trong mọi GLB | — | REBUILD (giày REFINE) | Đã dựng |
| Vợt | scripts/characters/gear.py `racket` | trong mọi GLB | — | KEEP: khớp ảnh sảnh, hộp bao là hợp đồng gameplay | Giữ |
| Kai | heads.py `hair_kai` | models/athlete.glb | 43848 | REBUILD đầu | Đã dựng |
| Mai | heads.py `hair_mai` | models/roster/mai.glb | 41736 | REBUILD đầu và dáng nữ | Đã dựng |
| Jerry | heads.py `hair_jerry` | models/roster/jerry.glb | 42234 | REBUILD đầu | Đã dựng |
| Bona | heads.py `hair_bona` | models/roster/bona.glb | 43720 | REBUILD đầu và dáng nữ | Đã dựng |
| MessBa | so10.py | models/roster/so10.glb | 44290 | REBUILD đầu, áo | Đã dựng |
| RoNalđộ | so9.py | models/roster/so9.glb | 42102 | REBUILD đầu, áo | Đã dựng |
| PewPew | pewpew.py | models/roster/pewpew.glb | 49846 | REBUILD đầu, áo len | Đã dựng |
| Xemesis | xemesis.py | models/roster/xemesis.glb | 56818 | REBUILD đầu, REFINE quân phục | Đã dựng |
| Ảnh đại diện | render từ model | models/roster/*.webp | — | Chụp lại sau cùng | Đã dựng |

Fallback: không có model thay thế khi GLB nhân vật lỗi; game báo lỗi tải.

## Lỗi quan sát được
| Lỗi | Bằng chứng |
|---|---|
| Tay áo là hai quả bóng dán vào thân, hở bậc ở vai | baseline/clay-bodies.png, game-face.jpeg |
| Thân áo là ống tròn, không có ngực, lưng, nếp gấp; gấu áo lơ lửng trên quần | baseline/clay-bodies.png |
| Hông lộ khối chữ V như đồ lót giữa hai ống quần | baseline/clay-bodies.png, wire/athlete-wire.png |
| Bàn tay là cục tròn, không có ngón; không nắm cán vợt | baseline/game-face.jpeg |
| Tay, chân là ống; đầu gối và khuỷu là bi tròn | baseline/clay-bodies.png |
| Cổ là trụ cắm vào cổ áo; gáy hở mảng da tròn dưới tóc | baseline/clay-heads.png |
| Tóc xếp vảy, lộ mép; mặt gần như phẳng | baseline/clay-heads.png |
| Tám người chung một thân; Mai và Bona có thân nam | baseline/clay-bodies.png |
| Da, vải, tóc phản sáng gần giống nhau | baseline/game-face.jpeg |

## Sau khi dựng

Cột Tam giác ở bảng đầu là số của bản cũ.

| Nhân vật | Tam giác | MB | SHA-256 |
|---|---|---|---|
| kai | 43848 → 63426 | 1.21 → 1.62 | `8b1f17d51416` |
| mai | 41736 → 57494 | 1.15 → 1.47 | `e70fad6b1f4f` |
| jerry | 42234 → 59170 | 1.16 → 1.52 | `e0c4cd5382b1` |
| bona | 43720 → 60422 | 1.20 → 1.54 | `2a56ecce0f25` |
| so10 | 44290 → 61976 | 1.21 → 1.60 | `55c99bfc83c6` |
| so9 | 42102 → 59146 | 1.15 → 1.52 | `32656b99774f` |
| pewpew | 49846 → 64828 | 1.33 → 1.65 | `4a7f98e9ef4e` |
| xemesis | 56818 → 68470 | 1.51 → 1.76 | `2b57acdc3aae` |

Nguồn: toàn bộ hình do script trong repo sinh ra, không dùng asset hay ảnh bên ngoài.

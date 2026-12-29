# Jerry Badminton · Night Arena

Mẫu tương tác độc lập của sảnh, màn hình chọn trận, nhân vật, tủ đồ, cài đặt và cộng đồng. Dùng Three.js, mô hình và chuyển động từ game. Nút **Vào sân** phát một pha cầu dựng sẵn để thử camera. Đăng nhập, ghép trận, nhiệm vụ và bài tập thật chưa được kết nối.

## Chạy khi phát triển

Từ thư mục gốc của repo, dùng Node theo `.nvmrc` và chạy

```sh
npm ci
npm run dev
```

Mở [Night Arena](http://localhost:5181/badminton/prototypes/night-arena/) trên trình duyệt hỗ trợ WebGL 2. Nếu Vite chọn cổng khác, giữ nguyên đường dẫn và thay số cổng. Game chính vẫn ở `/badminton/`.

## Xuất một file để gửi cho người khác

Sau khi cài thư viện, chạy từ thư mục gốc

```sh
node prototypes/night-arena/build.mjs
```

Mở `prototypes/night-arena/dist/Jerry-UX.html` trong trình duyệt. File này nhúng mô hình, font, ảnh và video dự phòng, có thể chạy ngoại tuyến. Chỉnh mã nguồn rồi chạy lại lệnh để cập nhật file. Git bỏ qua thư mục `dist/`.

## Thử nhanh

1. Kéo nhân vật trên sảnh để xoay. Chọn tên nhân vật, đổi người, vào **Tủ đồ** và thử màu áo.
2. Bấm **Đổi sân** để so sánh ba cách chiếu sáng. Trong **Tùy chỉnh**, chọn đánh đơn hoặc đánh đôi.
3. Bấm **Vào sân** rồi dùng nút camera phía dưới để đổi góc cuối sân, bên sân và trên cao. Bấm Esc để trở lại.
4. Trong **Cài đặt**, thử độ nhạy, giảm chuyển động và nghe thử tiếng vợt. Các lựa chọn lưu tại `localStorage` với khóa `jerry-ux-concept-2`, tách khỏi hồ sơ thật.

Khi không tạo được WebGL 2, mẫu dùng video nền thay cho cảnh tương tác. Cần WebGL 2 để xoay nhân vật, xem áo trên mô hình và đổi góc quay trong pha cầu.

## Chuyển sang game chính

| Mã mẫu | Vai trò và điểm tích hợp |
| --- | --- |
| `ui.js` | `home()`, `view()`, `settings()` và các hàm điều hướng tạo giao diện. Đưa từng màn hình vào `src/ui/MainMenu.ts`, `SettingsMenu.ts` và `GameHub.ts`. Giữ các callback hiện có của game cho tài khoản và thi đấu. |
| `arena.css`, `icons.js` | Kiểu chữ, màu, bố cục responsive, biểu tượng và chuyển cảnh. Khi tích hợp, giới hạn selector toàn cục như `body`, `button`, `canvas` trong vùng sảnh để tránh ảnh hưởng HUD. |
| `scene.js` | `startArena()` dựng sân, khán đài và ánh sáng. `pose()` dùng rig thật. `draw()` định vị và nội suy camera theo màn hình. Dừng vòng lặp và giải phóng tài nguyên sảnh khi chuyển sang trận. |
| `assets.js` | Ánh xạ bốn nhân vật, chân dung và ảnh sân từ `public/`. Khi tích hợp dùng ID từ `CharacterCatalog` và `CourtRegistry` thay cho chỉ số trong mẫu. |
| `audio.js` | Web Audio cho nút, chuyển màn hình và tiếng đánh cầu. Đồng bộ với cài đặt âm thanh của game. |

Để chơi thật, thay đường dẫn đến màn hình `play` bằng callback `match` hoặc `training` đã được nối trong `src/game/Game.ts`. Các hàm `prep()`, `flight()` và `rally()` chỉ phục vụ trình diễn. Các tùy chọn điểm số, độ khó và hỗ trợ trong mẫu không thay đổi luật chơi hay vật lý của game.

Font Barlow Condensed 800 Italic và Be Vietnam Pro 500 lấy từ Fontsource 6.0.1. Giấy phép OFL đi kèm trong `fonts/`. Video `lobby.mp4` và ảnh `poster.jpg` được kết xuất từ cảnh mẫu.

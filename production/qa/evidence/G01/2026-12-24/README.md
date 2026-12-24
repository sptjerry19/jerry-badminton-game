# G01 · Tám sân · 24/12/2026

Đo trên Chrome headless, máy Linux có GPU, game thật chạy qua Vite dev. **Chưa thử trên điện thoại thật**, nên G01-03 trên điện thoại và G01-04 bước 1 vẫn mở.

| Tệp | Nội dung |
|---|---|
| `san-tu-dau-gan.jpg`, `san-tu-dau-xa.jpg` | 8 sân × 3 kiểu cầu × 3 mốc, đúng máy ảnh theo người chơi ở hai đầu sân, đã tắt vệt cầu và chỉ báo. Ô nhỏ phóng to 28 điểm ảnh quanh cầu. |
| `chon-san-1280x720.jpg`, `chon-san-844x390.jpg` | Hộp chọn sân đủ tám sân, không phải cuộn. |
| `g01.json` | Lần vẽ, tam giác, khung hình, độ tách của cầu khỏi nền, tài nguyên khi đổi sân. |
| `g01.mjs`, `harness.mjs` | Cách chạy lại. |

## Kết quả

- **G01-01**: ở 1280×720 chọn cả tám sân chỉ bằng phím, ở 844×390 chỉ bằng chạm; mỗi sân vào trận thật, giao một quả rồi về sảnh, tỷ số bắt đầu 0–0. Ba vòng qua tám sân: số hình khối và ảnh bề mặt của từng sân không tăng, luôn một lưới, một mặt sân, một bảng điểm. Chưa chạy bước 2 trên điện thoại thật.
- **G01-02**: `tests/acceptance/Courts.test.ts`, đơn và đôi, từng bên, cả tám sân cho cùng kết quả.
- **G01-03**: mới xem ảnh tĩnh ở 1280×720. Cầu chỉ rộng khoảng 7 điểm ảnh khi ở nửa sân kia. Độ tách màu thấp nhất (0–1): sân cũ 0,066 (Professional Arena), sân mới 0,076 (Sunset Park), tức sân mới không khó nhìn hơn sân cũ khó nhất, chứ chưa phải "nhìn rõ" theo người chơi. Chưa thử chạy lùi sát biên, nhảy đập khi chơi tay. Night Stadium không vẽ sao: từ sân nhìn lên, sao to bằng và sáng hơn quả cầu ở đỉnh cú phông cao.
- **G01-04**: bước 2 có kiểm thử cho `src/court/rankedCourts.ts`. Bước 1 (10 phút mỗi sân trên Android và iPhone) chưa làm.
- Mỗi sân mới có số lần vẽ và số tam giác không vượt Jerry Outdoor ở cả ba mức đồ họa, nhìn từ cả hai đầu; `g01.mjs` tự kiểm tra điều này.

Thời gian khung hình là của GPU máy tính lúc máy còn chạy việc khác: cùng một sân chênh tới ba lần giữa các vòng (`drawRoundsMs`). Chỉ dùng để so các sân với nhau, không suy ra điện thoại.

## Chạy lại

Từ gốc repo, cần `PLAYWRIGHT_CORE` trỏ tới `playwright-core/index.mjs`:

```bash
JBAM_API_TARGET=http://127.0.0.1:9 MATCH_SERVER_TARGET=ws://127.0.0.1:9 PORT=5711 \
CHROME_ARGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist" node production/qa/evidence/G01/2026-12-24/g01.mjs
```

Thêm `preview` để chụp lại ảnh `public/courts/` của năm sân mới.

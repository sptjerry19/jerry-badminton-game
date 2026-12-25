# F01 · Ngưỡng bậc mới · 25/12/2026

Chủ dự án chọn **phương án D** ngày 25/12/2026. Đã đổi trong `src/ranking/Ranking.ts`, mục 5 của roadmap, và các ca F01-01, F01-05, F01-06, F02-05.

- **Ngưỡng:** Đồng dưới 1300, Bạc 1300, Vàng 1475, Bạch Kim 1625, Kim Cương 1750, Cao Thủ 1875, Huyền Thoại 2000.
- **Phân hạng:** trong 5 trận đầu của mỗi thể thức, người chơi được cộng và bị trừ gấp đôi. Đối thủ đã có hạng vẫn đổi điểm như thường.
- **Lý do:** với ngưỡng cũ, sau 100 trận gần như ai cũng ở Bạc hoặc Vàng.

## Các ca đã sửa

| Ca | Thay đổi |
|---|---|
| F01-01 | Thêm bước 3: người mới 1500 thắng người đã phân hạng 1500 thì lên 1532, đối thủ còn 1484 |
| F01-05 | Mười hai mức điểm ở biên theo ngưỡng mới |
| F01-06, F02-05 | Ghi rõ hai người đã phân hạng. Số điểm mong đợi giữ nguyên |

## So các phương án

240 người chơi giả, thực lực phân phối chuẩn quanh 1500 (độ lệch 250), trung bình 5 hạt giống, dùng đúng luật trong game. Đánh đơn, sau 100 trận mỗi người:

| Phương án | Ngưỡng từ Bạc tới Huyền Thoại | Đồng | Bạc | Vàng | Bạch Kim | Kim Cương | Cao Thủ | Huyền Thoại |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| A · ngưỡng cũ | 1000 / 1500 / 2000 / 2500 / 3000 / 3500 | 0,3% | 49,2% | 50,4% | 0,1% | 0% | 0% | 0% |
| B · cách 150 | 1350 / 1500 / 1650 / 1800 / 1950 / 2100 | 20,3% | 29,3% | 30,4% | 16,0% | 3,3% | 0,8% | 0% |
| C · như B, phân hạng gấp đôi | như B | 21,0% | 28,7% | 29,9% | 15,4% | 4,3% | 0,8% | 0% |
| **D · đang dùng** | 1300 / 1475 / 1625 / 1750 / 1875 / 2000 | 14,3% | 29,9% | 30,7% | 16,5% | 6,6% | 1,9% | 0,2% |

- Sau 30 trận, D có 13,3% Bạch Kim và 1,6% Kim Cương. Đôi cho phân bố gần giống đơn.
- Người chơi vào mùa rải rác trong 60 vòng đầu: điểm trung bình 1501 (đơn và đôi), nên phân hạng gấp đôi không làm điểm lạm phát.

## Chạy lại

- `npx vitest run --maxWorkers=2 tests/acceptance/Ranking.test.ts`
- `node production/qa/evidence/F01/2026-12-25/phuong-an.mjs`

## Giới hạn

Người chơi giả thắng thua đúng theo công thức Elo và đánh số trận bằng nhau, nên người thật sẽ lệch hơn. Các số khác trong `rankingConfig` (điểm khởi đầu, chuyển mùa, khoảng tìm đối thủ, ping) vẫn là giá trị thử. F01 còn chờ D08 và E05.

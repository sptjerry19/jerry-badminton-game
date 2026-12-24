# F01 · Luật xếp hạng và mùa giải

Luật nằm ở `src/ranking/Ranking.ts`, mọi con số ở `rankingConfig` trong tệp đó. Mới có luật, chưa nối với hàng đợi, máy chủ, lưu trữ hay màn hình (F02, F03). Điểm Elo ẩn của đấu thường (`server/MatchHistory.ts`) là hệ riêng, không dùng chung.

## Bảng kết quả mẫu

Mỗi dòng là một phép thử trong `tests/acceptance/Ranking.test.ts`.

| Tình huống | Trước trận | Kết thúc | Sau trận |
|---|---|---|---|
| Thắng, ngang trình | 1500 gặp 1500 | A thắng | A 1516, B 1484 |
| Thua, ngang trình | 1500 gặp 1500 | B thắng | A 1484, B 1516 |
| Chênh trình, người yếu thắng | 1400 gặp 1800 | A thắng | A 1429, B 1771 |
| Chênh trình, người mạnh thắng | 1400 gặp 1800 | B thắng | A 1397, B 1803 |
| Chênh trình quá xa | 2230 gặp 1500 | A thắng | Không đổi điểm |
| Đôi, đội yếu thắng | 1200 + 1600 gặp 1750 + 1850 | X thắng | X 1229 + 1629, Y 1721 + 1821 |
| Đôi, đội mạnh thắng | 1200 + 1600 gặp 1750 + 1850 | Y thắng | X 1197 + 1597, Y 1753 + 1853 |
| Mất kết nối quá hạn | 1500 gặp 1500 | A quá hạn | A 1484, B 1516 |
| Chủ động rời | 1500 gặp 1500 | B rời | A 1516, B 1484 |
| Đôi, một người rời | 1500 + 1500 gặp 1400 + 1600 | Một người đội X rời | X 1484 + 1484, Y 1416 + 1616 |
| Máy chủ lỗi | 1500 gặp 1500 | Hủy | Giữ 1500, không tính vào phân hạng, không phạt |
| Chuyển mùa | 1800 đơn, 1200 đôi | Mùa mới | 1650 đơn, 1350 đôi, phân hạng lại từ 0/5 |

Tỷ số không ảnh hưởng: luật chỉ nhận bên thắng. Trận bỏ dở tính là một trận hợp lệ cho cả hai bên.

## Mô phỏng trên dữ liệu giả

60 người, thực lực chia đều từ 1000 đến 2000, ai cũng bắt đầu ở 1500, luôn gặp người gần điểm mình, seed 20261224. "Đúng thứ tự" là tương quan hạng Spearman giữa thực lực và điểm: 1 là đúng hoàn toàn, 0 là ngẫu nhiên.

| Số trận mỗi người | Đơn: đúng thứ tự | Đơn: thấp nhất – cao nhất | Đôi: đúng thứ tự | Đôi: thấp nhất – cao nhất |
|---:|---:|---|---:|---|
| 5 | 0,813 | 1420–1579 | 0,656 | 1420–1578 |
| 30 | 0,936 | 1296–1724 | 0,894 | 1292–1739 |
| 100 | 0,975 | 1157–1823 | 0,900 | 1166–1917 |
| 300 | 0,986 | 886–2050 | 0,964 | 901–2092 |

- Tổng điểm luôn đúng 90.000 (60 × 1500): bên thắng được bao nhiêu, bên thua mất bấy nhiêu.
- Đôi cần nhiều trận hơn đơn để ra đúng thứ tự.
- Sau 5 trận phân hạng, điểm chỉ nằm trong 1420–1580, nên ai cũng ở Bạc hoặc Vàng.
- Sau 300 trận chưa ai tới Kim Cương, kể cả khi thực lực trải từ 500 đến 2500 (cao nhất 2143).
- Thắng liền mọi trận trước người 1500 điểm: 106 trận tới Bạch Kim, dừng hẳn ở 2220 sau 314 trận. **Với K = 32 và các ngưỡng thử, Kim Cương, Cao Thủ và Huyền Thoại gần như không ai đạt được trong mùa đầu.**

## Cần chủ dự án quyết định

| Việc | Đang đặt | Ghi chú |
|---|---|---|
| Ngưỡng các bậc | Theo kế hoạch | Ba bậc cao gần như trống, xem mô phỏng. Nên hạ ngưỡng hoặc co khoảng cách giữa các bậc trước khi mở rank. |
| Điểm khởi đầu | 1500 | Trùng ngưỡng Vàng, nên thắng 3 trong 5 trận đầu thường đã là Vàng. |
| K trong lúc phân hạng | 32, như bình thường | K lớn hơn sẽ tách trình độ nhanh hơn trong 5 trận đầu. |
| Chuyển mùa | Giữ 50% khoảng cách tới 1500, phân hạng lại 5 trận | Áp dụng cho cả đơn và đôi, kể cả người chưa đủ 5 trận. |
| Rớt hạng | Bậc theo điểm ngay, không bảo vệ | |
| Đồng điểm | Cùng điểm là cùng bậc | Thứ tự trên bảng là việc của F03, F03-01 đang ghi người đạt trước đứng trên. |
| Khoảng tìm đối thủ | Lệch 50 điểm, thêm 50 sau mỗi 20 giây, tối đa 400 | Hai mức đầu theo ca F02-01. Mức tối đa là số tự chọn. |
| Ping tối đa | 100 ms | Theo ca F02-01, F02 sẽ dùng. |
| Đôi khi một người rời | Cả đội thua, đồng đội cũng mất điểm | Theo "mỗi thành viên nhận biến động của đội". |
| Cặp bạn lệch trình | Không giới hạn, lấy trung bình | Mô phỏng chưa thử riêng việc người mạnh kéo người yếu. |
| Hỗ trợ ngắm | Mức `normal` cho cả hai hàng | Là mức máy chủ đang dùng: không có hỗ trợ thêm của mức Dễ. |
| Sân | Jerry Outdoor cho cả hai hàng | Theo ca F02-03. |
| Điểm thắng | 21 cho cả hai hàng | Theo kế hoạch. |

## Chạy lại

- `npx vitest run --maxWorkers=2 tests/acceptance/Ranking.test.ts`
- `node production/qa/evidence/F01/2026-12-24/simulate.mjs` in số liệu mô phỏng.

## Giới hạn

Người chơi mô phỏng thắng thua đúng theo công thức Elo, nên kết quả này lạc quan hơn người thật. F01-06 ở đây chỉ kiểm phần luật từ lý do kết thúc trở đi. Việc ngắt mạng 31 giây ra `timeout` và lỗi dịch vụ ra `service` do `tests/online/serverResults.test.ts` kiểm trên trận trực tuyến hiện có. Hai phần được nối và kiểm chung ở F02.

# B03 · chạy lại 2026-12-24

Chrome trên PC, cảm ứng là giả lập. Chạy từ gốc repo với `PLAYWRIGHT_CORE`: `lobby.mjs`, `match.mjs <mouse|keyboard|touch>`, `load.mjs`, `guard.mjs <mouse|keys|touch|locked>`, `double-enter.mjs`.

- B03-01, 02: đi từ sảnh vào trận, ra kết quả, đấu lại và về sảnh bằng chuột, bàn phím và chạm.
- B03-03: màn chờ đứng đúng khi nhân vật tải chậm 5 giây. Tải lỗi rồi thử lại nằm ở C03-04.
- B03-04: bấm dồn dập hay bấm đúp chỉ tạo một trận.

## Chạy lại trên Linux, cùng ngày

Chrome 158 chạy ẩn, Intel UHD 730, sau khi gộp nhánh. Cả bốn ca đạt. Ảnh thu gọn: `bang-tran.jpg`, `bang-sanh-tai-bam-dup.jpg`.

- Lần đầu, chạm đúp Vào sân với cặp nhân vật mới bị đưa về sảnh (0 trận). Đã sửa ở `CharacterLoadMenu.ts`, chạy lại ra đúng một trận.
- Lần đầu, lượt bàn phím bị từ chối khóa chuột. Do kịch bản: Tab đi vòng ra thanh công cụ trình duyệt mà phím giả lập không trả lại tiêu điểm cửa sổ. `match.mjs` nay trả lại tiêu điểm. Bản ghi trước có `pointerLock: false`, tức lần đó cũng không khóa được chuột nhưng game chưa báo.

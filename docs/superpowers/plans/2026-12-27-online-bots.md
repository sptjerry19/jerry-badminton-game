# Bot thay người chơi khi tìm trận: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người tìm trận online luôn có trận trong khoảng 20 giây, vì bot mang tài khoản Jbam lấp chỗ thiếu.

**Architecture:** Bot chạy trong máy chủ trận, trên mô phỏng đang có. `server/Bots.ts` giữ danh sách tài khoản và chọn bot theo điểm sức; `Lobby` chỉ hỏi nó khi một lượt tìm trận quá hạn. Kết quả đi đường của trận thường, chỉ `Ranked` và `Profiles` biết tài khoản nào là bot để không đưa vào bảng.

**Tech Stack:** TypeScript, Vitest, `node:sqlite`; Laravel 11 (kho BAM_backend).

**Spec:** [2026-12-27-online-bots-design.md](../specs/2026-12-27-online-bots-design.md)

## Global Constraints

- Mọi con số nằm trong cấu hình: hạn chờ 8–20 s, nhận trận 1–5 s, tải sân 1–4 s, đấu lại 60% sau 2–6 s, chừa 2 phòng, cộng 0–100 điểm, 125 điểm mỗi trận chênh trong 8 trận gần nhất, tránh 5 bot vừa gặp nếu bot khác không lệch thêm quá 60 điểm, điểm bot đổi tối đa 16.
- Không tin nào gửi về máy người chơi, kể cả mã của trang, cho biết online có bot. Bảng mức bot vì vậy nằm trong `server/`.
- Không đổi `LOBBY_VERSION`. Đấu máy offline cho kết quả giống hệt với cùng seed.
- Không commit, không push khi chưa được yêu cầu. Kiểm thử chạy bằng PowerShell ở `D:\`.
- Phần Jbam làm trong worktree và nhánh mới tách từ `feature/badminton-all`.

## Review Focus

- Người chơi mất mạng ngay lúc bot đang nhận trận hoặc đang tải: không được có trận ma, bot phải rảnh lại.
- Hết bot rảnh hoặc hết phòng: người chơi chờ tiếp như hiện nay, không lỗi.
- Người thật vào đúng lúc hạn chờ của người kia tới: phải ghép hai người thật.
- Máy chủ tắt đột ngột giữa trận có bot rồi bật lại: trận ghi là hủy, không ai mất điểm.
- Tệp bot hỏng: máy chủ báo rõ và không khởi động, thay vì âm thầm chạy không bot.

---

### Task 1: Mức bot

**Files:** Modify `src/ai/Difficulty.ts`, `src/ai/BotBrain.ts`, `src/simulation/HeadlessSingles.ts`, `HeadlessDoubles.ts`, `DoublesTick.ts`. Test `tests/BotLevel.test.ts`.

**Produces:**
```ts
export interface BotLevel { readonly style: Difficulty; readonly params: BotParams; readonly rallySigmaMs: number }
export type BotStrength = Difficulty | BotLevel;
export const botStyle: (s: BotStrength) => Difficulty;
export const difficultyParams: (s: BotStrength) => BotParams;
// HeadlessSinglesOptions.bots?: Partial<Record<Side, BotStrength>>; HeadlessDoublesOptions.difficulties: Partial<Record<SeatId, BotStrength>>
```

- [ ] Ghi lại kết quả của các trận seed cố định trước khi sửa (đơn 3 mức, đôi), làm mẫu so sánh.
- [ ] Test: `BotLevel` có số của Vừa cho trận giống hệt `'normal'`; đơn với `bots.far` yếu không bật hỗ trợ ngắm cho người chơi; `bots.near` được dùng. Chạy, thấy hỏng.
- [ ] Sửa mã. Chạy lại test và mẫu so sánh: giống hệt.

### Task 2: Mười mức và phép đo

**Files:** Create `server/botLevels.ts`, `scripts/measure-bots.mjs`. Test `tests/online/serverBots.test.ts`.

**Produces:** `export const botLevels: readonly (BotLevel & { readonly rating: number })[]` (mức 1 ở chỉ số 0).

- [ ] Viết phép đo chạy song song nhiều tiến trình: mỗi mức đấu với mức ngay dưới, in tỷ lệ thắng và cả tỷ lệ thắng của mức 10 với Khó.
- [ ] Chỉnh số tới khi mức nào cũng thắng mức dưới ở cả đơn và đôi, và mức 10 thắng Khó từ 60% số trận. Điểm cách đều 120, mức 6 bằng 1500.
- [ ] Test: 10 mức, điểm tăng dần, `speedMul` không quá 1.

### Task 3: Danh sách bot và cách chọn

**Files:** Create `server/Bots.ts`; modify `server/MatchHistory.ts`. Test `tests/online/serverBots.test.ts`.

**Produces:**
```ts
export interface BotAccount { readonly id: number; readonly name: string; readonly character: CharacterId; readonly level: number }
export function readBots(text: string): BotAccount[]; // ném lỗi khi có dòng sai hoặc ID trùng
export class Bots {
  constructor(accounts: readonly BotAccount[], options: { history: Pick<MatchHistory, 'strength' | 'form' | 'recent'>; random?(): number });
  has(id: number): boolean;
  /** Bot cho các ghế trống; null khi không đủ bot rảnh. Người ngồi s1, s2, … theo thứ tự đưa vào. */
  fill(format: RoomFormat, people: readonly { id: number; skill: number | null }[], busy: ReadonlySet<number>): Map<SeatId, BotAccount> | null;
}
// MatchHistory(file, log, startOf?: (id: number) => number | null)
// .strength(bot, format, before?: matchId): number  .form(id, format, count): number  .recent(id, count, wanted): number[]
```

- [ ] Test: chọn gần đích nhất trong bot rảnh; tránh 5 bot vừa gặp nhưng vẫn dùng khi không còn ai khác; thua 3 trừ 150, thắng 3 cộng 150, tính trong 8 trận; đôi một người: đồng đội gần điểm người chơi, trung bình đối thủ trong 0–100 trên đích; hai người chung đội; ba người thì bot ở s4 bù cho đồng đội; thiếu bot trả null.
- [ ] Test: điểm bot đổi tối đa 16, tách đơn và đôi, đọc lại tệp cho cùng số; điểm người chơi tính theo điểm bot chứ không theo 1500.
- [ ] Viết mã, chạy đạt.

### Task 4: Ghép trận, phòng và trận có bot

**Files:** Modify `server/LobbyConfig.ts`, `server/Lobby.ts`, `server/MatchRoom.ts`. Test `tests/online/serverOnlineBots.test.ts`.

**Consumes:** `Bots.fill`, `botLevels`. **Produces:** `LobbyOptions.bots?: Bots | null`, `LobbyOptions.random?(): number`, `MatchSetup.bots?: Partial<Record<Side, BotStrength>>`, `DoublesPlayer.bot?: BotStrength`.

- [ ] Test bốn hàng chờ, hai người thật, hai bạn, ba người lẻ, ping cao trong Xếp hạng, đấu lại, từ chối, mất mạng khi đang nhận và đang tải, hết phòng, hết bot.
- [ ] Test không lộ: gom mọi khóa và kiểu của mọi tin trong trận người–người và người–bot, hai tập bằng nhau; không có `bot`, `id: 0`, "Máy".
- [ ] Viết mã. Chạy lại toàn bộ kiểm thử hàng chờ và phòng cũ.

### Task 5: Điểm hạng, bảng, hồ sơ, số liệu và khởi động

**Files:** Modify `server/game/Ranked.ts`, `Profiles.ts`, `Metrics.ts`, `server/main.ts`, `src/operator/OperatorApi.ts`, `src/ui/OperatorPanel.ts`, `docs/deploy-laptop.md`. Test `tests/online/serverBotResults.test.ts`.

- [ ] Test: thắng và thua bot đổi điểm đúng `rateMatch` với điểm sức của bot; bot không có dòng trong `ratings`, `rating_changes`, `smashes`, bảng xếp hạng, bảng mùa; thống kê của bot bị ẩn; người vận hành thấy số trận có bot trên tổng số trận ghép.
- [ ] Biến môi trường: `ONLINE_BOTS=on|off` (mặc định off), `BOT_ACCOUNTS_FILE`. Bật mà thiếu tệp hoặc tệp sai thì không khởi động. Tên số liệu mới do máy chủ gửi, không nằm trong mã của trang.

### Task 6: Tài khoản bot trong Jbam

**Files (BAM_backend, nhánh `feature/badminton-bots`):** Create migration `create_badminton_bots_table`, `config/badminton_bots.php`, `app/Console/Commands/SeedBadmintonBots.php`. Test `tests/Feature/Badminton/BotsTest.php`.

- [ ] Lệnh `badminton:bots {--count=60} {--out=}` tạo phần còn thiếu và xuất JSON `[{id,name,character,level}]`.
- [ ] Test: chạy hai lần vẫn 60; mỗi mức 6; không đăng nhập được; số `members` không đổi; không API nào của người chơi trả về dấu bot; tên không trùng người dùng có sẵn.

### Task 7: Nghiệm thu

- [ ] Máy chủ đã build, Chrome thật, tài khoản Jbam giả: một người chơi tìm trận ở đơn và đôi, tới hết trận, xem lịch sử. Ảnh và số liệu vào `production/qa/evidence/D09/2026-12-27/`.
- [ ] Người chơi mô phỏng sức cố định: 20 trận làm quen rồi đo tỷ lệ thắng, đơn và đôi.
- [ ] Toàn bộ kiểm thử, hai typecheck, hai bản build, `test:plan`, PHPUnit của phần badminton.
- [ ] Tự rà soát toàn bộ thay đổi theo Review Focus, sửa lỗi tìm được, chạy lại.

| Ca | Task |
|---|---|
| D09-01, 02, 03, 08 | 4, 7 |
| D09-04 | 5 |
| D09-05 | 4, 5 |
| D09-06, 07 | 2, 3, 7 |
| D09-09 | 6 |

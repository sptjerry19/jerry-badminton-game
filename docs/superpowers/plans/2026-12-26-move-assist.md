# Hỗ trợ di chuyển và màn hình dọc · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bật một setting thì nhân vật tự chạy, người chơi chỉ chọn bỏ nhỏ hoặc phông; trên điện thoại chơi được ở màn hình dọc bằng cách vuốt.

**Architecture:** Một lớp `AssistControl` ở máy khách nhận lệnh cú đánh, ghép với `AutoRun` rồi ghi đè `PlayerIntent`, nên mô phỏng, dự đoán mạng và máy chủ dùng nguyên. `SwipeInput` đổi cử chỉ thành lệnh. Camera dọc là một góc cố định theo phía sân.

**Tech Stack:** TypeScript 7, Vite 8, three.js, Vitest 5. Không thêm thư viện.

**Spec:** [2026-12-26-move-assist-design.md](../specs/2026-12-26-move-assist-design.md). Ca nghiệm thu: `npm run plan:case -- C09` và `npm run plan:case -- C10`. Spec và ca nghiệm thu được ưu tiên hơn plan này.

## Global Constraints

- **Git:** chỉ commit khi chủ dự án cho phép. Khi được phép, commit theo đường dẫn, kiểu Conventional Commits, thân ghi `Task: C09` hoặc `Task: C10`. Phiên khác đang sửa giao diện sảnh trên cùng thư mục: không đụng, không gom tệp của họ.
- **Test:** chạy bằng PowerShell từ `D:\jerry\jerry-badminton-game` (chữ D hoa); Git Bash làm Vitest lỗi lúc khởi động. Trên Windows, ca quyền tệp trong `tests/online/gameStore.test.ts` luôn trượt và không liên quan.
- Số gameplay nằm trong `config.assist`, không viết cứng. API công khai có doc comment. Test không dùng thời gian thật hay ngẫu nhiên không có hạt giống.
- Chữ người chơi đọc là tiếng Việt. Tên setting đúng nguyên văn: **Hỗ trợ di chuyển**.
- Không tăng `PROTOCOL_VERSION`. Không đổi vùng chạm vợt, tốc độ chạy hay thông số bot.
- Tắt setting: mọi test cảm ứng, bàn phím, tay cầm và `RallyLength` hiện có phải đạt mà không sửa.
- Không dùng hỗ trợ trong đấu rank, đánh đôi, Học viện và bài tân thủ.

## Review Focus

1. Ra lệnh khi vợt còn đang thu về từ cú trước: lệnh phải được giữ tới khi vợt sẵn sàng (Task 3).
2. Ra lệnh hơi sớm, trước khi đối thủ chạm cầu: vẫn tính trong 0,5 giây (Task 3).
3. Chơi ở phía xa khi online hoặc nhân vật tay trái: trái/phải và chỗ đứng không bị ngược (Task 2, 3).
4. Bấm Tiếp tục hoặc chạm nút tạm dừng: cú chạm đó không thành lệnh đánh (Task 7).
5. Đang vuốt thì xoay máy, có cuộc gọi hoặc đặt thêm ngón: không để lại lệnh (Task 6, 7).

## Files

| Tệp | Trách nhiệm |
|---|---|
| `src/assist/AutoRun.ts` (mới) | Hướng đi tới chỗ đón cầu |
| `src/assist/AssistControl.ts` (mới) | Lệnh đang chờ, ghi `PlayerIntent` |
| `src/assist/assistRules.ts` (mới) | Chế độ nào được dùng |
| `src/core/SwipeInput.ts` (mới) | Cử chỉ thành lệnh |
| `src/camera/portraitView.ts` (mới) | Góc camera dọc |
| `src/shots/SwingSystem.ts` | Một nhánh chọn cú |
| `src/game/GameConfig.ts`, `src/profile/GuestProfileStore.ts` | Cấu hình, lưu setting |
| `src/game/Game.ts` | Nối các phần trên |
| `src/ui/SettingsMenu.ts`, `HUD.ts`, `TouchPad.ts`, `ControlsReference.ts`, `OnlineMenu.ts`, `Fullscreen.ts`, `match.css` | Giao diện |
| `tests/assist/*.test.ts`, `tests/acceptance/MoveAssist.test.ts` (mới) | Kiểm thử |

---

# Phần 1 · C09

### Task 1: Cấu hình và luật chọn cú

**Files:** Modify `src/game/GameConfig.ts`, `src/shots/SwingSystem.ts` (nhánh `else if(auto)` trong `begin`). Test: `tests/assist/stroke.test.ts`.

**Interfaces — Produces:** `config.assist`; luật "soft + `autoStroke`" = chỉ bỏ nhỏ, phông, nâng.

```ts
/** Hỗ trợ di chuyển (C09, C10): mét, giây. Đo cân bằng bằng scripts/measure-assist.mjs. */
assist: {
  reaction: 0.25, baseZ: 3.0, stopRadius: 0.06, slowRadius: 0.2, outMargin: 0.3,
  /** Chỗ đứng: kéo từ điểm rơi về phía cầu ở độ cao contactY, tối đa maxShift, rồi lệch để cầu qua bên cầm vợt. */
  contactY: 1.1, maxShift: 0.7, standX: 0.35, standZ: 0.25,
  earlySeconds: 0.5, aimX: 1.6, dropZ: 1.2, clearZ: 5.6, serveShortZ: 2.6, serveLongZ: 6.0,
  /** Độ dài và tốc độ vuốt tính theo cạnh ngắn màn hình. strong là giá trị thử, chốt ở C10-05. */
  swipe: { minLength: 0.08, strong: 2.2, sampleMs: 80, edgePx: 24 },
  portrait: { maxAspect: 0.75, height: 11.3, back: 12.4, lookY: 1, lookZ: 3, fov: 51, halfWidthTan: 0.2204 },
},
```

- [ ] **Step 1: Viết test trượt.** Dùng cách dựng `SwingSystem` của `tests/TouchHit.test.ts` (cầu tại `(.55, y, 2.5)`, người tại `(0,0,3)`), gửi `softPressed`, `softReleased`, `autoStroke` cùng một tick.

```ts
it.each([[2, -5.6, 'clear'], [1.0, -5.6, 'lift'], [.5, -5.6, 'lift'], [2, -1.2, 'drop'], [1.0, -1.2, 'drop'], [.5, -1.2, 'drop']] as const)
  ('C09-02 · cầu cao %s m, đích z=%s cho cú %s', (y, z, shot) => { expect(strokeWith('soft', y, z)).toBe(shot); });
it('nút Đánh cảm ứng hiện tại vẫn tạt cầu ngang vai', () => { expect(strokeWith('power', 1.0, -5.6)).toBe('drive'); });
```

- [ ] **Step 2:** `npx vitest run tests/assist/stroke.test.ts`. Ca `1.0 / -5.6 / lift` phải trượt vì nhận `drive`.
- [ ] **Step 3:** Thêm `config.assist`. Trong nhánh `auto`: khi `button==='soft'` và không phải tầm cao thì cú sâu là `'lift'`. Nhánh `power` giữ nguyên.
- [ ] **Step 4:** Chạy lại cùng `tests/TouchHit.test.ts tests/SwingSystem.test.ts tests/RallyStroke.test.ts`. Tất cả đạt.
- [ ] **Step 5:** Commit nếu được phép: `feat: add the two-stroke rule for move assist`.

### Task 2: AutoRun

**Files:** Create `src/assist/AutoRun.ts`. Test: `tests/assist/AutoRun.test.ts`.

**Interfaces — Consumes:** `config.assist`, `predictLanding`, `simulateUntil`, `COURT`. **Produces:**

```ts
export class AutoRun {
  /** Hướng đi trong hệ sân, độ dài 0–1. Gọi đúng một lần mỗi tick. */
  step(dt: number, player: PlayerController, shuttle: ShuttleController, out: { x: number; z: number }): void;
  reset(): void;
}
```

Thuật toán, với `m = near ? 1 : -1`, `h = player.motion.hand`:

```ts
// Chỉ khi cầu đang bay, do đối thủ đánh, và đã qua `reaction` giây kể từ lúc lastHitter đổi sang đối thủ.
// Đồng hồ là của AutoRun: khi online, flightAge của cầu không được cập nhật.
const land = predictLanding(shuttle.state, config.shuttle);   // không ở nửa sân mình, hoặc ra ngoài hơn outMargin → về giữa sân
const c = simulateUntil(shuttle.state, config.shuttle, (p, v) => p.z * m > 0 && v.y < 0 && p.y <= a.contactY, 3);
// at = land.pos dịch về phía c.pos tối đa maxShift; không có c thì at = land.pos
target = { x: at.x - m * h * a.standX, z: at.z + m * a.standZ };  // ngược lại: { x: 0, z: m * a.baseZ }
// Cách đích dưới stopRadius: 0. Trong slowRadius: tỷ lệ d / slowRadius. Ngoài ra: 1.
```

- [ ] **Step 1: Viết test trượt.** Mỗi ca chạy `AutoRun` và `PlayerController.step` ở `fixedDt`, đổi hướng sân sang `moveX/moveY` như `TouchInput.sampleIntent`.

```ts
it.each(['near', 'far'] as const)('C09-01 · %s: tới chỗ đón trước khi cầu rơi, ở bốn góc', side => { /* mỗi góc: khoảng cách tới điểm rơi <= config.swing.receiveLandingRadius khi cầu ở cao 1.1 m */ });
it('C09-01 · chưa hết 0,25 giây thì chưa chạy', () => { /* 29 tick: hướng về giữa sân; tick 31: hướng về cầu */ });
it('C09-01 · cầu ra ngoài 31 cm không đuổi, ra ngoài 29 cm vẫn đuổi', () => {});
it('C09-01 · đánh xong về (0, 3) và dừng, vận tốc bằng 0 trong 60 tick cuối', () => {});
it('người tay trái đứng đối xứng với người tay phải qua điểm cầu', () => {});
it('hai phía sân cho kết quả đối xứng tuyệt đối', () => {});
```

- [ ] **Step 2:** `npx vitest run tests/assist/AutoRun.test.ts`. Trượt vì chưa có module.
- [ ] **Step 3:** Viết `AutoRun`.
- [ ] **Step 4:** Chạy lại, đạt.
- [ ] **Step 5:** Commit nếu được phép: `feat: run to the shuttle automatically`.

### Task 3: AssistControl và luật chế độ

**Files:** Create `src/assist/AssistControl.ts`, `src/assist/assistRules.ts`. Test: `tests/assist/AssistControl.test.ts`, `tests/assist/assistRules.test.ts`.

**Interfaces — Consumes:** `AutoRun`. **Produces:**

```ts
export interface AssistOrder { stroke: 'drop' | 'clear'; side: 'left' | 'right' }  // trái/phải theo góc nhìn người chơi
export interface AssistView { phase: TouchPhase; player: PlayerController; shuttle: ShuttleController; racketReady: boolean; aimX: number }
export class AssistControl {
  order(o: AssistOrder): void;                                          // từ vuốt
  /** Đọc powerPressed (phông) và softPressed (bỏ nhỏ) làm lệnh, rồi ghi đè intent. Trả lệnh vừa nhận ở tick này. */
  apply(dt: number, view: AssistView, i: PlayerIntent): AssistOrder | null;
  clear(): void;
}
export function assistAllowed(m: { setting: boolean; kind: 'match' | 'training'; doubles: boolean; ranked: boolean; lesson: boolean }): boolean;
export function orderLabel(o: AssistOrder, serving: boolean): string;   // "Bỏ nhỏ trái", "Phông phải", "Giao ngắn trái", "Giao dài phải"
```

Luật ghi `PlayerIntent`:
- Luôn xóa: `sprint`, `jumpPressed`, `lungePressed`, `smashPressed`, `backHeld`, các cờ `power*`/`soft*`, `autoStroke`, `preferredShot`. Giữ `cancel`; nếu `cancel` thì bỏ lệnh chờ.
- `facingYaw` là `0` (gần) hoặc `Math.PI` (xa); `moveX/moveY` đổi từ `AutoRun` theo yaw đó. Pha `serve` và `waiting` không đi.
- Lệnh từ chuột/tay cầm lấy phía theo `aimX * m >= 0` là phải.
- Pha `serve`: có lệnh thì `powerPressed`, đích `z = -m * (drop ? serveShortZ : serveLongZ)`, `x = ±COURT.singlesHalfWidth`; phần kẹp ô giao hiện có đưa về trong ô.
- Pha `rally`: gửi `softPressed`, `softReleased`, `autoStroke` cùng tick khi cầu của đối thủ đang bay **và** `racketReady`. Đích `x = ±aimX`, `z = -m * (drop ? dropZ : clearZ)`, giữ tới khi có lệnh khác.
- Lệnh chờ hết hạn sau `earlySeconds`, chỉ đếm khi chưa có cầu bay tới.

- [ ] **Step 1: Viết test trượt.**

```ts
it('C09-02 · bốn lệnh cho đúng đích ở cả hai phía sân', () => { /* near clear right: aim (1.6, -5.6); far clear right: aim (-1.6, 5.6) */ });
it('C09-02 · bấm mọi phím khác không ra lệnh nào', () => { /* sprint, jump, lunge, smash đều false; moveX/moveY không theo WASD */ });
it('C09-02 · không ra lệnh thì không có softPressed trong cả đường cầu', () => {});
it('C09-02 · lệnh sớm 0,3 giây được giữ, sớm 0,6 giây bị bỏ', () => {});
it('C09-02 · vợt chưa sẵn sàng thì chờ, sẵn sàng thì gửi đúng một lần', () => {});
it('C09-02 · đổi lệnh khi cầu đang tới: gửi lần nữa với đích mới', () => {});
it('giao: lệnh nhẹ là ngắn, mạnh là dài theo serveKindForAim', () => {});
it('cancel và clear bỏ lệnh đang chờ', () => {});
it.each([/* bot có; tập tự do có; phòng online có; ranked, doubles, lesson, setting tắt: không */])('C09-03 · %o', () => {});
```

- [ ] **Step 2:** `npx vitest run tests/assist`. Trượt vì chưa có module.
- [ ] **Step 3:** Viết hai module.
- [ ] **Step 4:** Chạy lại, đạt.
- [ ] **Step 5:** Commit nếu được phép: `feat: turn two strokes into player commands`.

### Task 4: Nối vào game, setting và PC

**Files:** Modify `GuestProfileStore.ts`, `SettingsMenu.ts`, `Game.ts` (`buildIntent`, `show`, `resetCourt`, `doPause`, `render`), `HUD.ts`, `ControlsReference.ts`, `OnlineMenu.ts` (`aboutQueue` và màn chờ xếp hạng). Test: `tests/acceptance/MoveAssist.test.ts`, `tests/HUD.test.ts`.

**Interfaces — Consumes:** Task 3. **Produces:** `settings.moveAssist: boolean` (mặc định `false`); `Game.assisted: boolean`; `HUD.setAssist(on: boolean)`; `HUD.notifyOrder(text: string)`; `SettingsMenu.lockAssist(reason: string | null)`.

- [ ] **Step 1: Viết test trượt.**

```ts
it('C09-04 · hồ sơ cũ mở ra với hỗ trợ tắt, giữ cài đặt cũ', () => { /* cùng kiểu ca C02-03 trong MobileControls.test.ts */ });
it('C09-04 · lưu riêng theo hồ sơ và đọc lại sau khi tải trang', () => {});
it('C09-04 · giá trị hỏng ("yes", 1) trở về false, không mất hồ sơ', () => {});
it('C09-02 · gợi ý trên HUD chỉ còn hai cú khi bật hỗ trợ', () => { /* assistPrompts(null): "Chuột phải Bỏ nhỏ", "Chuột trái Phông"; có tay cầm: nhãn lt, rt */ });
```

- [ ] **Step 2:** Chạy hai tệp, xem trượt.
- [ ] **Step 3: Setting.** Thêm `moveAssist` vào kiểu, `defaultSettings`, `addedSettings`. Thêm một ô bật/tắt ở mục Điều khiển, có ở thẻ Chung. Tạm ẩn hàng này khi `body.jb-touch`; Task 7 bỏ phần ẩn. `lockAssist(reason)` khóa ô và hiện lý do.
- [ ] **Step 4: Game.** `assisted` gọi `assistAllowed` với `ranked` từ `online.session.state.room?.ranked` (chỉ khi đang có trận online), `lesson` từ `mode.academy || mode.movementLesson`; `autopilot` thì luôn `false`. Đổi tên thân `buildIntent` hiện tại thành `readIntent`; `buildIntent` gọi nó rồi, khi `assisted`, gọi `AssistControl.apply` với cầu `online.match?.ownShuttle ?? shuttle` và `racketReady` = `swing.state === 'ready'`. Bài mẫu (`lessons.demo`) đi trước như cũ.
- [ ] **Step 5: Dọn trạng thái.** `clear()` khi rời `play`, tạm dừng, vào sân mới, đổi setting và khi pha điểm kết thúc.
- [ ] **Step 6: Giao diện.** Khi `assisted`: HUD hiện hai cú, ẩn nhắc thời điểm bấm (`updateTiming(null, …)`), `notifyOrder(orderLabel(...))` khi có lệnh. Trong trận xếp hạng có setting bật: thông báo đầu trận và ở màn chờ `Hỗ trợ di chuyển tắt trong xếp hạng`; ô setting khóa với cùng câu đó.
- [ ] **Step 7:** Thêm mục "Hỗ trợ di chuyển" vào `ControlsReference.ts` với đúng bảng thao tác trong spec.
- [ ] **Step 8:** `npm run typecheck`, rồi chạy `tests/acceptance tests/HUD.test.ts tests/assist`. Đạt, không sửa test cũ.
- [ ] **Step 9:** Commit nếu được phép: `feat: add the move assist setting`.

### Task 5: Cân bằng, online và nghiệm thu C09

**Files:** Create `scripts/measure-assist.mjs`; Modify `tests/acceptance/MoveAssist.test.ts`, `tests/online/clientMatch.test.ts`. Evidence: `production/qa/evidence/C09/<ngày>/`.

**Interfaces — Consumes:** `AssistControl`, `HeadlessSingles.step(dt, { near })`.

- [ ] **Step 1:** Viết `measure-assist.mjs` theo mẫu `measure-rallies.mjs`: tham số mức bot, thời gian ra lệnh và hạt giống; in JSON gồm pha thắng, thua, tỷ lệ đón được cầu trong sân, số lần từng cú. Mỗi lần gọi mô phỏng tối đa 100 giây trận để xong trong khoảng một phút; chạy nhiều mức và hạt giống bằng các tiến trình song song.
- [ ] **Step 2:** Đo tối thiểu 60 pha mỗi mức. Cần đạt: Vừa 35–65%, Khó ≤ 60%, Dễ ≥ 80%; chờ 0,9 giây đón kém hơn 0,35 giây ít nhất 10 điểm phần trăm; không có `drive`. Lệch thì chỉ chỉnh `reaction`, `standX`, `standZ`, `contactY`, `maxShift`, rồi đo lại cả ba mức.
- [ ] **Step 3:** Thêm ca hồi quy ngắn có hạt giống cố định vào `MoveAssist.test.ts`: `C09-05 · đón được ít nhất 75% cầu trong sân của bot Vừa và không có cú tạt`.
- [ ] **Step 4:** Thêm ca online cho cả hai phía, dùng `Screen` và `NetworkSim` 80 ms sẵn có: `C09-07 · hỗ trợ qua mạng: vị trí dự đoán lệch máy chủ không quá mức của người chơi bàn phím, mỗi lệnh vung một lần`. Thêm ca mất mạng 1 giây giữa pha.
- [ ] **Step 5:** `npm run build`, `npm run build:server`, `npm run test:plan`, và toàn bộ `npm test` chia bằng `--shard=1/3` tới `3/3` chạy cùng lúc. Chỉ ca quyền tệp trên Windows được trượt.
- [ ] **Step 6:** Trên bản production, viết `.mjs` chạy lại được theo mẫu `production/qa/evidence/C08/2026-12-25/tran.mjs` cho C09-03, C09-04, C09-06: ván 11 điểm chỉ bằng chuột, trận xếp hạng với stack thử, ảnh Cài đặt, HUD và kết quả. Xem từng ảnh. Ghi `README.md` tiếng Việt.
- [ ] **Step 7:** Chỉ đánh dấu C09 trong roadmap khi cả bảy ca đạt. Cập nhật `production/session-state/active.md`. Commit nếu được phép: `test: verify move assist (C09)`.

**Điểm dừng:** cho chủ dự án chơi thử C09 trên PC trước khi làm phần 2.

---

# Phần 2 · C10

### Task 6: Nhận cử chỉ vuốt

**Files:** Create `src/core/SwipeInput.ts`. Test: `tests/assist/SwipeInput.test.ts`.

**Interfaces — Consumes:** `AssistOrder`, `config.assist.swipe`. **Produces:**

```ts
export class SwipeInput {
  /** Trả false khi đã có ngón khác hoặc điểm chạm nằm trong edgePx ở mép trái/phải. */
  down(id: number, x: number, y: number, ms: number, screen: { width: number; height: number }): boolean;
  move(id: number, x: number, y: number, ms: number): void;
  up(id: number, x: number, y: number, ms: number): AssistOrder | null;
  cancel(id: number): void;
  clear(): void;
}
```

Độ dài và tốc độ chia cho cạnh ngắn màn hình. Tốc độ = quãng đường trong `sampleMs` cuối trước khi nhấc / `sampleMs`; từ `strong` trở lên là `clear`, còn lại `drop`. Vuốt xuống (`dy > |dx|`) không ra lệnh. `|dx| < 0.15 * |dy|` là vuốt thẳng: lấy phía theo nửa màn hình tại điểm nhấc.

- [ ] **Step 1: Viết test trượt.**

```ts
it.each([/* [dx, dy, ms, lệnh] cho 390x844: (-60,-120,400) drop left; (60,-120,400) drop right; (-90,-200,90) clear left; (90,-200,90) clear right */])('C10-01 · %o', () => {});
it('C10-01 · cùng quãng vuốt cho cùng lệnh ở 390x844 và 844x390', () => {});
it('C10-01 · vuốt thẳng ở nửa trái là trái, nửa phải là phải', () => {});
it('C10-01 · chạm 20 px, vuốt xuống, chạm ở mép 10 px: không có lệnh', () => {});
it('C10-01 · vuốt nhanh rồi dừng 120 ms trước khi nhấc là nhẹ', () => {});
it('C10-01 · ngón thứ hai bị bỏ qua, mỗi lần vuốt tối đa một lệnh', () => {});
it('C10-04 · cancel hoặc clear rồi nhấc muộn: không có lệnh', () => {});
it('hai mẫu cùng mốc thời gian không cho tốc độ vô hạn', () => {});
```

- [ ] **Step 2:** Chạy, xem trượt. **Step 3:** Viết `SwipeInput`. **Step 4:** Chạy lại, đạt.
- [ ] **Step 5:** Commit nếu được phép: `feat: read light and strong swipes`.

### Task 7: Vùng vuốt trên TouchPad

**Files:** Modify `src/ui/TouchPad.ts`, `src/ui/match.css`, `src/ui/SettingsMenu.ts`, `src/ui/HUD.ts` (câu giao cầu), `src/game/Game.ts`. Test: `tests/acceptance/MoveAssist.test.ts`.

**Interfaces — Consumes:** `SwipeInput`, `AssistControl.order`. **Produces:** `TouchPad.setAssist(on: boolean): void`; tham số khởi tạo mới của `TouchPad`: `onOrder: (o: AssistOrder) => void`; lớp `body.jb-assist`.

- [ ] **Step 1:** Thêm một phần tử `.jb-swipe` phủ dưới 18% trên cùng, `touch-action:none`, dùng Pointer Events với `event.timeStamp`. Chỉ hiện khi `jb-assist` và pha khác `inactive`. Khi đó ẩn mọi nút của `.jb-pad`; nút tạm dừng, nhắn nhanh và nút bài tập vẫn nằm trên.
- [ ] **Step 2:** `setAssist` đổi trạng thái thì `reset()`. `reset()` và hàm `interrupt` hiện có phải gọi thêm `SwipeInput.clear()`.
- [ ] **Step 3:** Lần chạm bắt đầu ở pha `inactive` không thành lệnh, kể cả khi nhấc tay sau khi trận tiếp tục.
- [ ] **Step 4:** Bỏ phần ẩn setting trên cảm ứng của Task 4. Câu giao cầu: `Vuốt nhẹ giao ngắn · Vuốt mạnh giao dài`.
- [ ] **Step 5: Test nối dây** trong `MoveAssist.test.ts`, qua `SwipeInput` → `AssistControl` → `HeadlessSingles`: `C10-03 · vuốt nhẹ và mạnh giao đúng loại rồi trả được cầu`; `C10-04 · clear giữa lần vuốt không để lại cú đánh`.
- [ ] **Step 6:** Bản production, giả lập cảm ứng 844×390 và 390×844: chạm Tiếp tục không ra lệnh, trang không cuộn hay phóng to, tắt setting thì các nút cũ trở lại. Lưu ảnh.
- [ ] **Step 7:** Chạy `tests/acceptance tests/TouchHit.test.ts tests/assist` và `npm run typecheck`. Commit nếu được phép: `feat: strike by swiping`.

### Task 8: Camera và bố cục dọc

**Files:** Create `src/camera/portraitView.ts`; Modify `Game.ts` (`render`, `resize`), `Fullscreen.ts`, `TouchPad.ts` (lời nhắc xoay), `match.css`, `public/manifest.webmanifest`. Test: `tests/assist/portraitView.test.ts`.

**Interfaces — Consumes:** kiểu góc và `placeCamera` trong `src/replay/replayAngles.ts`. **Produces:**

```ts
/** Góc dọc cố định sau vạch cuối của `side`; null khi aspect > maxAspect. */
export function portraitView(aspect: number, side: Side): Omit<ReplayAngle, 'label'> | null;
```

`from = [0, height, m*back]`, `at = [0, lookY, m*lookZ]`, `up = [0,1,0]`, `fov = max(51°, 2·atan(halfWidthTan / aspect))`.

- [ ] **Step 1: Viết test trượt** bằng `PerspectiveCamera` thật và phép chiếu.

```ts
it.each([[390, 844], [360, 640], [412, 915], [430, 932]])('C10-02 · %sx%s thấy đủ sân từ hai phía', (w, h) => {
  /* bốn góc (±2.59, 0, ±6.7): |x| <= .97 và -.75 <= y <= .8; điểm (0, 6, 0): y <= .97; camera trong HALL, thấp hơn trần 0,4 m */ });
it('C10-02 · 844x390 và 768x1000 không dùng góc dọc', () => { /* null */ });
```

- [ ] **Step 2:** Chạy, xem trượt. **Step 3:** Viết `portraitView`, chạy lại, đạt.
- [ ] **Step 4:** Trong `render`: khi `assisted`, đang dùng cảm ứng, không `freeCam` và có góc dọc thì gọi `placeCamera` thay `cam.update`. Trở lại góc cũ thì `CameraController.update` tự đặt lại FOV; xác nhận bằng cách xoay hai chiều.
- [ ] **Step 5:** Lời nhắc xoay ngang chỉ hiện khi không có góc dọc. `enterFullscreen` không khóa ngang khi `moveAssist` bật; đổi setting trong lúc toàn màn hình thì khóa hoặc bỏ khóa ngay. `manifest` đặt `"orientation": "any"`. Trình duyệt không cho khóa thì vẫn chơi được với lời nhắc.
- [ ] **Step 6:** CSS dọc khi `jb-assist`: tỷ số trên cùng, thể lực góc dưới, thông báo cú ngay trên vùng ngón cái, tính cả `safe-area-inset-*`. Không đặt gì ở giữa sân.
- [ ] **Step 7:** Chụp 390×844 ở cả tám sân, phía gần và phía xa (phía xa bằng phòng online hai cửa sổ), thêm 360×640 và 412×915 ở một sân. Xem từng ảnh: đủ bốn góc sân, không có tường, đèn, cột che. Nếu một sân bị che, ẩn vật che bằng cơ chế `openFarEnd` hoặc hạ `height` rồi chạy lại test Step 1.
- [ ] **Step 8:** `npm run typecheck`, chạy `tests/assist tests/CameraController.test.ts tests/acceptance`. Commit nếu được phép: `feat: play upright on phones`.

### Task 9: Nghiệm thu C10

**Files:** Modify `tools/phone-qa/` (thêm phiếu C10-05, dùng cách của phiếu hiện có), `docs/jerry-roadmap.md`. Evidence: `production/qa/evidence/C10/<ngày>/`.

- [ ] **Step 1:** Viết `.mjs` chạy lại được cho C10-02, C10-03, C10-04 trên bản production: ván 11 điểm chỉ bằng vuốt, đấu lại, về sảnh, xoay giữa lúc vuốt, chuyển ứng dụng. Trang không có lỗi.
- [ ] **Step 2:** `npm run build`, `build:server`, `test:plan`, và toàn bộ test chia ba phần chạy song song như Task 5.
- [ ] **Step 3:** Bộ thử điện thoại ghi, cho mỗi lần vuốt: yêu cầu nhẹ/mạnh, tốc độ đo được, kết quả nhận. Không gửi dữ liệu ra ngoài máy.
- [ ] **Step 4:** Chủ dự án thử trên Android và iPhone thật theo C10-05. Cần 36/40 lần đúng ý. Nếu chưa đạt, đặt `swipe.strong` vào điểm tách tốt nhất giữa hai nhóm đã đo, chạy lại test Task 6 và thử lại.
- [ ] **Step 5:** Giả lập không thay được điện thoại thật: C10 vẫn để mở tới khi Step 4 đạt. Cập nhật `active.md`. Commit nếu được phép: `test: verify upright play (C10)`.

## Đối chiếu ca nghiệm thu

| Ca | Task | Ca | Task |
|---|---|---|---|
| C09-01 | 2, 4 | C10-01 | 6 |
| C09-02 | 1, 3, 4 | C10-02 | 8, 9 |
| C09-03 | 3, 4, 5 | C10-03 | 7, 9 |
| C09-04 | 4, 5 | C10-04 | 6, 7, 9 |
| C09-05 | 5 | C10-05 | 9 |
| C09-06 | 5 | | |
| C09-07 | 5 | | |

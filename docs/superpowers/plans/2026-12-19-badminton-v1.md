# Cầu lông chibi 3D v1 — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Game cầu lông 3D trên trình duyệt desktop: nhân vật chibi Kai đánh đơn 21 điểm với bot Mai (3 độ khó) và có chế độ tập với máy bắn cầu. Ngắm bằng vòng trên sân, cú vung có cửa sổ thời gian thật.

**Architecture:**
- Mô phỏng chạy bước cố định 1/120 s, tách khỏi render; render nội suy theo `alpha`.
- Người và bot cùng điều khiển nhân vật qua một `PlayerIntent` duy nhất. Sim không đọc DOM.
- Dáng nhân vật là hàm thuần, tính **trong** bước sim. Nhờ vậy vị trí mặt vợt dùng cho va chạm trùng khít với vợt trên màn hình.
- Quả cầu có bộ vật lý riêng: lực cản bậc hai, va chạm quét. Không có engine vật lý: bỏ Rapier.
- Code chép các module đã kiểm chứng từ `../volleyball/src` rồi sửa.

**Tech Stack:** Three.js 0.187, TypeScript (strict), Vite 8, Vitest 5, lil-gui 0.21, Web Audio API, HTML/CSS cho UI, Playwright MCP để kiểm tra trong trình duyệt, Blender MCP cho model.

**Spec:** [docs/superpowers/specs/2026-12-19-badminton-design.md](../specs/2026-12-19-badminton-design.md). Người thực thi đọc cả spec. Spec quyết định ý đồ; plan quyết định tên, file, chữ ký hàm.

## Global Constraints

- **Đường dẫn:** thư mục dự án `d:\jerry\game_cau_long\badminton\`, mọi đường dẫn trong plan tính từ đây. Không sửa `../volleyball/`, `../island-game/`, các file `.blend`/`.glb` có sẵn ở thư mục cha. Script Blender mới đặt ở `../scripts/`, glb mới xuất ra `../`.
- **Dev server:** cổng **5181**. 5173 là island-game, 5180 là volleyball; không tắt hai server đó.
- **Hệ trục:**
  - Y lên, đơn vị m, s. Lưới ở `z = 0`.
  - Sân người chơi (side `'near'`) có `z > 0`, bot (side `'far'`) có `z < 0`.
  - `yaw = 0` nhìn về `−z`. forward = `(−sin yaw, 0, −cos yaw)`, right = `(cos yaw, 0, −sin yaw)`.
  - Bên phải của người near là `+x`, của người far là `−x`.
- **Sân (BWF):**
  - Nửa sân dài 6.70, rộng đơn 5.18 (`|x| ≤ 2.59`), rộng đôi 6.10 (`|x| ≤ 3.05`).
  - Vạch giao cầu ngắn ở `|z| = 1.98`, vạch giao cầu dài đôi ở `|z| = 5.94`.
  - Vạch rộng 0.04, kích thước tính tới mép ngoài.
  - Lưới cao 1.524 ở giữa, 1.55 ở cột (cột tại `|x| = 3.05`), băng trắng 0.075.
- **Mô phỏng và tốc độ hình:** fixed step **1/120 s**, frame dài nhất 0.25 s; mục tiêu ≥ 60 FPS ở 1080p, mỗi khung dưới 300 draw call.
- **Config:** mọi thông số gameplay nằm trong `src/game/GameConfig.ts` → `config`, lil-gui ghi thẳng vào đó. Hệ thống đọc `config` mỗi tick, không chép ra hằng số. Giá trị mặc định lấy đúng từ spec (Task 1 liệt kê đủ).
- **Chuột:** không làm mượt input chuột. Camera xoay ngay theo delta.
- **Không có trợ giúp ẩn:**
  - Không dịch chuyển cầu vào vợt.
  - Không tự đổi cú để cứu cầu.
  - Không kéo điểm rơi vào trong sân.
  - Ngoài giới hạn uốn đường vung (±0.30/±0.35/±0.25 m, cộng lunge/nhào) thì cú vung trượt.
- **Bot:** dùng đúng hệ thống của người chơi (cùng `PlayerController`, `Stamina`, `SwingSystem`).
- **Ngôn ngữ:** toàn bộ chữ trên giao diện bằng tiếng Việt, đúng các chuỗi trong spec ("HOÀN HẢO", "TỐT", "SỚM 68ms", "MUỘN 74ms", "TRƯỢT", "TRONG!", "NGOÀI", "CHẠM LƯỚI", "CHẠM NGƯỜI", "GIAO HỎNG", "Nghỉ giữa ván", "Đấu lại", "Về menu"…).
- **Tài nguyên:** không asset trả phí, không file âm thanh; texture tự sinh bằng code (canvas).
- **Kích thước file:** không file nào vượt ~400 dòng; tách theo trách nhiệm.
- **Commit:** sau mỗi task, kèm dòng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Mất focus khi đang giữ nút** (Alt-Tab lúc giữ chuột trái tích lực, hoặc lúc vừa tung cầu giao): không được tự vung. Cầu đang tung thì rơi xuống và được giao lại, không mất điểm. → Test ở Task 1 (`clear()` không sinh `powerReleased`) và Task 11 (cancel khi đang tung → `reserve`).
2. **Cầu nhanh xuyên vật mỏng:** đập nhảy 52 m/s đi 0.43 m mỗi tick, gấp 6 lần đường kính cầu. Cầu phải luôn chạm lưới hoặc mặt vợt. → Test ở Task 3 (lưới) và Task 9 (mặt vợt quét).
3. **Cầu đứng yên trên băng lưới hoặc lăn lưới mãi:** pha bóng phải tự kết thúc. Nằm trên băng quá 1 s thì rơi về phía sân của người đánh cuối và bị gọi CHẠM LƯỚI. → Test ở Task 3.
4. **Tạm dừng (Esc) giữa pha bóng, hoặc tab ẩn rồi quay lại:** game tiếp tục đúng trạng thái. Bot không hành động, đồng hồ giao cầu và nghỉ giữa ván không chạy khi tạm dừng. → Test ở Task 1 (kẹp frame dài) và Task 13 (`MatchFlow` không tiến khi `paused`).
5. **Vòng ngắm khi camera ngước lên trời, quay ngược ra sau, hoặc nhìn thẳng xuống chân:** điểm ngắm luôn hữu hạn và nằm bên sân đối thủ (≥ 0.5 m sau lưới), không NaN. → Test ở Task 6 (`computeAimPoint`).

---

## Cấu trúc file

```
badminton/
  index.html, package.json, tsconfig.json, vite.config.ts, README.md
  scripts/sync-models.mjs
  public/models/kai.glb, mai.glb
  src/main.ts
  src/game/      GameConfig.ts, GameLoop.ts, GameEvents.ts, Game.ts, Feedback.ts, DevHooks.ts, types.ts
  src/core/      InputState.ts, InputManager.ts, AudioManager.ts, math.ts, rng.ts
  src/court/     CourtGeometry.ts (thuần: biên, ô giao), CourtView.ts, NetView.ts, Hall.ts, Lighting.ts, ToonMaterials.ts
  src/shuttle/   ShuttlePhysics.ts, ShuttleCollision.ts, ShuttleController.ts, ShuttleView.ts
  src/shots/     ShotSolver.ts, ShotTable.ts, ShotOutcome.ts, SwingSystem.ts, RacketHitbox.ts, ServeSystem.ts
  src/player/    PlayerController.ts, Movement.ts, JumpController.ts, Stamina.ts, LungeDive.ts, BodyHitbox.ts,
                 ChibiRig.ts, CharacterLoader.ts, Pose.ts, poses/Locomotion.ts, poses/Swings.ts, poses/Reactions.ts
  src/camera/    CameraController.ts, AimRing.ts
  src/match/     MatchRules.ts, RallyReferee.ts, MatchFlow.ts
  src/ai/        BotPerception.ts, BotBrain.ts, Difficulty.ts
  src/training/  Feeder.ts, TrainingManager.ts, TargetZones.ts, TrainingStats.ts
  src/fx/        ShuttleTrail.ts, RacketSwoosh.ts, Particles.ts, ImpactMarker.ts, CameraImpulse.ts, ShuttleIndicator.ts
  src/ui/        MainMenu.ts, HUD.ts, PauseMenu.ts, SettingsMenu.ts, ControlsScreen.ts, ResultScreen.ts, DebugPanel.ts, TuningPanel.ts, style.css
  tests/         <Module>.test.ts
```

Kiểu dùng chung (định nghĩa ở Task 1, file `src/game/types.ts`):

```ts
export type Side = 'near' | 'far';
export type PlayerId = 'kai' | 'mai';
export const other = (s: Side): Side => (s === 'near' ? 'far' : 'near');
export type ShotType = 'jumpSmash' | 'halfSmash' | 'attackClear' | 'clear' | 'fastDrop' | 'drop' | 'drive' | 'lift'
  | 'block' | 'netShot' | 'serveLong' | 'serveShort';
export type Grade = 'perfect' | 'good' | 'poor';
export interface PlayerIntent {
  moveX: number; moveY: number;          // −1..1, theo hệ của facingYaw (moveY>0 = tiến)
  sprint: boolean; jumpPressed: boolean; lungePressed: boolean;
  powerHeld: boolean; powerPressed: boolean; powerReleased: boolean;  // chuột trái
  softPressed: boolean; softHeld: boolean; softReleased: boolean;  // chuột phải (nhả dùng cho giao ngắn)
  backHeld: boolean;                     // phím S
  facingYaw: number;                     // người: yaw camera; bot: hướng về phía người chơi/lưới
  aim: THREE.Vector3;                    // điểm ngắm trên sàn (y = 0)
  cancel: boolean;                       // mất focus / pointer lock
}
export const emptyIntent = (): PlayerIntent => ({ /* tất cả false/0, aim = (0,0,0) */ });
```

---

### Task 1: Khung dự án, vòng lặp, input, config

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/style.css`, `.gitignore`
- Create (chép từ `../volleyball/src` rồi sửa): `src/game/GameLoop.ts`, `src/game/GameEvents.ts`, `src/core/math.ts`, `src/core/InputState.ts`, `src/core/InputManager.ts`
- Create: `src/game/GameConfig.ts`, `src/game/types.ts`, `src/core/rng.ts`
- Test: `tests/GameLoop.test.ts`, `tests/InputState.test.ts`, `tests/rng.test.ts`

**Interfaces:**
- Produces:
  - `GameLoop` như bản bóng chuyền, thêm `timeScale: number` (mặc định 1). `advance(frameDt)` cộng `min(frameDt, maxFrameDt) * timeScale` vào accumulator. Hit-stop và chậm hình ở cuối pha bóng dùng `timeScale`.
  - `InputState.sampleFrame(camYaw, camPitch): InputFrame` với `InputFrame = { moveX, moveY, sprint, jumpPressed, lungePressed, powerHeld, powerPressed, powerReleased, softPressed, softHeld, softReleased, backHeld, camYaw, camPitch, cancelActions }`. Phím: WASD, Shift, Space, Q, chuột trái = nút 0, chuột phải = nút 2, S = backHeld.
  - `GameEvents<GameEventMap>` (chép, đổi map; map được mở rộng ở các task sau).
  - `mulberry32(seed: number): () => number` trong `rng.ts`.
  - `config` với các nhóm và giá trị mặc định dưới đây. Các task sau chỉ đọc, không thêm khóa trùng tên.

```ts
physics:  { fixedDt: 1/120, maxFrameDt: 0.25 }
camera:   { fov: 72, sprintFovBoost: 5, distance: 3.4, minDistance: 2.2, maxDistance: 6, targetHeight: 1.15,
            minHeight: 0.35, sensitivity: 0.0022, invertY: false, pitchMin: -1.1, pitchMax: 1.3, aimMaxDist: 22, aimNetMargin: 0.5 }
movement: { walkSpeed: 4.0, sprintSpeed: 5.8, groundAccel: 30, groundDecel: 36, airAccel: 5, turnSpeedDeg: 720, swingSpeedMul: 0.5,
            backLimit: 2.5, sideLimit: 1.5, netGap: 0.25 }
jump:     { gravity: 22, height: 1.1, startup: 0.06, inputBuffer: 0.12, coyoteTime: 0.07, landingTime: 0.1 }
lunge:    { distance: 1.6, duration: 0.22, recovery: 0.35, reachBonus: 0.35, bonusTime: 0.3 }
dive:     { distance: 2.6, duration: 0.35, getUpTime: 0.8, reachBonus: 0.5 }
stamina:  { max: 100, sprintPerSec: 18, lunge: 15, dive: 35, jumpSmash: 25, regenPerSec: 22, regenDelay: 0.6 }
shuttle:  { terminalVelocity: 6.8, gravity: 9.81, radius: 0.034, corkRadius: 0.0125, netMeshDamping: 0.1, tapeRestitution: 0.25,
            tapeRestTime: 1.0, ceilingY: 12, flipTime: 0.06 }
swing:    { powerDuration: 0.24, softDuration: 0.18, idealPhase: 0.5, activeStart: 0.15, activeEnd: 0.9, chargeTime: 0.35,
            hitRadius: 0.20, reachY: 0.30, reachX: 0.35, reachZ: 0.25, perfectMs: 25, goodMs: 55, biasRefMs: 80,
            zoneHigh: 1.25, zoneLow: 0.55, backhandSpeedMul: 0.85, backhandScatterMul: 1.2, netShotMaxDist: 2.5 }
shots:    { clearApex: 6.0, attackClearApex: 4.0, liftApex: 5.5, dropOverNet: 0.35, dropMaxDist: 4.5, fastDropRise: 0.1,
            netShotOverNet: 0.2, netShotMaxDist: 2.6, blockApex: 1.9, blockMaxDist: 4.0, driveSpeed: 24, halfSmashSpeed: 30,
            jumpSmashSpeed: 52, halfSmashMinDeg: -15, halfSmashMaxDeg: 8, jumpSmashMinDeg: -45, jumpSmashMaxDeg: -3,
            scatterPerfect: 0.15, scatterGood: 0.6, scatterPoor: 1.6, biasSide: 0.5, biasDepth: 0.4, biasApex: 0.25,
            serveLongApex: 6.0, serveShortOverNet: 0.25 }
serve:    { tossHandY: 0.85, tossApexY: 1.3, idealContactY: 0.9, botDelayMin: 1.2, botDelayMax: 2.0 }
match:    { pointsToWin: 21 as 21 | 11, rallyEndSlowmo: 0.3, slowmoTime: 0.35, resetDelay: 2.0, intervalTime: 3.0, difficulty: 'normal' as Difficulty }
bot:      { easy: { reaction: 0.28, speedMul: 0.85, timingSigmaMs: 60, scatterMul: 1.6 },
            normal: { reaction: 0.20, speedMul: 0.93, timingSigmaMs: 38, scatterMul: 1.0 },
            hard: { reaction: 0.14, speedMul: 1.0, timingSigmaMs: 22, scatterMul: 0.6 }, baseZ: 3.0 }
training: { mode: 'smash' as TrainingMode, autoFeed: true, feedInterval: 3.0 }
fx:       { hitStopPerfectSmash: 0.05, hitStopPerfect: 0.025, showLanding: true }
character:{ scale: 1.4, racketScale: 1.25 }
```

  Kiểu khai báo trong `GameConfig.ts`: `Difficulty = 'easy' | 'normal' | 'hard'`, `TrainingMode = 'smash' | 'defense' | 'net' | 'serve' | 'free'`.

- [ ] **Step 1: Viết test**
  - `GameLoop.test.ts` (chép từ volleyball): 
    - `advance(2.0)` chạy đúng 30 bước;
    - 144 Hz cho alpha trong [0,1);
    - thêm test mới: `timeScale = 0.3` thì `advance(0.1)` chạy 3 bước (0.03 s ÷ 1/120 = 3.6, làm tròn xuống).
  - `InputState.test.ts`:
    - nhấn rồi nhả chuột 0 cho `powerPressed` ở frame đầu, `powerReleased` ở frame nhả;
    - `clear()` khi đang giữ chuột 0 cho `powerReleased === false` và `cancelActions === true` đúng một frame; tương tự chuột 2 không sinh `softReleased`;
    - phím Q cho `lungePressed` đúng một frame;
    - S cho `moveY = −1` và `backHeld = true`.
  - `rng.test.ts`: cùng seed thì ra cùng dãy; mọi giá trị trong [0,1).
- [ ] **Step 2:** `npm i three@0.187 lil-gui@0.21 && npm i -D typescript vite@8 vitest@5 @types/three@0.187`. Script giống volleyball: `dev: "vite --port 5181"`, `build`, `typecheck`, `test`. Chạy `npx vitest run`. Mong đợi: FAIL (module chưa có).
- [ ] **Step 3: Cài đặt.**
  - Chép rồi sửa theo Interfaces.
  - `main.ts` dựng `WebGLRenderer` (antialias, shadowMap PCFSoft, sRGB), một scene trống có sàn, và `GameLoop`.
  - `index.html` có `#app`, `#ui`, và overlay "Bấm để chơi" (click thì yêu cầu pointer lock).
- [ ] **Step 4:** `npx vitest run && npx tsc --noEmit`. Mong đợi: mọi test PASS, không lỗi kiểu. Chạy `npm run dev`, mở http://localhost:5181 bằng Playwright. Mong đợi: thấy sàn, console không có lỗi.
- [ ] **Step 5:** `git add -A && git commit -m "scaffold badminton project with fixed-step loop, input and config"`

### Task 2: Hình học sân, sân, lưới, nhà thi đấu, vật liệu toon

**Files:**
- Create: `src/court/CourtGeometry.ts`, `src/court/CourtView.ts`, `src/court/NetView.ts`, `src/court/Hall.ts`, `src/court/Lighting.ts`, `src/court/ToonMaterials.ts`
- Test: `tests/CourtGeometry.test.ts`

**Interfaces:**
- Produces (`CourtGeometry.ts`, thuần):
  - `COURT = { halfLength: 6.70, singlesHalfWidth: 2.59, doublesHalfWidth: 3.05, shortService: 1.98, doublesLongService: 5.94, lineWidth: 0.04, netHeightCenter: 1.524, netHeightPost: 1.55, tapeHeight: 0.075, postX: 3.05 }`.
  - `HALL = { minX: -9, maxX: 9, minZ: -13, maxZ: 13, ceilingY: 12 }`.
  - `netTopY(x: number): number`: nội suy tuyến tính 1.524 ở giữa → 1.55 tại cột.
  - `inSingles(x, z, side: Side, margin = 0): boolean`: điểm nằm trong nửa sân đơn của `side`. Biên được nới thêm `margin`.
  - `serviceBox(receiverSide: Side, court: 'right' | 'left'): { minX, maxX, minZ, maxZ }`: ô nhận giao đánh đơn. Bên phải của near là x>0, của far là x<0. Dải z từ vạch giao cầu ngắn tới vạch cuối.
  - `inBox(x, z, box, margin = 0): boolean`.
  - `toonMaterial(color: THREE.ColorRepresentation): THREE.MeshToonMaterial`, dùng gradient 3 nấc dùng chung.
  - `addOutline(mesh: THREE.Mesh, thickness: number): THREE.Mesh`: vỏ lật mặt (BackSide, màu #1a1a1a), dày `thickness` m. Vỏ là con của `mesh`.
- [ ] **Step 1: Viết test**
  - `netTopY(0) = 1.524`, `netTopY(3.05) = 1.55`.
  - `inSingles(2.59, -6.70, 'far')` là true; `inSingles(2.60, -3, 'far')` là false; `inSingles(2.60, -3, 'far', 0.0125)` là true.
  - `serviceBox('far','right')` = `{minX:-2.59,maxX:0,minZ:-6.70,maxZ:-1.98}`.
  - `serviceBox('near','left')` = `{minX:-2.59,maxX:0,minZ:1.98,maxZ:6.70}`.
- [ ] **Step 2:** `npx vitest run tests/CourtGeometry.test.ts`. Mong đợi: FAIL.
- [ ] **Step 3: Cài đặt**
  - `CourtGeometry.ts`.
  - Các view:
    - Thảm sân xanh lá đậm, vạch trắng vẽ bằng canvas texture; sàn gỗ quanh sân.
    - Lưới: mắt cáo dạng alphaMap canvas, băng trắng, hai cột.
    - `Hall`: tường, trần, đèn dải, hai khán đài thấp có khán giả dạng `InstancedMesh`.
    - `Lighting`: một directional có bóng phủ sân, cộng hemisphere.
  - Trước khi dựng thủ tục, thử nạp `../Jade-Arena.glb` (chép vào `public/models/arena.glb`) và chụp màn hình so sánh. Chọn phương án đẹp hơn mà dưới 120 draw call, ghi lý do vào commit message.
- [ ] **Step 4:** chạy test, PASS. Chụp màn hình bằng Playwright từ vị trí camera mặc định `(0, 1.6, 9.5)` nhìn về lưới. Mong đợi: sân đúng tỷ lệ, vạch rõ, có bóng đổ.
- [ ] **Step 5:** commit `"add court geometry, court, net, hall and toon materials"`

### Task 3: Vật lý quả cầu và va chạm

**Files:**
- Create: `src/shuttle/ShuttlePhysics.ts`, `src/shuttle/ShuttleCollision.ts` (chép swept primitives `sweptSpherePlaneY`, `sweptSphereSphere`, `sweptSphereCapsule` từ `../volleyball/src/ball/BallCollision.ts`, viết lại phần lưới), `src/shuttle/ShuttleController.ts`, `src/shuttle/ShuttleView.ts`
- Create: `src/game/DevHooks.ts`. Bản tối thiểu, chỉ khi DEV: `window.__dev = { forceRun(on), dropShuttle(x,y,z,vx,vy,vz), state(), events(sinceSeq) }`. Các task sau thêm hook khi cần; Task 17 hoàn thiện.
- Modify: `src/game/GameEvents.ts` (thêm sự kiện)
- Test: `tests/ShuttlePhysics.test.ts`, `tests/ShuttleCollision.test.ts`, `tests/ShuttleController.test.ts`

**Interfaces:**
- Consumes: `COURT`, `HALL`, `netTopY` (Task 2); `config.shuttle`.
- Produces:
  - `interface ShuttleState { pos: THREE.Vector3; vel: THREE.Vector3 }`.
  - `dragK(p) = p.gravity / p.terminalVelocity²`.
  - `shuttleAccel(s, p, out)`: `out = (0, −g, 0) − k·|v|·v`.
  - `integrateShuttle(s, p, dt)`: hình thang, giống `integrateBall`.
  - `simulateUntil(s, p, stop: (pos, vel, t) => boolean, maxT = 6, dt = 1/120): { pos, vel, t } | null`: chạy trên bản sao.
  - `predictLanding(s, p): { pos: THREE.Vector3; t: number } | null`: tới khi `pos.y ≤ corkRadius`.
  - `sweptShuttleNet(p0, p1, r): (SweepHit & { part: 'mesh' | 'tape' | 'post' }) | null`. Lưới là mặt phẳng z=0, `|x| ≤ 3.05`. Phần `y ∈ [0.76, netTopY(x) − 0.075]` là mesh, `[netTopY − 0.075, netTopY]` là tape. Cột là capsule bán kính 0.02 tại `x = ±3.05`, cao từ 0 tới 1.55.
  - `ShuttleController`:
    - Thuộc tính: `state`, `lastHitter: Side | null`, `inPlay: boolean`, `held: boolean`, `orientation: THREE.Quaternion`.
    - `launch(pos, vel, hitter: Side)`: đặt `inPlay`, bắt đầu lật hướng.
    - `hold(pos)`: cầu nằm trong tay, không tích phân.
    - `release(vel)`: thả cầu ra khỏi `hold`.
    - `step(dt, bodies: BodyCapsule[])`: tích phân, quét lưới, quét thân, sàn, biên. Phát sự kiện.
  - Sự kiện thêm vào `GameEventMap`:
    - `shuttleLanded { pos, lastHitter }`: chạm sàn lần đầu, sau đó `inPlay = false`.
    - `shuttleNet { pos, part, speed }`.
    - `shuttleBody { pos, owner: Side }`: `inPlay = false`.
    - `shuttleOutOfHall { pos }`: vượt `HALL` hoặc `y > ceilingY`; `inPlay = false`.
    - `shuttleHit { owner: Side; pos; speed: number; shot: ShotType; grade: Grade; errorMs: number }`: phát ở Task 9; khai báo kiểu ngay bây giờ (`ShotType`, `Grade` có sẵn trong `types.ts`).
    - `swingMissed { owner: Side }`: phát ở Task 9.
  - `interface BodyCapsule { owner: Side; a0, a1, b0, b1: THREE.Vector3; r: number }`.
- [ ] **Step 1: Viết test**
  - Physics:
    - Rơi tự do 4 s từ đứng yên đạt `|vy|` trong 6.8 ± 0.1.
    - Bắn ngang 52 m/s: sau 0.5 s tốc độ dưới 15 m/s.
    - `predictLanding` khớp `simulateUntil` trong 1 cm.
  - Collision:
    - Cầu 52 m/s, `z` từ 0.3 tới −0.13 trong một bước ở y=1.2, cho hit phần `'mesh'`.
    - Ở y=1.50, x=0, cho hit `'tape'`.
    - Ở y=1.60, cho null.
    - Ở y=0.5 (dưới mép lưới), cho null.
  - Controller:
    - Sau hit mesh, cầu rơi về phía z ban đầu và phát `shuttleLanded` bên đó.
    - Tape đảo chiều vy lên trên, giữ ×0.25 tốc độ.
    - Cầu đặt nằm trên băng với vận tốc 0 thì sau **1.0 s** bị đẩy rơi về phía sân của `lastHitter`, tức phát `shuttleLanded` với `pos.z` cùng dấu với sân `lastHitter`. (Review Focus 3)
    - Chạm capsule thân phát `shuttleBody` đúng `owner`.
    - `y > 12` phát `shuttleOutOfHall`.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3: Cài đặt.**
  - `ShuttleView`: nạp `../Shuttlecock-Web.glb` (chép vào `public/models/shuttle.glb`), phóng sao cho đường kính váy cầu là 0.068 m, gắn viền.
  - Hướng: đế bần quay theo `vel`; sau `launch`, slerp từ hướng cũ trong `flipTime`.
  - Nội suy vị trí theo `alpha`.
- [ ] **Step 4:** test PASS. Dùng `__dev.dropShuttle`, chụp màn hình cầu bay qua lưới, chụp một lần cầu đâm lưới.
- [ ] **Step 5:** commit `"add shuttle physics with quadratic drag, net/tape/post/body collision"`

### Task 4: Bộ giải quỹ đạo cú đánh

**Files:**
- Create: `src/shots/ShotSolver.ts` (phỏng theo `../volleyball/src/actions/TrajectorySolver.ts`)
- Test: `tests/ShotSolver.test.ts`

**Interfaces:**
- Consumes: `integrateShuttle`, `ShuttleState`, `simulateUntil` (Task 3).
- Produces:
  - `solveByApex(from: Vector3, to: Vector3, apexY: number, p: ShuttleCfg, out: Vector3): Vector3`
    - Thuật toán giống `solveLaunchWithDrag`: secant trên hệ số vận tốc ngang, chỉnh vy để đỉnh thật đạt `apexY`.
  - `solveBySpeed(from, to, speed, minDeg, maxDeg, p, out): { vel: Vector3; clamped: boolean }`
    - Tìm góc nâng θ ∈ [minDeg, maxDeg], hướng ngang về `to`, sao cho cầu chạm sàn (y = corkRadius) gần `to` nhất.
    - Cách tìm: chia đôi (bisection) trên θ theo tầm rơi mô phỏng; tầm tăng đơn điệu theo θ trong khoảng này.
    - Đích ngoài tầm thì dùng góc biên và `clamped = true`.
  - `clampTargetDistance(from, to, netZ: 0, maxDistPastNet: number, out): Vector3`
    - Kẹp đích theo hướng ngắm, để khoảng cách từ lưới tới đích không vượt `maxDistPastNet`.
- [ ] **Step 1: Viết test**
  - `solveByApex` từ (0, 1.6, 4) tới (1, 0, −5.5), đỉnh 6.0: điểm rơi mô phỏng cách đích dưới 0.3 m, đỉnh thật 6.0 ± 0.15.
  - `solveBySpeed` đập nhảy 52 m/s từ (0, 2.7, 3) tới (0, 0, −3.5) trong [−45°, −3°]:
    - vy < 0,
    - rơi cách đích dưới 0.3 m,
    - quỹ đạo qua mặt phẳng lưới ở y > 1.524.
  - `solveBySpeed` 52 m/s từ (0, 2.7, 6) tới (0, 0, −6.6): `clamped` có thể true; mọi trường hợp vy ≤ 0.
  - Đập nửa lực 30 m/s từ (0, 1.62, 4) trong [−15°, 8°] tới (0, 0, −6): rơi trong 0.5 m quanh đích.
  - `clampTargetDistance` với max 2.6 kẹp (0,0,−5) thành (0,0,−2.6) (khi `from.x = 0`).
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt như Interfaces.
- [ ] **Step 4:** test PASS.
- [ ] **Step 5:** commit `"add apex and speed shot solvers for shuttle drag"`

### Task 5: Nhân vật chibi — model Mai, nạp model, rig tạo dáng

**Files:**
- Create: `../scripts/build_mai_chibi.py` (phỏng theo `../scripts/build_kai_chibi.py`), xuất `../Mai-Chibi.glb` và `../renders/mai/turnaround.png`
- Create: `scripts/sync-models.mjs` (phỏng theo `../island-game/scripts/sync-models.mjs`: chép `../Kai-Chibi.glb` → `public/models/kai.glb`, `../Mai-Chibi.glb` → `public/models/mai.glb`)
- Create: `src/player/ChibiRig.ts`, `src/player/CharacterLoader.ts`, `src/player/Pose.ts`
- Test: `tests/ChibiRig.test.ts`, `tests/Pose.test.ts`

**Interfaces:**
- Produces:
  - `type RigJoint = 'root' | 'hips' | 'torso' | 'head' | 'armL' | 'armR' | 'legL' | 'legR'`.
  - `interface Pose { rot: Record<RigJoint, THREE.Euler>; rootOffset: THREE.Vector3; squash: number }`. `squash` = 1 là bình thường: y×squash, xz×1/√squash.
  - `createPose(): Pose`, `blendPose(a, b, t, out): Pose` (slerp quaternion), `copyPose`.
  - `KAI_RIG_DEF`: định nghĩa pivot và regex nhóm khối, tọa độ model (trước khi phóng).
    - Lấy từ `KaiRig.js`: head (0, 0.62, 0), armL (0.14, 0.53, 0), armR (−0.14, 0.53, 0), legL (0.055, 0.32, 0), legR (−0.055, 0.32, 0).
    - Thêm `torso` tại (0, 0.40, 0), gom `Torso|Collar|Emblem|Neck|Sleeve_*`. Head, armL và armR là con của torso.
    - Thêm `hips` tại (0, 0.32, 0), gom `ShortsHip|ShortsStripe*|ShortsLeg*`. Torso, legL và legR là con của hips.
    - `Racket` theo `armR`.
  - `class ChibiRig`:
    - `constructor(model: THREE.Object3D, def: RigDef)`
    - `readonly pivots: Record<RigJoint, THREE.Object3D>`
    - `apply(pose: Pose): void`
    - `racketFaceLocal: THREE.Vector3`: tâm mặt vợt trong hệ của pivot `armR`.
    - `racketFaceWorld(out): THREE.Vector3`: cần `updateMatrixWorld` trên chuỗi pivot.
  - `loadCharacter(url: string, def: RigDef, palette?: Record<string, number>): Promise<{ root: THREE.Group; rig: ChibiRig }>`
    - Thay vật liệu bằng `toonMaterial(màu gốc)` và thêm viền 0.012/scale.
    - Phóng khối `Racket` quanh điểm `Grip` theo `config.character.racketScale`.
    - Phóng cả nhân vật theo `config.character.scale`.
    - Hướng mặt model là −z; `root.rotation.y = facingYaw`. Nếu glb nhìn +z thì xoay bù π trong loader.
- [ ] **Step 1: Model Mai.**
  - Viết `build_mai_chibi.py`: cùng helper, cùng tỷ lệ, cùng **tên khối** và vị trí khớp như Kai. Khác ở: tóc đen buộc đuôi ngựa (thêm khối `HairTail` thuộc nhóm head), mắt nâu, áo đỏ trắng, băng đô trắng, vợt khung đỏ. Đổi `Kai_Root` → `Mai_Root`.
  - Chạy qua Blender MCP: `execute_blender_code` với `exec(open(r"d:\jerry\game_cau_long\scripts\build_mai_chibi.py", encoding="utf-8").read())`.
  - Mong đợi: có `../Mai-Chibi.glb` và `../renders/mai/turnaround.png`.
  - Mở ảnh turnaround và tự kiểm: đúng tỷ lệ chibi, vợt tay phải, không khối nào lơ lửng.
- [ ] **Step 2: Điểm dừng duyệt hình.** Gửi người dùng đường dẫn ảnh `d:\jerry\game_cau_long\renders\mai\turnaround.png`, chờ người dùng đồng ý trước khi sang bước 3. Có góp ý thì sửa script và chạy lại.
- [ ] **Step 3: Viết test**
  - `ChibiRig.test.ts`: dựng cây `Object3D` giả có tên `Torso, Arm_R, Hand_R, Racket(con: Strings), Leg_L, Head, Hair, ShortsHip`.
    - Sau constructor: `Racket` là con cháu của `pivots.armR`; `Head`, `Hair` thuộc `pivots.head`; `Strings` vẫn là con của `Racket`.
    - `head` là con cháu của `torso`; `torso` là con cháu của `hips`.
    - Vị trí thế giới của mọi khối không đổi so với trước khi gom (sai lệch dưới 1e-6).
    - `apply` xoay `armR` 90° quanh x làm `racketFaceWorld` đổi đúng theo phép quay quanh vai.
  - `Pose.test.ts`: `blendPose(a,b,0) = a`, `blendPose(a,b,1) = b`, `t = 0.5` cho góc giữa.
- [ ] **Step 4:** chạy, FAIL.
- [ ] **Step 5: Cài đặt.**
  - Cài `ChibiRig`, `CharacterLoader`, `Pose`.
  - Đặt Kai và Mai đứng hai bên sân và chụp màn hình. Mong đợi: hai nhân vật toon có viền, cao ~1.4 m (đo bằng bounding box, in ra console), vợt to hơn 25%.
- [ ] **Step 6:** `npx vitest run`, PASS. Commit `"add Mai chibi model, character loader and part-pivot rig"` (thư mục cha không phải repo; chỉ commit trong `badminton/`. Script Blender nằm ngoài repo, ghi đường dẫn vào README ở Task 17).

### Task 6: Điều khiển nhân vật, thể lực, lunge/nhào, camera, vòng ngắm

**Files:**
- Create: `src/player/Movement.ts` (chép `computeWishDir`, `stepHorizontalVelocity`, `stepFacing` từ volleyball), `src/player/JumpController.ts` (chép, bỏ approach), `src/player/Stamina.ts`, `src/player/LungeDive.ts`, `src/player/PlayerController.ts`
- Create: `src/camera/CameraController.ts` (chép, bỏ Rapier và chế độ bám cầu, kẹp trong `HALL`), `src/camera/AimRing.ts`
- Create: `src/game/Game.ts`: nối scene, sân, cầu, Kai, camera, input và vòng lặp. `main.ts` chỉ còn khởi tạo `Game`. Task 9 thêm thứ tự tick cho cú vung; Task 13 hoàn thiện.
- Test: `tests/Movement.test.ts`, `tests/Jump.test.ts`, `tests/Stamina.test.ts`, `tests/LungeDive.test.ts`, `tests/PlayerController.test.ts`, `tests/AimRing.test.ts`

**Interfaces:**
- Consumes: `PlayerIntent`, `Side`, `config.movement/jump/lunge/dive/stamina/camera`, `COURT`.
- Produces:
  - `class Stamina`:
    - `value`
    - `spend(cost): boolean`: không đủ thì false và đặt `flashT = 0.4`.
    - `drain(perSec, dt): boolean`
    - `update(dt)`: hồi sau `regenDelay`.
  - `class LungeDive`:
    - `state: 'none' | 'lunge' | 'lungeRecover' | 'dive' | 'down' | 'getUp'`
    - `start(kind: 'lunge' | 'dive', dir: Vector3): void`
    - `update(dt): { vel: Vector3 | null; locked: boolean }`
    - `reachBonus(): number`: trả 0.35 m (lunge) hoặc 0.5 m (nhào) trong cửa sổ hiệu lực, ngoài ra 0.
    - Vận tốc lao theo hồ sơ giảm dần: đi đúng `distance` trong `duration`.
  - `class PlayerController`:
    - `constructor(id: PlayerId, side: Side)`
    - Thuộc tính: `pos`, `vel`, `facingYaw`, `grounded`, `airborne`, `stamina`, `lungeDive`, `jump`, `swingSpeedMul: number` (SwingSystem ghi vào), `bounds` (tính từ side và config).
    - `step(dt, intent: PlayerIntent): void`
    - Hành vi:
      - Mặt quay về `intent.facingYaw`, tối đa 720°/s.
      - Di chuyển kiểu strafe theo hệ của `facingYaw`.
      - Shift tốn `sprintPerSec`; hết thể lực thì về tốc độ đi.
      - Q đang chạy nhanh và đủ 35 thể lực thì nhào; Q thường và đủ 15 thì lunge.
      - Bị kẹp trong nửa sân của mình mở rộng: sau thêm 2.5, hai bên thêm 1.5, cách lưới tối thiểu 0.25.
    - `restrictTo(box | null)`: dùng khi giao/nhận cầu.
    - `localVelocity(out)`: vận tốc trong hệ thân, để chọn dáng bước ngang/lùi.
  - `computeAimPoint(camPos: Vector3, camDir: Vector3, side: Side, out: Vector3): Vector3`
    - Tia cắt y=0 trong `aimMaxDist` thì lấy điểm cắt. Không cắt thì lấy điểm trên sàn theo yaw của `camDir`, cách `camPos` `aimMaxDist` (tính phẳng).
    - Sau đó, điểm nằm bên sân mình hoặc cách lưới dưới `aimNetMargin` thì đặt `z = ∓aimNetMargin` (giữ x).
    - Kết quả luôn hữu hạn.
  - `class AimRing { constructor(scene); update(point: Vector3, valid: boolean): void }`: vòng xanh #3ddc84 hoặc đỏ #ff4d4d.
  - `CameraController.update(frameDt, pivot, { sprinting })`, `applyMouse(dx, dy, wheel)`, `addImpulse(dir, mag)`, `forward(out)`, `position`.
- [ ] **Step 1: Viết test**
  - `Jump.test.ts`: đỉnh nhảy 1.1 ± 0.01 với gravity 22; buffer 120 ms và coyote 70 ms như bản bóng chuyền.
  - `Stamina.test.ts`:
    - chạy nhanh 2 s trừ 36;
    - hồi bắt đầu sau 0.6 s, hồi 22/s;
    - còn 30 thì `spend(35)` false và `flashT > 0`.
  - `LungeDive.test.ts`:
    - lunge đi 1.6 ± 0.05 m trong 0.22 s rồi khóa 0.35 s;
    - nhào đi 2.6 ± 0.05 m trong 0.35 s, khóa thêm 0.8 s;
    - `reachBonus` là 0.35 trong 0.3 s đầu của lunge, sau đó 0.
  - `PlayerController.test.ts`:
    - near player không vượt `z < 0.25`; far player không vượt `z > −0.25`;
    - tốc độ đi đạt 4.0, chạy nhanh 5.8;
    - `facingYaw = π/2` và `moveX = 1` thì vận tốc hướng theo right của yaw đó;
    - Q khi Shift có đủ thể lực thì vào `'dive'`; thể lực 10 thì không lunge.
  - `AimRing.test.ts`, gồm các trường hợp của Review Focus 5:
    - Nhìn xuống từ (0, 2, 8) theo hướng (0, −0.5, −1) thì ra điểm cắt đúng.
    - Nhìn lên trời theo (0, 0.8, −0.6) thì ra điểm `z ≈ 8 − 22 = −14`.
    - Quay ngược ra sau theo (0, −0.3, 1) thì `z = −0.5`.
    - Nhìn thẳng xuống (0, −1, 0) tại z=8 thì `z = −0.5`.
    - Mọi kết quả không NaN.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3: Cài đặt.**
  - `InputManager` + `CameraController` → `PlayerIntent` cho Kai (`facingYaw = camera yaw`, `aim = computeAimPoint(...)`).
  - Kai chưa có dáng: dùng tạm `rig.apply(createPose())`.
- [ ] **Step 4:** test PASS. Trong trình duyệt (Playwright, dùng `__dev.forceRun`):
  - đo tốc độ đi/chạy nhanh;
  - nhảy 1.1 m;
  - vòng ngắm xanh khi nằm trong sân Mai, đỏ khi ngoài.
- [ ] **Step 5:** commit `"add strafe movement, jump, stamina, lunge/dive, camera and aim ring"`

### Task 7: Dáng di chuyển và phản ứng

**Files:**
- Create: `src/player/poses/Locomotion.ts`, `src/player/poses/Reactions.ts`, `src/player/AnimationController.ts`
- Test: `tests/Locomotion.test.ts`, `tests/AnimationController.test.ts`

**Interfaces:**
- Consumes: `Pose`, `ChibiRig`, `PlayerController.localVelocity`, `LungeDive.state`, `JumpController` phase.
- Produces:
  - `interface LocoCtx { localVel: Vector3; speed: number; grounded: boolean; vy: number; landingT: number; time: number; lunge: LungeDive['state'] }`.
  - `type LocoMode = 'idle' | 'stepLeft' | 'stepRight' | 'forward' | 'back' | 'sprint' | 'air' | 'land' | 'lunge' | 'dive' | 'down' | 'getUp'`.
  - `locoMode(ctx: LocoCtx): LocoMode`
    - Ưu tiên lunge/dive trước, rồi tới air/land.
    - Còn lại xét hướng vận tốc trong hệ thân: `|vx| > |vz|` thì bước ngang; tốc độ dưới 0.3 m/s thì idle.
  - `locomotionPose(ctx, out: Pose): Pose`: nhịp bước theo quãng đường; squash 0.85 khi vừa tiếp đất (trong `landingTime`), 1.08 lúc cất cánh.
  - `reactionPose(kind: 'celebrate' | 'sad', t, out)`.
  - `class AnimationController`:
    - `constructor(rig: ChibiRig)`
    - `update(dt, loco: LocoCtx, upper: ((out: Pose) => Pose) | null)`
    - Phần thân trên (`torso`, `armL`, `armR`, `head`) lấy từ `upper` nếu có (SwingSystem cung cấp ở Task 9), còn lại lấy từ loco. Trộn 0.08 s khi đổi nguồn.
    - Có lò xo cho `head` (trễ nhẹ theo gia tốc thân).
    - `apply` chạy **trong bước sim**.
- [ ] **Step 1: Viết test**
  - `locoMode`:
    - `localVel = (−3, 0, 0.5)` cho `'stepLeft'`;
    - `(0, 0, 3)` theo hệ thân (lùi) cho `'back'`;
    - speed 5.8 khi chạy nhanh tiến cho `'sprint'`;
    - `grounded=false` cho `'air'`;
    - `lunge='lunge'` cho `'lunge'` kể cả khi `grounded=false`.
  - `locomotionPose` là hàm thuần: cùng ctx cho cùng pose.
  - `AnimationController`: khi `upper` khác null thì góc `armR` bằng góc do `upper` trả sau 0.08 s trộn.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt các dáng (tay chân cứng, biên độ rộng kiểu chibi).
- [ ] **Step 4:** test PASS. Chụp màn hình Kai ở các dáng idle, bước ngang, lùi, nhảy, lunge, nhào.
- [ ] **Step 5:** commit `"add procedural chibi locomotion and reaction poses"`

### Task 8: Bảng cú đánh và kết quả cú đánh (logic thuần)

**Files:**
- Create: `src/shots/ShotTable.ts`, `src/shots/ShotOutcome.ts`
- Test: `tests/ShotTable.test.ts`, `tests/ShotOutcome.test.ts`

**Interfaces:**
- Consumes: `solveByApex`, `solveBySpeed`, `clampTargetDistance` (Task 4); `config.swing`, `config.shots`; `netTopY`.
- Produces:
  - Kiểu (`ShotType` và `Grade` import từ `src/game/types.ts`):
    - `type Button = 'power' | 'soft'`
    - `type HeightZone = 'high' | 'mid' | 'low'`
  - `heightZone(y: number): HeightZone`: ≥ 1.25 là high, < 0.55 là low.
  - `selectShot(b: Button, zone: HeightZone, airborne: boolean, backHeld: boolean, distToNet: number): ShotType`: đúng bảng trong spec 6.6:
    - high + air: power → jumpSmash; power + S → attackClear; soft → fastDrop.
    - high + đất: power → halfSmash; power + S → clear; soft → drop.
    - mid: power → drive; power + S → lift; soft → block.
    - low: power (có hay không S) → lift; soft → netShot nếu `distToNet ≤ 2.5`, không thì block.
  - `gradeTiming(errorMs: number): Grade`: |e| ≤ 25 là perfect, ≤ 55 là good, còn lại là poor.
  - `interface OutcomeInput { shot; from: Vector3; aim: Vector3; errorS: number; centering: number; charge: number; backhand: boolean; side: Side; rng: () => number; scatterMul?: number }`.
  - `interface Outcome { vel: Vector3; target: Vector3; grade: Grade; q: number; errorMs: number; speed: number }`.
  - `computeOutcome(i: OutcomeInput): Outcome`. Thứ tự tính:
    1. `grade`, hệ số thời điểm (1.0 / 0.85 / 0.55), `q = tf × (0.6 + 0.4c)`.
    2. Đích = `aim`. Kẹp khoảng cách cho drop (4.5), netShot (2.6), block (4.0).
    3. Lệch có hướng: `s = min(1, |e| / 80 ms)`.
       - Sớm (`e < 0`): dời ngang về **bên trái của người đánh** `biasSide·s`, dời sâu thêm `biasDepth·s`.
       - Muộn: dời sang **phải** `biasSide·s`, ngắn đi `biasDepth·s`, đỉnh giảm `biasApex·s`.
       - "Trái/phải/sâu" tính theo hướng từ người đánh tới đích.
    4. Tản ngẫu nhiên: bán kính `scatter[grade] × (1.6 − 0.6c) × (backhand ? 1.2 : 1) × (scatterMul ?? 1)`, phân bố đều trong hình tròn, lấy từ `rng`.
    5. Giải quỹ đạo theo bảng hồ sơ ở spec 6.6. Tốc độ cú "theo tốc độ" = `base × (0.7 + 0.3·charge) × (0.6 + 0.4q) × (backhand ? 0.85 : 1)`. Đỉnh của drop/netShot/serveShort tính theo `netTopY(x tại lưới)`.
- [ ] **Step 1: Viết test**
  - `ShotTable.test.ts`: đủ 13 ô của bảng, cộng trường hợp netShot ở 2.6 m chuyển thành block.
  - `heightZone(1.25) = 'high'`, `heightZone(0.549) = 'low'`.
  - `gradeTiming`: 25 → perfect, 26 → good, 55 → good, 56 → poor, −30 → good.
  - `ShotOutcome.test.ts` (rng cố định trả 0.5):
    - perfect, c=1, clear từ (0,1.6,4) tới aim (1,0,−5.5): rơi trong 0.3 m quanh aim.
    - early 80 ms, near side, aim thẳng trước mặt: `target.x < aim.x − 0.45` (lệch trái với người near nhìn −z, tức x âm), `target.z < aim.z − 0.35` (sâu hơn).
    - late 80 ms: `target.x > aim.x + 0.45`, `target.z > aim.z + 0.35`, đỉnh thấp hơn 0.25 so với perfect.
    - netShot aim ở (0,0,−5) bị kẹp về `z ≥ −2.6`.
    - jumpSmash charge 1, perfect, c=1 thì `speed = 52`; backhand thì 44.2.
    - drop muộn 80 ms từ (0,0.5,1.0): quỹ đạo qua lưới ở y < `netTopY(0)` + 0.15. Đây là trường hợp "dễ đâm lưới", chỉ kiểm rằng đỉnh thấp đi, không bắt buộc phải đâm lưới.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt.
- [ ] **Step 4:** test PASS.
- [ ] **Step 5:** commit `"add shot table, timing grades and shot outcome model"`

### Task 9: Hệ thống vung vợt, mặt vợt, dáng vung, thân người

**Files:**
- Create: `src/shots/SwingSystem.ts`, `src/shots/RacketHitbox.ts`, `src/player/poses/Swings.ts`, `src/player/BodyHitbox.ts`
- Modify: `src/game/Game.ts` (thứ tự tick)
- Test: `tests/SwingSystem.test.ts`, `tests/RacketHitbox.test.ts`, `tests/Swings.test.ts`

**Interfaces:**
- Consumes: Task 3 (`ShuttleController`, `simulateUntil`, `BodyCapsule`), Task 5 (`ChibiRig.racketFaceWorld`), Task 6 (`PlayerController`, `Stamina`, `LungeDive.reachBonus`), Task 7 (`AnimationController` nhận `upper`), Task 8 (`selectShot`, `heightZone`, `computeOutcome`).
- Produces:
  - Kiểu: `type SwingFamily = 'overhead' | 'side' | 'under' | 'serve'`; `type Hand = 'fore' | 'back'`.
  - `swingPose(family, hand, phase: number, charge: number, reach: Vector3, out: Pose): Pose`
    - `phase` ∈ [0,1] là tiến trình vung; giá trị âm nghĩa là đang tích lực.
    - `reach` là độ dời mong muốn của tâm mặt vợt so với đường chuẩn tại pha lý tưởng, trong hệ thân, đã kẹp.
    - Uốn bằng cách xoay thêm vai/thân; kẹp theo `reachX/Y/Z + reachBonus`.
    - `hand = 'back'` là bản lật trục x.
  - `class SwingSystem`:
    - `constructor(owner: PlayerController, rig: ChibiRig, events: GameEvents, rng)`
    - `state: 'ready' | 'charging' | 'swinging' | 'follow'`
    - `charge`, `family`, `hand`, `shot: ShotType | null`
    - `update(dt, intent, shuttle: ShuttleController, opts: { allowedShots?: ShotType[]; scatterMul?: number })`
    - Luồng xử lý:
      1. `powerPressed` thì sang `charging`, `charge` tăng tới 1 trong 0.35 s. `owner.swingSpeedMul = 0.5` khi đang tích lực hoặc vung.
      2. `powerReleased` (hoặc `softPressed` khi `ready`) thì bắt đầu vung. Dự đoán vị trí cầu tại `tIdeal = duration × idealPhase` bằng `simulateUntil` (dừng theo thời gian).
      3. Chọn `family` theo `heightZone(y dự đoán)`: high là overhead, mid là side, low là under. Chọn `hand` theo dấu x của điểm dự đoán trong hệ thân. Tính `reach`. Chọn `shot = selectShot(...)`. Nếu shot là jumpSmash mà `!stamina.spend(25)` thì hạ thành halfSmash.
      4. Mỗi tick trong `[activeStart, activeEnd]`: lấy tâm mặt vợt trước/sau tick, quét với đoạn đi của cầu (`sweptSphereSphere`, bán kính `hitRadius`). Trúng thì tính `centering` theo khoảng cách gần nhất trong tick, `errorS = tContact − tIdeal`, rồi gọi `computeOutcome` → `shuttle.launch(...)`. Phát `shuttleHit`; tối đa một lần trúng mỗi cú vung.
      5. Hết vùng hoạt động mà không trúng thì phát `swingMissed { owner }`.
      6. `intent.cancel` khi đang tích lực thì về `ready`, không vung (Review Focus 1).
    - `upperPose(out): Pose | null`, đưa cho `AnimationController`.
  - `RacketHitbox`: `faceAt(rig, out)`, bọc `racketFaceWorld`. Lưu `prev`/`curr` cho phép quét.
  - `BodyHitbox.capsules(owner: PlayerController, out: BodyCapsule[])`: thân (bán kính 0.2, từ 0.35 tới 0.9 × scale/1.4) và chân (0.12, từ 0.05 tới 0.4). Lưu cả vị trí trước và sau tick.
  - Thứ tự tick trong `Game.step`:
    1. intent
    2. `SwingSystem.update`, chỉ đổi trạng thái
    3. `PlayerController.step`
    4. `AnimationController.update` + `rig.apply`
    5. lấy `racketFace` sau dáng
    6. quét cầu ↔ vợt (nằm trong `SwingSystem.resolveContact(shuttle)`)
    7. `shuttle.step(dt, bodies)`
    8. trọng tài (Task 10/13)
    9. `events.flush()` ở cuối frame render

    Trong đó `SwingSystem.resolveContact(shuttle: ShuttleController): void` được gọi ở bước 6, sau khi rig đã áp dáng.
- [ ] **Step 1: Viết test**
  - `RacketHitbox.test.ts` (Review Focus 2): mặt vợt đứng yên tại (0, 1.6, 3), cầu 52 m/s đi từ z = 3.3 tới 2.87 trong một tick, cho có chạm.
  - `SwingSystem.test.ts`, dùng rig giả mà `racketFaceWorld` trả đường đi định trước:
    - (a) Cầu tới đúng tâm mặt vợt tại pha lý tưởng: grade perfect, `errorMs` ≈ 0.
    - (b) Cầu tới sớm hơn 40 ms: good với `errorMs ≈ −40`. Sớm hơn 70 ms: poor.
    - (c) Cầu đi ngoài vùng uốn (cách đường chuẩn 0.8 m ngang): `swingMissed`, không `shuttleHit`.
    - (d) Giữ chuột trái 0.35 s cho `charge = 1`. `cancel` khi đang tích lực thì về `ready`, không phát sự kiện nào.
    - (e) Cầu đi qua vùng chạm hai lần trong một cú vung: chỉ một `shuttleHit`.
    - (f) jumpSmash với thể lực 10: shot thành `halfSmash`.
  - `Swings.test.ts`:
    - `swingPose` là hàm thuần;
    - `reach` vượt giới hạn bị kẹp: độ dời tâm mặt vợt đo được ≤ 0.35 + 1e-3 theo x;
    - lật `back` đổi dấu x của tâm mặt vợt.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3: Cài đặt.**
  - Đường vung chuẩn từng họ làm bằng spline Hermite C1 qua các dáng khóa, như bản bóng chuyền (đã ghi nhận: đường cong từng khúc làm tốc độ đầu vợt giật).
  - Pha lý tưởng phải trùng điểm có tốc độ đầu vợt cao nhất.
- [ ] **Step 4:** test PASS. Trong trình duyệt, với `__dev.dropShuttle` thả cầu cao trước mặt Kai:
  - vung đúng lúc thì cầu bay tới vòng ngắm;
  - vung sớm/muộn thì lệch đúng hướng;
  - đập nhảy hiện ≥ 150 km/h;
  - chụp màn hình các dáng vung ở pha 0.5 của từng họ.
- [ ] **Step 5:** commit `"add swing system with timing window, bounded reach, racket sweep and body hitbox"`

### Task 10: Luật tính điểm và trọng tài pha bóng (logic thuần)

**Files:**
- Create: `src/match/MatchRules.ts`, `src/match/RallyReferee.ts`
- Test: `tests/MatchRules.test.ts`, `tests/RallyReferee.test.ts`

**Interfaces:**
- Consumes: `inSingles`, `serviceBox`, `inBox`, `COURT` (Task 2); `config.shuttle.corkRadius`.
- Produces:
  - `class MatchRules`:
    - `constructor(pointsToWin: 21 | 11, firstServer: Side = 'near')`
    - Thuộc tính: `score: Record<Side, number>`, `server: Side`
    - `awardRally(winner: Side): void`: người thắng giao tiếp.
    - `serviceCourt(): 'right' | 'left'`: điểm của người giao chẵn thì right.
    - `receiverBox()`: gọi `serviceBox(other(server), serviceCourt())`.
    - `serverBox()`: ô giao của người giao, cùng `right/left`, bên sân mình, dải z giống ô nhận.
    - `winner(): Side | null`:
      - Ván 21: cần đạt ≥ 21 và hơn 2 điểm, hoặc chạm 30.
      - Ván 11: cần đạt ≥ 11 và hơn 2 điểm, hoặc chạm 15.
    - `intervalDue(): boolean`: true đúng một lần, khi một bên vừa chạm 11 (chỉ áp dụng cho ván 21).
  - Kiểu:
    - `type CallKind = 'in' | 'out' | 'net' | 'body' | 'serveFault' | 'outOfHall'`
    - `interface RallyResult { winner: Side; call: CallKind; pos?: Vector3 }`
  - `class RallyReferee`:
    - `beginRally(server: Side, box)`: nhớ đang ở cú giao đầu tiên.
    - `onHit(owner: Side)`: cú đánh đầu tiên sau giao thì bỏ trạng thái giao.
    - `onNet()`: ghi nhận cầu đã chạm lưới.
    - `judgeLanded(pos, lastHitter): RallyResult`
      - Đang là cú giao: rơi trong `box` (nới corkRadius) thì `call 'in'`, người giao thắng. Ngoài box thì `'serveFault'`, người nhận thắng. Rơi bên sân người giao thì `'serveFault'`.
      - Không phải cú giao: rơi bên sân `lastHitter` thì đối phương thắng; `call = 'net'` nếu cầu đã chạm lưới trong lượt này, không thì `'out'`. Rơi bên sân kia: trong `inSingles(…, corkRadius)` thì `'in'` và `lastHitter` thắng; ngoài thì `'out'` và đối phương thắng.
    - `judgeBody(owner): RallyResult`: `'body'`, đối phương của `owner` thắng.
    - `judgeOutOfHall(lastHitter)`: `'outOfHall'`, đối phương thắng.
    - `judgeServeMiss(server)`: `'serveFault'`, người nhận thắng.
- [ ] **Step 1: Viết test**
  - `MatchRules.test.ts`:
    - 0–0 thì near giao từ right, `receiverBox` = `{minX:-2.59,maxX:0,minZ:-6.70,maxZ:-1.98}`.
    - Near thắng thành 1–0 thì giao từ left.
    - Far thắng thì `server = 'far'`.
    - 21–19 có `winner`; 20–20 thành 21–20 thì chưa có; 22–20 thì có.
    - 29–29 thành 30–29 thì có.
    - Ván 11: 11–9 thắng; 14–14 thành 15–14 thắng.
    - `intervalDue` true đúng một lần khi đạt 11–x.
  - `RallyReferee.test.ts`:
    - Giao rơi đúng mép ô (x = −2.59 − 0.012) là in. Rơi ở x = −2.62 là serveFault.
    - Cầu chạm lưới rồi rơi bên người đánh là `'net'`.
    - Cú thường rơi ngoài là `'out'`, đối phương thắng.
    - Chạm thân far thì near thắng.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt.
- [ ] **Step 4:** test PASS.
- [ ] **Step 5:** commit `"add singles scoring, service courts and rally referee"`

### Task 11: Giao cầu

**Files:**
- Create: `src/shots/ServeSystem.ts`
- Modify: `src/player/poses/Swings.ts` (họ `'serve'`)
- Test: `tests/ServeSystem.test.ts`

**Interfaces:**
- Consumes: `SwingSystem` (dùng chung cơ chế vùng chạm qua `family = 'serve'`), `ShuttleController.hold/release`, `MatchRules.serverBox/receiverBox`, `computeOutcome` với `shot` là `serveLong` hoặc `serveShort`.
- Produces:
  - `class ServeSystem`:
    - `constructor(server: PlayerController, swing: SwingSystem, shuttle: ShuttleController, events)`
    - `state: 'holding' | 'tossed' | 'swinging' | 'done'`
    - `kind: 'long' | 'short' | null`
    - `update(dt, intent): 'none' | 'served' | 'miss' | 'reserve'`
  - Luồng:
    1. `holding`: cầu nằm trong tay trái ở y = `tossHandY`.
    2. `powerPressed` (giao dài) hoặc chuột phải được nhấn, tức `softPressed` (giao ngắn), thì tung cầu lên với `vy` để đạt đỉnh `tossApexY`; sang `tossed`.
    3. Nhả nút (`powerReleased`, hoặc chuột phải nhả) thì bắt đầu vung họ `serve`. Thời điểm lý tưởng là khi cầu rơi qua `idealContactY` = 0.9.
    4. Trúng thì `'served'`.
    5. Vung mà không trúng thì `'miss'`.
    6. Không vung, cầu chạm sàn thì `'reserve'`.
    7. `intent.cancel` khi đang `tossed` thì không vung; cầu rơi xuống dẫn tới `'reserve'` (Review Focus 1).
- [ ] **Step 1: Viết test**
  - Tung từ 0.85 lên đỉnh 1.3 ± 0.02.
  - Cầu rơi qua 0.9 vào khoảng 0.59 ± 0.03 s sau khi bấm.
  - Nhả nút 0.47 s sau khi bấm cho grade perfect, `vel` hướng về ô nhận.
  - Không nhả thì cầu chạm sàn cho `'reserve'`.
  - Nhả 0.05 s sau khi bấm (cầu còn đang lên, ngoài vùng chạm) cho `'miss'`.
  - `cancel` khi `tossed` cho `'reserve'`.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt và thêm dáng `serve` (vung thấp tay từ dưới lên, tay trái cầm cầu ngang hông).
- [ ] **Step 4:** test PASS.
- [ ] **Step 5:** commit `"add toss-and-release serve"`

### Task 12: Bot

**Files:**
- Create: `src/ai/Difficulty.ts`, `src/ai/BotPerception.ts`, `src/ai/BotBrain.ts`
- Test: `tests/BotPerception.test.ts`, `tests/BotBrain.test.ts`

**Interfaces:**
- Consumes: `PlayerIntent`, `simulateUntil`, `ShotType`, `config.bot`, `config.swing`, `COURT`, `inSingles`.
- Produces:
  - `difficultyParams(d: Difficulty): { reaction; speedMul; timingSigmaMs; scatterMul }`, đọc từ `config.bot`.
  - `class BotPerception`:
    - `constructor(params, rng)`
    - `onShuttleHit(state: ShuttleState, t: number)`: bắt đầu đếm phản xạ.
    - `update(dt, trueState: ShuttleState)`
    - `known(): ShuttleState | null`: null cho tới khi hết `reaction`. Sau đó trả trạng thái thật cộng nhiễu vận tốc. Nhiễu tỷ lệ với khoảng cách tới bot: 6% tốc độ ở 10 m, về 0 ở 1 m.
  - `interface BotView { self: PlayerController; opponentPos: Vector3; shuttle: ShuttleState | null; shuttleInPlay: boolean; lastHitter: Side | null; serving: boolean; serveKind?: 'long' | 'short' }`.
  - `class BotBrain`:
    - `constructor(d: Difficulty, rng)`
    - `think(dt, view: BotView, perception: BotPerception): PlayerIntent`
    - `debug: { intercept?: Vector3; plannedShot?: ShotType; target?: Vector3 }` cho F3.
  - Hành vi `think`:
    1. **Đón cầu:** từ `known()`, mô phỏng tìm các điểm cầu đi qua bên sân bot. Chọn điểm đầu tiên mà bot tới kịp với `walkSpeed × speedMul` (được chạy nhanh khi thiếu thời gian và đủ thể lực, lunge khi còn dưới 1.6 m và dưới 0.25 s), ưu tiên cầu ở độ cao 1.3–2.6 m (đập/phông được). Điểm đứng = điểm chạm − độ lệch tay vợt.
    2. **Bấm nút:** kế hoạch là bấm sao cho chạm lý tưởng tại thời điểm cầu tới, cộng nhiễu `N(0, timingSigmaMs)`. Nhảy nếu điểm chạm > 2.0 m và đang định đập nhảy (thời điểm nhảy để đỉnh trùng lúc chạm).
    3. **Chọn cú** theo trọng số (spec 6.9):
       - cao và `|z| < 4.5`: jumpSmash 0.6, drop 0.2, clear 0.2;
       - cao và sâu: clear 0.5, drop 0.35, halfSmash 0.15;
       - mid: drive 0.6, block 0.4;
       - low: lift 0.55, netShot 0.45 (nếu gần lưới).

       Đặt `backHeld` và chọn nút để `selectShot` ra đúng cú.
    4. **Chọn đích:** trong 6 điểm (2 góc lưới, 2 góc cuối, 2 giữa biên) của sân người chơi, lấy điểm xa `opponentPos` nhất, cộng tản `0.4 × scatterMul`.
    5. **Hướng mặt:** `facingYaw` nhìn từ bot về đích.
    6. Sau cú đánh, đi về `(0, 0, −baseZ)`.
    7. **Khi giao:** Khó giao ngắn 80%, Dễ giao dài 80%, Vừa 50/50. Đợi `U(botDelayMin, botDelayMax)` rồi nhấn và nhả theo thời điểm lý tưởng (có nhiễu σ).
- [ ] **Step 1: Viết test**
  - `BotPerception`: `known()` null trong 0.20 s đầu (normal), có giá trị sau 0.21 s; nhiễu = 0 khi cầu cách 1 m.
  - `BotBrain`:
    - Cầu phông cao về giữa sân bot: điểm đón nằm trên quỹ đạo mô phỏng (sai lệch dưới 0.1 m), `intent` hướng di chuyển về đó.
    - Bot không bao giờ đặt điểm đứng bên sân người chơi.
    - Hard, rng cố định: 200 lần lấy mẫu sai lệch thời điểm có độ lệch chuẩn 22 ± 4 ms.
    - Đích chọn nằm trong sân đơn người chơi, xa `opponentPos`.
    - Giao Khó với rng cố định 0.1 là `short`.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt.
- [ ] **Step 4:** test PASS.
- [ ] **Step 5:** commit `"add bot perception, interception, shot and target choice with difficulty levels"`

### Task 13: Luồng trận đấu và nối toàn bộ game

**Files:**
- Create: `src/match/MatchFlow.ts`
- Modify: `src/game/Game.ts` (hoàn thiện), `src/game/DevHooks.ts` (thêm `setScore(near, far)`, `autoplayer(on)`: cho Kai dùng `BotBrain` mức normal)
- Test: `tests/MatchFlow.test.ts`

**Interfaces:**
- Consumes: Task 3, 6, 9–12.
- Produces:
  - `type FlowState = 'serving' | 'rally' | 'pointEnd' | 'interval' | 'gameOver'`.
  - `class MatchFlow`:
    - `constructor(rules: MatchRules, referee: RallyReferee, events)`
    - Thuộc tính: `state`, `paused: boolean`, `lastResult: RallyResult | null`, `stats: MatchStats`
    - `update(dt): void`: không làm gì khi `paused` (Review Focus 4).
    - `onServeOutcome(o)`, `onLanded(pos, lastHitter)`, `onBody(owner)`, `onOutOfHall()`, `onHit(owner, shot, speed, grade, errorMs)`
    - `requestTimeScale(): number`: 0.3 trong 0.35 s đầu của `pointEnd`, 1 ở các trạng thái khác.
  - `interface MatchStats { fastestSmashKmh: number; winners: Record<Side, number>; errors: Record<Side, number>; avgTimingMs: number; longestRally: number }`.
    - `winners`: cú cuối của người thắng rơi `'in'`.
    - `errors`: các lỗi `'out'`, `'net'`, `'serveFault'`, `'outOfHall'` của người thua.
  - Luồng:
    - `serving`: đặt hai người vào ô (`restrictTo`). Người giao cầm cầu.
    - Giao thành công thì sang `rally`: bỏ `restrictTo` cho người giao; người nhận được tự do khi cầu được đánh.
    - Có `RallyResult` thì `awardRally` và sang `pointEnd`: phát `rallyEnded { result }`, hai nhân vật làm dáng `celebrate`/`sad`.
    - Sau `resetDelay` 2.0 s: nếu `intervalDue` thì sang `interval` 3 s (bấm phím bất kỳ để bỏ qua); có `winner` thì sang `gameOver` và phát `gameOver { winner, stats }`; còn lại quay về `serving`.
    - `'reserve'` thì đặt lại cầu vào tay, không đổi điểm.
  - Sự kiện thêm: `rallyEnded`, `gameOver`, `serveReady { server }`.
  - `Game`:
    - `constructor(mode: { kind: 'match'; difficulty: Difficulty; points: 21 | 11 } | { kind: 'training'; mode: TrainingMode })`
    - `dispose()`
    - `GameLoop.timeScale = min(flow.requestTimeScale(), hitStop)`
    - Hit-stop: `shuttleHit` có grade perfect thì `timeScale = 0` trong 0.05 s (đập/đập nhảy) hoặc 0.025 s (cú khác), tính theo thời gian thực.
- [ ] **Step 1: Viết test** (`MatchFlow` với rules/referee thật, sự kiện giả):
  - `serving` → `onServeOutcome('served')` → `rally` → `onLanded` trong sân far (lastHitter near) → `pointEnd`, điểm 1–0.
  - Sau 2.0 s thì về `serving`, người giao vẫn là near, ô left.
  - `paused = true` thì `update(5)` không đổi state hay đồng hồ.
  - `'reserve'` không đổi điểm.
  - 20–20 rồi hai điểm liên tiếp cho near thì `gameOver`, `stats.winners.near` tăng đúng.
  - Đạt 11 thì vào `interval`.
  - `requestTimeScale` là 0.3 ở đầu `pointEnd`, 1 sau 0.35 s.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt `MatchFlow`; hoàn thiện `Game` nối Kai (người) và Mai (bot) theo thứ tự tick ở Task 9. Esc đặt `flow.paused` và ngừng mô phỏng.
- [ ] **Step 4:** test PASS. Trong trình duyệt (DevHooks: `__dev.forceRun`, `__dev.autoplayer` cho Kai đánh qua lại):
  - xem đủ một pha giao → đánh qua lại → gọi điểm → đặt lại;
  - ép một ván tới 21 bằng `__dev.setScore(20, 19)` rồi thắng một điểm, phải thấy `gameOver`.
- [ ] **Step 5:** commit `"add match flow, rally end slow-mo, hit-stop and full match wiring"`

### Task 14: Chế độ tập

**Files:**
- Create: `src/training/Feeder.ts`, `src/training/TrainingManager.ts`, `src/training/TargetZones.ts` (phỏng theo volleyball), `src/training/TrainingStats.ts` (chép rồi sửa)
- Test: `tests/Feeder.test.ts`, `tests/TrainingManager.test.ts`, `tests/TrainingStats.test.ts`

**Interfaces:**
- Consumes: `solveByApex`, `solveBySpeed`, `ShuttleController.launch`, `config.training`, sự kiện `shuttleHit/shuttleLanded`.
- Produces:
  - `FEEDER_POS = (0, 1.2, −5.5)`.
  - `class Feeder`:
    - `constructor(shuttle, rng)`
    - `feed(kind: 'lift' | 'smash' | 'drive' | 'short', target: Vector3): void`, coi `hitter = 'far'`. Thông số từng kiểu:
      - lift: đỉnh 5.5
      - smash: 30 m/s từ (0, 2.6, −3)
      - drive: 20 m/s
      - short: đỉnh `netTopY + 0.25`, đích ≤ 1.2 m sau lưới
  - `class TrainingManager`:
    - `constructor(feeder, stats, zones, events)`
    - `setMode(m: TrainingMode)`
    - `update(dt, playerPos)`: tự bắn theo `feedInterval` khi `autoFeed`; phím T bắn một quả, R đặt lại, B bật/tắt tự bắn, 1–5 chọn chế độ.
    - Theo chế độ:
      - smash: lift tới điểm ngẫu nhiên trong `z ∈ [3.5, 6.0]`, `|x| ≤ 2.2`;
      - defense: smash/drive vào quanh vị trí người chơi ±1.2 m;
      - net: short;
      - serve: Kai cầm cầu, dùng `ServeSystem`, mục tiêu là 2 góc của ô nhận;
      - free: chỉ bắn khi bấm T.
  - `TargetZones`: các vùng tròn bán kính 0.7 ở góc cuối, góc lưới, giữa biên của sân far. `hitTest(pos): number | null`.
  - `TrainingStats.snapshot(): { hits, misses, fastestSmashKmh, avgTimingMs, targetHits }`.
- [ ] **Step 1: Viết test**
  - `Feeder.feed('lift', (1, 0, 5))` rơi trong 0.3 m quanh đích.
  - `feed('short', ...)` rơi trong `z ∈ (0, 1.2]` bên near.
  - Chế độ smash: 50 đích ngẫu nhiên đều nằm trong vùng quy định.
  - `TrainingStats`: 3 cú trúng có `errorMs` 10, −20, 30 thì `avgTimingMs = 20` (trung bình trị tuyệt đối); `fastestSmashKmh` chỉ tính từ jumpSmash/halfSmash.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt. Máy bắn cầu dựng bằng vài khối toon (chân đế, ống bắn) đặt tại `FEEDER_POS`. Trong chế độ tập, ẩn Mai và luôn bật dấu điểm rơi.
- [ ] **Step 4:** test PASS. Trong trình duyệt, thử 5 chế độ, mỗi chế độ chụp một ảnh.
- [ ] **Step 5:** commit `"add training feeder, five modes, target zones and stats"`

### Task 15: Giao diện và chỉ báo quả cầu

**Files:**
- Create: `src/ui/MainMenu.ts`, `src/ui/HUD.ts` (viết lại), `src/ui/PauseMenu.ts` (chép rồi sửa), `src/ui/SettingsMenu.ts`, `src/ui/ControlsScreen.ts`, `src/ui/ResultScreen.ts`, `src/ui/style.css`, `src/fx/ShuttleIndicator.ts`, `src/fx/ImpactMarker.ts` (chép, dùng làm dấu điểm rơi và dấu dự đoán)
- Test: `tests/HUD.test.ts`, `tests/ShuttleIndicator.test.ts`

**Interfaces:**
- Consumes: sự kiện `shuttleHit`, `rallyEnded`, `gameOver`, `serveReady`, `swingMissed`; `MatchRules.score/server`; `Stamina`; `TrainingStats`; `predictLanding`.
- Produces:
  - `formatGrade(grade, errorMs): string`:
    - perfect: "HOÀN HẢO"
    - good: "TỐT"
    - poor với e < 0: "SỚM {|e|}ms"
    - poor với e > 0: "MUỘN {e}ms"
    - Trượt dùng `formatMiss()`, trả "TRƯỢT".
  - `formatCall(call: CallKind): string`: in → "TRONG!", out → "NGOÀI", net → "CHẠM LƯỚI", body → "CHẠM NGƯỜI", serveFault → "GIAO HỎNG", outOfHall → "NGOÀI".
  - `formatSpeed(mps): string`: "{round(mps × 3.6)} km/h".
  - `offscreenArrow(ndc: Vector3, behind: boolean): { visible: boolean; x: number; y: number; angle: number }`: điểm trong khung `[−1,1]²` và không ở sau camera thì `visible = false`. Ngoài ra kẹp lên viền 0.92 theo hướng từ tâm; điểm ở sau camera thì lật hướng.
  - Màn hình:
    - `MainMenu`: các nút "Đấu với máy" (chọn Dễ/Vừa/Khó, 21/11 điểm), "Tập luyện" (5 chế độ), "Cài đặt", "Điều khiển".
    - `HUD`: tỷ số "KAI 12 ● : 9 MAI" (chấm đặt cạnh người giao), thanh thể lực nhấp nháy khi `flashT > 0`, chữ hạng + tốc độ cạnh nhân vật, chữ gọi lỗi lớn giữa màn hình, tâm ngắm, "Nghỉ giữa ván". Trong chế độ tập thì thay tỷ số bằng bảng số liệu.
    - `ResultScreen`: tỷ số, cú đập nhanh nhất, cú thắng trực tiếp, lỗi tự đánh hỏng, sai lệch trung bình; nút "Đấu lại" và "Về menu".
    - `SettingsMenu`: độ nhạy, đảo trục dọc, âm lượng, hiện điểm rơi dự đoán. Lưu vào `localStorage` khóa `badminton.settings`.
    - `ControlsScreen`: bảng phím trong spec 6.11.
  - `ShuttleIndicator`:
    - bóng đổ tròn dưới cầu;
    - vòng vàng #ffd23f viền xanh dương #2b6cff quanh cầu khi cầu cách camera trên 8 m;
    - mũi tên ở mép màn hình;
    - dấu dự đoán (vòng nét đứt) bật theo cài đặt. Mặc định bật ở độ khó Dễ và trong chế độ tập, tắt ở Vừa và Khó.
- [ ] **Step 1: Viết test**
  - `formatGrade('poor', −68)` = "SỚM 68ms"; `('poor', 74)` = "MUỘN 74ms"; `('good', 40)` = "TỐT".
  - `formatCall` đủ 6 trường hợp.
  - `formatSpeed(52)` = "187 km/h".
  - `offscreenArrow`:
    - (0.5, 0.2) không ở sau thì không hiện;
    - (3, 0) thì hiện ở x = 0.92, angle = 0;
    - (0.2, 0.1) ở sau camera thì hiện, hướng bị lật.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt. Phong cách: chữ đậm bo tròn, viền dày, màu tươi; không dùng bố cục hay màu của game tham khảo.
- [ ] **Step 4:** test PASS. Trong trình duyệt, đi qua menu chính → trận → Esc → cài đặt → về menu → tập luyện. Chụp màn hình HUD giữa trận và màn kết quả.
- [ ] **Step 5:** commit `"add Vietnamese menus, HUD, result screen and shuttle indicator"`

### Task 16: Âm thanh và hiệu ứng

**Files:**
- Create: `src/core/AudioManager.ts` (chép, thay bộ âm), `src/game/Feedback.ts` (viết lại theo sự kiện mới), `src/fx/ShuttleTrail.ts` (từ `BallTrail.ts`), `src/fx/RacketSwoosh.ts`, `src/fx/Particles.ts` (chép), `src/fx/CameraImpulse.ts` (chép rồi sửa), `src/player/SquealDetector.ts` (chép)
- Test: `tests/Feedback.test.ts`

**Interfaces:**
- Consumes: mọi sự kiện ở trên.
- Produces:
  - `AudioManager`, tổng hợp bằng code:
    - `racketHit(speed, perfect)`: tiếng "chát" (noise bandpass 2–4 kHz, độ to và cao độ theo tốc độ); perfect thì thêm "ting" (sine 1.8 kHz, 0.12 s).
    - `smashBoom(speed)`: trầm 90 Hz.
    - `softTap()`: tiếng "lụp".
    - `floorTap()`, `netRustle()`, `squeak(i)`, `whistle()`
    - `crowd('ooh' | 'cheer')`: noise lọc, có envelope.
  - `feedbackFor(e: GameEventMap['shuttleHit']): { sounds: string[]; hitStop: number; shake: number; trailColor: number }`: hàm thuần để test.
    - Đập/đập nhảy: thêm `smashBoom`, rung 0.25, vệt #ff7a2f.
    - Drop/netShot/block: `softTap`, vệt #e8ff4a.
    - Perfect: thêm "ting"; hit-stop 0.05 (đập) hoặc 0.025.
  - Đếm số cú trong pha bóng: trên 10 cú thì phát `crowd('ooh')` một lần. Có điểm thì `crowd('cheer')`.
  - `RacketSwoosh`: dải mờ theo `racketFace` trong vùng hoạt động.
  - Hạt bụi khi lunge, nhào, tiếp đất; tia sáng tại điểm chạm.
- [ ] **Step 1: Viết test**
  - `feedbackFor`:
    - jumpSmash perfect 52 m/s cho `sounds` chứa `'racketHit'`, `'smashBoom'`, `'ting'`, `hitStop = 0.05`, `shake > 0`;
    - drop good cho `'softTap'`, `hitStop = 0`.
  - Bộ đếm cú phát `ooh` đúng một lần ở cú thứ 11.
- [ ] **Step 2:** chạy, FAIL.
- [ ] **Step 3:** cài đặt. Âm thanh mở khóa ở cú click đầu tiên.
- [ ] **Step 4:** test PASS. Trong trình duyệt, đập nhảy hoàn hảo phải thấy khựng hình, rung camera và vệt cam (chụp màn hình).
- [ ] **Step 5:** commit `"add synthesized badminton audio, hit-stop, trails, swoosh and particles"`

### Task 17: Debug, tinh chỉnh, kiểm thử đầu-cuối, build, README

**Files:**
- Create: `src/ui/DebugPanel.ts`, `src/ui/TuningPanel.ts` (chép rồi sửa), `src/ui/HitboxDebugView.ts`, `README.md`
- Modify: `src/game/DevHooks.ts` (hoàn thiện danh sách bên dưới)
- Test: `tests/DebugPanel.test.ts`

**Interfaces:**
- Produces:
  - Lớp F3: FPS; trạng thái Kai (loco, swing, thể lực); khung dây vùng chạm vợt (cầu bán kính 0.20 tại mặt vợt) và capsule thân; quỹ đạo dự đoán; sai lệch cú cuối; `BotBrain.debug` (điểm đón, cú định đánh, đích).
  - `TuningPanel`: lil-gui cho các nhóm `shuttle`, `movement`, `jump`, `camera`, `swing`, `shots`, `bot`, `stamina`, ghi thẳng vào `config`.
  - `DevHooks` (chỉ khi `import.meta.env.DEV`), gắn vào `window.__dev`:
    - `forceRun(on)`, `dropShuttle(x,y,z,vx,vy,vz)`, `setScore(near, far)`, `setPose(x,z,yaw)`
    - `press(btn: 'power' | 'soft', holdS: number)`, `aimAt(x,z)`
    - `autoplayer(on)`: cho Kai dùng `BotBrain` mức normal
    - `state()`: trả `{ flow, score, server, shuttle, kai, mai }`
    - `events(sinceSeq)`
  - `formatDebug(d): string` (chép rồi sửa).
- [ ] **Step 1: Viết test.** `formatDebug` in đủ các dòng FPS, loco, swing, stamina, lastTiming, botPlan.
- [ ] **Step 2:** chạy, FAIL. Sau đó cài đặt, rồi chạy lại cho PASS.
- [ ] **Step 3: Kiểm thử đầu-cuối trong trình duyệt** (Playwright, cổng 5181). Ghi kết quả đo vào `docs/superpowers/plans/2026-12-19-badminton-v1.ledger.md`:
  - (a) Bật autoplayer với Mai mức Vừa, 3 phút: không lỗi console; ít nhất 15 pha bóng có trên 3 cú đánh; điểm số và người giao đổi đúng luật (đối chiếu `state()` sau mỗi `rallyEnded`).
  - (b) Đập nhảy hoàn hảo hiện ≥ 150 km/h và rơi trong sân far.
  - (c) Bỏ nhỏ muộn 80 ms từ thấp sát lưới: ít nhất một trong 5 lần đâm lưới, gọi "CHẠM LƯỚI".
  - (d) Phông ngắm ra ngoài: vòng đỏ, gọi "NGOÀI", điểm cho Mai.
  - (e) `setScore(20,19)` rồi thắng một điểm: màn hình kết quả hiện đủ số liệu; "Đấu lại" bắt đầu ván mới 0–0.
  - (f) Esc giữa pha bóng 5 s rồi tiếp tục: vị trí cầu không nhảy, bot không di chuyển trong lúc dừng.
  - (g) Đo FPS trung bình 30 s trong trận ở 1920×1080: ≥ 60. In `renderer.info.render.calls` dưới 300.
- [ ] **Step 4: Tinh chỉnh.** Chỉnh các thông số cảm giác bằng lil-gui cho tới khi (a)–(g) đạt và bot Dễ thua được trước autoplayer. Mỗi thay đổi so với spec ghi vào ledger: giá trị cũ → mới, lý do. Cập nhật mặc định trong `GameConfig.ts`.
- [ ] **Step 5: Build và tài liệu.**
  - Chạy `npm run build`: không lỗi kiểu, có `dist/`. Chạy `npm run preview` và mở thử.
  - `README.md` tiếng Việt gồm: cách chạy, bảng điều khiển, chế độ chơi, luật đã cài và chưa cài, đường dẫn script Blender (`../scripts/build_mai_chibi.py`, `../scripts/build_kai_chibi.py`), `npm run sync-models`.
- [ ] **Step 6:** `npx vitest run && npm run build`, mọi thứ PASS. Commit `"add debug overlay, tuning panel, dev hooks, end-to-end verification and README"`.

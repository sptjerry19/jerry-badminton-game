export type Difficulty = 'easy' | 'normal' | 'hard';
export type TrainingMode = 'smash' | 'defense' | 'net' | 'serve' | 'free';
export type GraphicsPreset = 'low' | 'medium' | 'high';

/** Mọi thông số gameplay. Hệ thống đọc trực tiếp mỗi tick; lil-gui ghi thẳng vào đây. */
export const config = {
  physics: { fixedDt: 1 / 120, maxFrameDt: 0.25 },
  camera: {
    fov: 72, sprintFovBoost: 5, distance: 3.4, minDistance: 2.2, maxDistance: 6, targetHeight: 1.15,
    /** Doubles: a player this close to the line of sight fades to `fadeOpacity`. */ fadeRadius: 0.55, fadeOpacity: 0.28,
    minHeight: 0.35, sensitivity: 0.0022, /** Độ nhạy mặc định, mốc để tính hệ số cho mọi cách ngắm. */ baseSensitivity: 0.0022, invertY: false, pitchMin: -1.1, pitchMax: 1.3, aimMaxDist: 22, aimNetMargin: 0.5, aimHeightPitchStep: 0.10,
    /** Góc nhìn từ trên cao, đứng yên: cao, lùi sau lưới, điểm nhìn trên sàn; halfWidthTan giữ bề ngang sân khi màn hình hẹp. ringScale: vòng ngắm to hơn vì nhìn từ xa.
     *  deep: nhân vật lùi từ `from` tới `to` mét sau lưới thì camera nghiêng dần xuống và mở rộng để không mất người. */
    high: { height: 7.6, back: 12.4, lookZ: 1.3, fov: 44, halfWidthTan: 0.36, ringScale: 1.35, deep: { from: 6.8, to: 9.2, lookZ: 3.2, fov: 57 } },
  },
  movement: {
    walkSpeed: 4.0, sprintSpeed: 5.8, groundAccel: 30, groundDecel: 36, airAccel: 5, turnSpeedDeg: 720, swingSpeedMul: 0.5,
    backLimit: 2.5, sideLimit: 1.5, netGap: 0.25,
  },
  jump: { gravity: 22, height: 1.1, startup: 0.06, inputBuffer: 0.12, coyoteTime: 0.07, landingTime: 0.1 },
  lunge: { distance: 1.6, duration: 0.22, recovery: 0.35, reachBonus: 0.35, bonusTime: 0.3 },
  dive: { distance: 2.6, duration: 0.35, getUpTime: 0.8, downShare: 0.45, reachBonus: 0.5 },
  stamina: { max: 100, sprintPerSec: 18, lunge: 15, dive: 35, smash: 12, jumpSmash: 25, regenPerSec: 8, regenDelay: 1.2 },
  shuttle: {
    terminalVelocity: 6.8, gravity: 9.81, radius: 0.034, corkRadius: 0.0125, netMeshDamping: 0.1, tapeRestitution: 0.25,
    tapeRestTime: 1.0, ceilingY: 12, flipTime: 0.06,
    tapeRestSpeed: 0.8, tapePushSpeed: 1.0, selfBodyGrace: 0.1, deadSpeedMul: 0.1,
  },
  swing: {
    powerDuration: 0.24, softDuration: 0.18, idealPhase: 0.5, activeStart: 0.15, activeEnd: 0.9, chargeTime: 0.35,
    inputBufferSeconds: 2, receiveLandingRadius: 0.96, receiveHorizontalScale: 3,
    bufferedPowerContactMaxY: 1.60, bufferedSoftContactMaxY: 1.48,
    airSmashContactMinY: 0.95, airSmashContactMaxY: 1.82,
    airSmashMinFootY: 0.08, airSmashMinWorldY: 1.72, airSmashTiredCharge: 0.32, airSmashEdgeLead: 0.045,
    hitRadius: 0.20, reachY: 0.30, reachX: 0.35, reachZ: 0.25, perfectMs: 25, goodMs: 55, biasRefMs: 80,
    zoneHigh: 1.25, zoneLow: 0.55, backhandSpeedMul: 0.85, backhandScatterMul: 1.2, netShotMaxDist: 2.5,
  },
  shots: {
    clearApex: 6.0, attackClearApex: 4.0, liftApex: 5.5, dropOverNet: 0.35, dropMaxDist: 4.5, fastDropRise: 0.1,
    netShotOverNet: 0.2, netShotMaxDist: 2.6, blockApex: 1.9, blockMaxDist: 4.0, driveSpeed: 24, halfSmashSpeed: 30,
    jumpSmashSpeed: 52, halfSmashMinDeg: -15, halfSmashMaxDeg: 8, jumpSmashMinDeg: -45, jumpSmashMaxDeg: -3,
    jumpSmashPlayerMaxDeg: -8, jumpSmashMinSpeedRatio: 0.70, jumpSmashNetMargin: 0.04, jumpSmashAimTolerance: 0.30,
    scatterPerfect: 0.15, scatterGood: 0.6, scatterPoor: 1.6, biasSide: 0.5, biasDepth: 0.4, biasApex: 0.25,
    highArcChargeRise: 0.55, lowArcChargeRise: 0.12,
    serveLongApex: 6.0, maxLaunchSpeed: 70, serveShortOverNet: 0.25,
  },
  serve: { targetInset: 0.35, tossHandY: 0.85, tossApexY: 1.3, idealContactY: 0.9, botDelayMin: 1.2, botDelayMax: 2.0 },
  match: {
    pointsToWin: 21 as 21 | 11, rallyEndSlowmo: 0.3, slowmoTime: 0.35, resetDelay: 2.0, intervalTime: 3.0,
    difficulty: 'normal' as Difficulty,
  },
  bot: {
    easy: { reaction: 0.235, speedMul: 0.90, timingSigmaMs: 60, scatterMul: 1.6, skills: { smash: 0.25, jumpSmash: 0, dive: 0, buildUp: 1 } },
    normal: { reaction: 0.20, speedMul: 0.96, timingSigmaMs: 38, scatterMul: 1.0, patience: 0.5, skills: { smash: 0.3, jumpSmash: 0.5, dive: 0.35, buildUp: 1 } },
    hard: { reaction: 0.065, speedMul: 1.0, timingSigmaMs: 22, scatterMul: 0.6, skills: { smash: 0.2, jumpSmash: 0.6, dive: 0.9, buildUp: 0 } },
    /**
     * `skills` là xác suất chọn kỹ năng cho mỗi quả cầu tới, khi vị trí và thể lực cho phép. Bot dùng đúng cú E và Q của người chơi.
     * buildUp: số cú phải đánh trong pha trước khi được đập.
     * patience: xác suất một pha đánh đơn phải dựng thêm một cú nữa rồi mới đập hoặc ép góc, để không phải pha nào cũng tấn công
     * ở cùng một cú. Đo bằng scripts/measure-rallies.mjs. Các mức bot online (server/botLevels.ts) không dùng.
     * contactDelay: giây chờ cầu rơi hẳn vào vùng đập, để không trượt ở mép trên.
     * attack: đập. Độ cao chạm cầu, độ sâu cho phép và ô nhắm, tính bằng mét từ sàn, từ lưới và từ giữa sân.
     */
    attack: { airContactY: 2.75, groundContactY: 1.85, heightBand: 0.2, minDepth: 0.9, maxDepth: 5.4, maxLeadSeconds: 2.2,
      settleSeconds: 0.05, contactDelay: 0.017, standSlack: 0.12, circleMargin: 0.08, pressRadius: 0.4, pressSeconds: 0.9,
      lateralMin: 1.3, lateralMax: 2.2, depthMin: 3.4, depthMax: 5.4 },
    /** rescue: lao cứu cầu khi không còn chạy kịp. minRun tránh lao vào quả ngay dưới chân. */
    rescue: { latestSeconds: 0.36, armReach: 1.1, minRun: 0.6, lineMargin: 0.02, returnDepth: 5.2 },
    baseZ: 3.0,
    rallyAssist: {baseTargetZ:3.6,minContactY:.33,maxContactY:1.65,maxPlanSeconds:2.5,windupMoveReserve:.10,arrivalSlack:.15,settledTimingSigmaMs:18,coarseReaction:.083,
      targetLateralTrack:.35,targetDepthTrack:.25,targetLateralMax:.95,targetDepthWindow:.6,
      // Bot Vừa: một cú dựng cầu, sau đó ép góc trống. Đo bằng scripts/measure-rallies.mjs (A02).
      pressure:{afterStrokes:1,minLeadSeconds:.21,lateralMin:1.4,lateralMax:2.0,driveShare:.9,driveDepth:4.6,shortDepth:1.2}},
    // Đội hình đôi (E03): mét tính từ lưới và từ giữa sân; rethink là giây giữa hai lần xét lại người đón.
    // readyDelay: giây trừ hao phản xạ khi chọn người đón. roleBand: cầu sâu quanh frontDepth chừng này mét thì chưa đổi vai trước/sau.
    doubles: {frontZ:1.9,backZ:4.7,netCallZ:1.2,sidesX:1.45,sidesZ:3.7,frontDepth:3.2,followX:.3,
      clearance:1.4,switchMargin:.5,rethink:.05,readyDelay:.3,roleBand:.5},
  },
  /** Tay cầm (C08). Cần và cò tính từ 0 tới 1; aimSpeed là mét/giây khi đẩy hết cần ở độ nhạy mặc định. */
  gamepad: {
    deadZone: 0.18, outerZone: 0.95, /** Cần lệch quá mức này mới coi là đang dùng tay cầm. */ wakeZone: 0.5,
    triggerPress: 0.5, triggerRelease: 0.35, /** Kéo cần trái xuống quá mức này là giữ S. */ backStick: 0.35,
    aimSpeed: { x: 8, z: 9 }, aimCurve: 1.6,
    /** Trong menu: lặp lại khi giữ hướng (ms), số nấc đi hết một thanh trượt, px/giây khi cuộn bằng cần phải. */
    repeatDelayMs: 380, repeatMs: 110, sliderSteps: 20, scrollSpeed: 1100, noteMs: 3500,
  },
  /** Hỗ trợ di chuyển (C09, C10): mét, giây. Cân bằng đo bằng scripts/measure-assist.mjs. */
  assist: {
    /** Giây từ lúc đối thủ chạm cầu tới lúc bắt đầu chạy; ngắn hơn thì chế độ này thắng cả bot Khó. */
    reaction: 0.25,
    baseZ: 3.0, stopRadius: 0.06, slowRadius: 0.2, /** Cầu rơi ngoài biên quá mức này thì không đuổi. */ outMargin: 0.3,
    /** Chỗ đứng: từ điểm rơi kéo về phía cầu ở độ cao contactY, tối đa maxShift, rồi lệch để cầu qua bên cầm vợt. */
    contactY: 1.1, maxShift: 0.7, standX: 0.35, standZ: 0.25,
    /** Lệnh ra trước khi đối thủ chạm cầu còn được giữ bấy nhiêu giây. */ earlySeconds: 0.5,
    aimX: 1.6, dropZ: 1.2, clearZ: 5.6, serveShortZ: 2.6, serveLongZ: 6.0,
    /** Độ dài và tốc độ vuốt (mỗi giây) tính theo cạnh ngắn màn hình. strong là giá trị thử, chốt ở C10-05. */
    swipe: { straight: .15, minLength: 0.08, strong: 2.2, sampleMs: 80, edgePx: 24 },
    /** Camera màn hình dọc: cao, lùi sau lưới, điểm nhìn; halfWidthTan giữ bề ngang sân khi màn hình hẹp hơn. */
    portrait: { maxAspect: 0.75, height: 11.3, back: 12.4, lookY: 1, lookZ: 3, fov: 51, halfWidthTan: 0.2204 },
  },
  training: { mode: 'smash' as TrainingMode, autoFeed: true, feedInterval: 3.0, assist: true },
  /** Hồ sơ chọn preset và fps; fps chỉ giới hạn số khung vẽ, mô phỏng luôn chạy theo physics.fixedDt. */
  graphics: {
    preset: 'high' as GraphicsPreset, fps: 60 as 30 | 60,
    presets: {
      low: { pixelRatio: 1, shadows: false, spectators: false },
      medium: { pixelRatio: 1.5, shadows: true, spectators: false },
      high: { pixelRatio: 2, shadows: true, spectators: true },
    } satisfies Record<GraphicsPreset, unknown>,
  },
  /** Bài 9–12 của Học viện (C06): sáu góc và bạn tập của bài chiến thuật. */
  academy: {
    routeSeconds: 6, cornerX: 2.0, cornerRadius: 0.5, centreRadius: 0.6,
    /** Bot đứng cách lưới không quá mức này thì coi là đã bị kéo lên. */
    frontDepth: 2.5,
    /** Phần tốc độ còn lại của bot khi lùi, để sân sau còn trống. */
    rivalRetreat: 0.1,
    /** Cầu không bao giờ tới gần hơn mức này (ở dưới tầm với) thì báo ngoài tầm, không phải bỏ cầu. */
    standingReach: 1.1, reachHeight: 2.6,
    /** Vùng đích sáng trên sân: nền, viền (mét; rimShare là phần bán kính của vòng tròn) và bốn cột, để nhìn rõ từ cuối sân bên kia. */
    zone: { color: 0x35e4ff, floorOpacity: 0.6, edgeOpacity: 1, edgeWidth: 0.14, rimShare: 0.16, postWidth: 0.12, postHeight: 0.9 },
  },
  fx: {
    hitStopPerfectSmash: 0.05, hitStopPerfect: 0.025, showLanding: true,
    /** Ba công tắc trong Cài đặt. Chỉ quyết định vẽ hay không; mô phỏng và nhịp dừng khi đánh không đọc chúng. */
    trail: true, smash: true, celebration: true,
    /** Vệt cầu mua trong cửa hàng: bề rộng (mét) và độ đậm ở đầu dải. */
    ribbon: { width: 0.11, opacity: 0.95 },
    /** Pháo giấy trên đầu người thắng pha: mét, mét/giây, giây. */
    confetti: { count: 36, height: 1.5, spread: 1.1, rise: 2.6, fall: 4.2, life: 1.5, colors: [0xffd23f, 0xff5a7a, 0x35bfff, 0x5be08a, 0xffffff] },
  },
  /** Sảnh: máy quay, nhân vật và menu có chuyển động hay không. */
  menu: { motion: true },
  character: { scale: 1.4, racketScale: 1.25 },
};

export type GameConfig = typeof config;

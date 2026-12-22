export type Difficulty = 'easy' | 'normal' | 'hard';
export type TrainingMode = 'smash' | 'defense' | 'net' | 'serve' | 'free';

/** Mọi thông số gameplay. Hệ thống đọc trực tiếp mỗi tick; lil-gui ghi thẳng vào đây. */
export const config = {
  physics: { fixedDt: 1 / 120, maxFrameDt: 0.25 },
  camera: {
    fov: 72, sprintFovBoost: 5, distance: 3.4, minDistance: 2.2, maxDistance: 6, targetHeight: 1.15,
    minHeight: 0.35, sensitivity: 0.0022, invertY: false, pitchMin: -1.1, pitchMax: 1.3, aimMaxDist: 22, aimNetMargin: 0.5, aimHeightPitchStep: 0.10,
  },
  movement: {
    walkSpeed: 4.0, sprintSpeed: 5.8, groundAccel: 30, groundDecel: 36, airAccel: 5, turnSpeedDeg: 720, swingSpeedMul: 0.5,
    backLimit: 2.5, sideLimit: 1.5, netGap: 0.25,
  },
  jump: { gravity: 22, height: 1.1, startup: 0.06, inputBuffer: 0.12, coyoteTime: 0.07, landingTime: 0.1 },
  lunge: { distance: 1.6, duration: 0.22, recovery: 0.35, reachBonus: 0.35, bonusTime: 0.3 },
  dive: { distance: 2.6, duration: 0.35, getUpTime: 0.8, downShare: 0.7, reachBonus: 0.5 },
  stamina: { max: 100, sprintPerSec: 18, lunge: 15, dive: 35, jumpSmash: 25, regenPerSec: 22, regenDelay: 0.6 },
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
    easy: { reaction: 0.235, speedMul: 0.90, timingSigmaMs: 60, scatterMul: 1.6 },
    normal: { reaction: 0.20, speedMul: 0.96, timingSigmaMs: 38, scatterMul: 1.0 },
    hard: { reaction: 0.065, speedMul: 1.0, timingSigmaMs: 22, scatterMul: 0.6 },
    baseZ: 3.0,
    rallyAssist: {baseTargetZ:3.6,minContactY:.33,maxContactY:1.65,maxPlanSeconds:2.5,windupMoveReserve:.10,arrivalSlack:.15,settledTimingSigmaMs:18,coarseReaction:.083,
      targetLateralTrack:.35,targetDepthTrack:.25,targetLateralMax:.95,targetDepthWindow:.6},
  },
  training: { mode: 'smash' as TrainingMode, autoFeed: true, feedInterval: 3.0 },
  fx: { hitStopPerfectSmash: 0.05, hitStopPerfect: 0.025, showLanding: true },
  character: { scale: 1.4, racketScale: 1.25 },
};

export type GameConfig = typeof config;

import { config } from '../game/GameConfig';
import type { Grade, ShotType } from '../game/types';

export type Button = 'power' | 'soft';
export type HeightZone = 'high' | 'mid' | 'low';

/** Classify the predicted height of the cork. */
export function heightZone(y: number): HeightZone {
  return y >= config.swing.zoneHigh ? 'high' : y < config.swing.zoneLow ? 'low' : 'mid';
}

/** Pick the stroke from the mouse button. Height and aim only vary its finish. */
export function selectShot(button: Button, zone: HeightZone, airborne: boolean, backHeld: boolean, distToNet: number,
  targetDepth = Infinity, lateralAim = 0, backhand = false): ShotType {
  if (button === 'soft') {
    if (backHeld || zone === 'low') return 'lift';
    return backhand && zone === 'mid' ? 'drive' : 'block';
  }
  const short = targetDepth <= config.swing.netShotMaxDist;
  if (zone === 'high') {
    if (backHeld) return airborne ? 'attackClear' : 'clear';
    if (short) return lateralAim >= 1 ? 'fastDrop' : 'drop';
    return airborne ? 'jumpSmash' : 'halfSmash';
  }
  if (distToNet <= config.swing.netShotMaxDist && (short || zone === 'low')) return 'netShot';
  return 'drive';
}

/** BotBrain plans its own shot and encodes it using the legacy intent combinations. */
export function selectBotShot(button: Button, zone: HeightZone, airborne: boolean, backHeld: boolean, distToNet: number): ShotType {
  if (zone === 'high') {
    if (button === 'soft') return airborne ? 'fastDrop' : 'drop';
    return airborne ? (backHeld ? 'attackClear' : 'jumpSmash') : (backHeld ? 'clear' : 'halfSmash');
  }
  if (zone === 'mid') return button === 'soft' ? 'block' : backHeld ? 'lift' : 'drive';
  return button === 'power' ? 'lift' : distToNet <= config.swing.netShotMaxDist ? 'netShot' : 'block';
}

/** Grade contact timing by absolute millisecond error, including both limits. */
export function gradeTiming(errorMs: number): Grade {
  const e = Math.abs(errorMs);
  return e <= config.swing.perfectMs ? 'perfect' : e <= config.swing.goodMs ? 'good' : 'poor';
}

import { config } from '../game/GameConfig';
import type { Side } from '../game/types';
import type { ReplayAngle } from '../replay/replayAngles';

/**
 * Fixed camera for an upright screen (C10): high behind the own baseline, so that the whole singles court fits.
 * Null when the screen is too wide for it and the camera follows the player as usual.
 */
export function portraitView(aspect: number, side: Side): Omit<ReplayAngle, 'label'> | null {
  const p = config.assist.portrait, m = side === 'near' ? 1 : -1;
  if (aspect > p.maxAspect) return null;
  // The field of view is vertical: a narrower screen needs a taller one to keep both sidelines.
  const fov = Math.max(p.fov, 2 * Math.atan(p.halfWidthTan / aspect) * 180 / Math.PI);
  return { from: [0, p.height, m * p.back], at: [0, p.lookY, m * p.lookZ], up: [0, 1, 0], fov };
}

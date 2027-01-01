import { clamp, lerp } from '../core/math';
import { config } from '../game/GameConfig';
import type { Side } from '../game/types';
import type { ReplayAngle } from '../replay/replayAngles';

/**
 * Fixed camera high behind the own baseline with the whole court in the picture, for running and aiming by hand.
 * `depth` is how far from the net the player stands: only well behind the baseline does it tilt the camera to keep them in view.
 * Design: docs/superpowers/specs/2027-01-01-high-camera-design.md
 */
export function highView(aspect: number, side: Side, depth = 0): Omit<ReplayAngle, 'label'> {
  const c = config.camera.high, m = side === 'near' ? 1 : -1;
  const d = c.deep, u = clamp((depth - d.from) / (d.to - d.from), 0, 1), deep = u * u * (3 - 2 * u);
  // The field of view is vertical: a narrower screen needs a taller one to keep both sidelines.
  const fov = Math.max(lerp(c.fov, d.fov, deep), 2 * Math.atan(c.halfWidthTan / aspect) * 180 / Math.PI);
  return { from: [0, c.height, m * c.back], at: [0, 0, m * lerp(c.lookZ, d.lookZ, deep)], up: [0, 1, 0], fov };
}

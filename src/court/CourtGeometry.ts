import type { Side } from '../game/types';

/** BWF court dimensions (metres). Net at z = 0, near side z > 0, far side z < 0. */
export const COURT = {
  halfLength: 6.70,
  singlesHalfWidth: 2.59,
  doublesHalfWidth: 3.05,
  shortService: 1.98,
  doublesLongService: 5.94,
  lineWidth: 0.04,
  netHeightCenter: 1.524,
  netHeightPost: 1.55,
  tapeHeight: 0.075,
  postX: 3.05,
} as const;

export const HALL = { minX: -9, maxX: 9, minZ: -13, maxZ: 13, ceilingY: 12 } as const;

export interface Box { minX: number; maxX: number; minZ: number; maxZ: number }

/** Net top height at lateral position x (linear: centre 1.524 → post 1.55). */
export function netTopY(x: number): number {
  const t = Math.min(1, Math.abs(x) / COURT.postX);
  return COURT.netHeightCenter + (COURT.netHeightPost - COURT.netHeightCenter) * t;
}

/** Point lies inside `side`'s singles half-court; the boundary is widened by `margin`. */
export function inSingles(x: number, z: number, side: Side, margin = 0): boolean {
  return inHalf(x, z, side, COURT.singlesHalfWidth, margin);
}

/** Point lies inside `side`'s doubles half-court during a rally, up to the back boundary line. */
export function inDoubles(x: number, z: number, side: Side, margin = 0): boolean {
  return inHalf(x, z, side, COURT.doublesHalfWidth, margin);
}

function inHalf(x: number, z: number, side: Side, halfWidth: number, margin: number): boolean {
  const zs = side === 'near' ? z : -z;
  return Math.abs(x) <= halfWidth + margin
    && zs >= -margin && zs <= COURT.halfLength + margin;
}

/** Singles receiving box. "Right" is +x for near, −x for far. */
export function serviceBox(receiverSide: Side, court: 'right' | 'left'): Box {
  return serviceArea(receiverSide, court, COURT.singlesHalfWidth, COURT.halfLength);
}

/** Doubles receiving box: wider than singles, but ends at the doubles long service line. */
export function doublesServiceBox(receiverSide: Side, court: 'right' | 'left'): Box {
  return serviceArea(receiverSide, court, COURT.doublesHalfWidth, COURT.doublesLongService);
}

function serviceArea(receiverSide: Side, court: 'right' | 'left', w: number, longLine: number): Box {
  const positiveX = (receiverSide === 'near') === (court === 'right');
  const minX = positiveX ? 0 : -w;
  const maxX = positiveX ? w : 0;
  return receiverSide === 'near'
    ? { minX, maxX, minZ: COURT.shortService, maxZ: longLine }
    : { minX, maxX, minZ: -longLine, maxZ: -COURT.shortService };
}

export function inBox(x: number, z: number, box: Box, margin = 0): boolean {
  return x >= box.minX - margin && x <= box.maxX + margin
    && z >= box.minZ - margin && z <= box.maxZ + margin;
}

/** z-extent [min,max] of the painted short service line on side `sign` (+1 near, -1 far). The line lies inside the service box. */
export function shortServiceLineSpan(sign: 1 | -1): [number, number] {
  const a = COURT.shortService, b = COURT.shortService + COURT.lineWidth;
  return sign > 0 ? [a, b] : [-b, -a];
}

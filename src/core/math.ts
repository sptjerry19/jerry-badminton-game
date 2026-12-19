export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Frame-rate independent exponential smoothing toward target. */
export const damp = (current: number, target: number, rate: number, dt: number): number =>
  lerp(current, target, 1 - Math.exp(-rate * dt));
export const wrapAngle = (a: number): number => {
  const twoPi = Math.PI * 2;
  a = (a + Math.PI) % twoPi;
  if (a < 0) a += twoPi;
  return a - Math.PI;
};
/** Move angle `a` toward `b` by at most `maxDelta` along the short arc. */
export const moveTowardsAngle = (a: number, b: number, maxDelta: number): number => {
  const d = wrapAngle(b - a);
  if (Math.abs(d) <= maxDelta) return wrapAngle(b);
  return wrapAngle(a + Math.sign(d) * maxDelta);
};

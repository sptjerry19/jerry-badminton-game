import { describe, expect, it } from 'vitest';
import { COURT, HALL, inBox, inSingles, netTopY, serviceBox, shortServiceLineSpan } from '../src/court/CourtGeometry';

describe('CourtGeometry', () => {
  it('constants follow BWF', () => {
    expect(COURT.halfLength).toBe(6.7);
    expect(HALL.ceilingY).toBe(12);
  });
  it('netTopY interpolates centre to post', () => {
    expect(netTopY(0)).toBeCloseTo(1.524, 6);
    expect(netTopY(3.05)).toBeCloseTo(1.55, 6);
    expect(netTopY(-3.05)).toBeCloseTo(1.55, 6);
    expect(netTopY(1.525)).toBeCloseTo(1.537, 6);
  });
  it('inSingles respects edges and margin', () => {
    expect(inSingles(2.59, -6.7, 'far')).toBe(true);
    expect(inSingles(2.6, -3, 'far')).toBe(false);
    expect(inSingles(2.6, -3, 'far', 0.0125)).toBe(true);
    expect(inSingles(0, 3, 'far')).toBe(false);
    expect(inSingles(0, 3, 'near')).toBe(true);
  });
  it('serviceBox for singles', () => {
    expect(serviceBox('far', 'right')).toEqual({ minX: -2.59, maxX: 0, minZ: -6.7, maxZ: -1.98 });
    expect(serviceBox('near', 'left')).toEqual({ minX: -2.59, maxX: 0, minZ: 1.98, maxZ: 6.7 });
    expect(serviceBox('near', 'right')).toEqual({ minX: 0, maxX: 2.59, minZ: 1.98, maxZ: 6.7 });
    expect(serviceBox('far', 'left')).toEqual({ minX: 0, maxX: 2.59, minZ: -6.7, maxZ: -1.98 });
  });
  it('inBox with margin', () => {
    const b = serviceBox('near', 'right');
    expect(inBox(1, 3, b)).toBe(true);
    expect(inBox(1, 1.9, b)).toBe(false);
    expect(inBox(1, 1.9, b, 0.1)).toBe(true);
  });
  it('short service line is painted inside the service box (line belongs to the box)', () => {
    const near = serviceBox('near', 'left'), far = serviceBox('far', 'left');
    const [n0, n1] = shortServiceLineSpan(1), [f0, f1] = shortServiceLineSpan(-1);
    expect(n0).toBeCloseTo(near.minZ, 9);
    expect(n1 - n0).toBeCloseTo(COURT.lineWidth, 9);
    expect(f1).toBeCloseTo(far.maxZ, 9);
    expect(f1 - f0).toBeCloseTo(COURT.lineWidth, 9);
    // a shuttle on the visible line counts as in
    expect(inBox(1, (n0 + n1) / 2, serviceBox('near', 'right'))).toBe(true);
    expect(inBox(1, (f0 + f1) / 2, serviceBox('far', 'left'))).toBe(true);
  });
});

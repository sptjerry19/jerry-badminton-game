import { describe, expect, it } from 'vitest';
import { crownShadows } from '../src/court/CourtTextures';
import { TREES, type LeafyCourt } from '../src/court/CourtView';
import { buildLighting } from '../src/court/Lighting';

describe('Bóng cây vẽ trên sân', () => {
  it.each(Object.keys(TREES) as LeafyCourt[])('%s: đổ ngược phía đèn thật của sân và dài theo hướng nắng', id => {
    const sun = buildLighting(id).sun.position, flat = Math.hypot(sun.x, sun.z);
    const shadows = crownShadows(TREES[id], [sun.x, sun.y, sun.z]);
    expect(shadows).toHaveLength(TREES[id].length);
    shadows.forEach((shadow, i) => {
      const dx = shadow.x - TREES[id][i]!.x, dz = shadow.z - TREES[id][i]!.z;
      expect((dx * sun.x + dz * sun.z) / Math.hypot(dx, dz) / flat).toBeCloseTo(-1);
      expect(Math.abs(Math.cos(shadow.turn) * sun.x + Math.sin(shadow.turn) * sun.z)).toBeCloseTo(flat);
    });
  });

  it('nắng càng thấp bóng càng dài, nắng thẳng đỉnh đầu thì bóng tròn', () => {
    const stretch = (height: number) => crownShadows([{ x: 0, z: 0 }], [3, height, 4])[0]!.stretch;
    expect(stretch(5)).toBeCloseTo(Math.SQRT2);
    expect(stretch(2)).toBeGreaterThan(stretch(5));
    expect(crownShadows([{ x: 0, z: 0 }], [0, 9, 0])[0]!.stretch).toBe(1);
  });
});

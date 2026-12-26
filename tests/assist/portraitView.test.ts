import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { portraitView } from '../../src/camera/portraitView';
import { COURT } from '../../src/court/CourtGeometry';
import { placeCamera } from '../../src/replay/replayAngles';

const PHONES = [[390, 844], [360, 640], [412, 915], [430, 932], [390, 664]] as const, SIDES = ['near', 'far'] as const;
function look(width: number, height: number, side: 'near' | 'far') {
  const camera = new PerspectiveCamera(60, width / height, .1, 100);
  placeCamera(camera, portraitView(width / height, side)!);
  camera.updateMatrixWorld();
  return { camera, at: (x: number, y: number, z: number) => new Vector3(x, y, z).project(camera) };
}

describe.each(PHONES)('C10-02 · màn hình dọc %sx%s', (w, h) => {
  it.each(SIDES)('thấy đủ sân từ phía %s', side => {
    const { at } = look(w, h, side);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const p = at(x * COURT.singlesHalfWidth, 0, z * COURT.halfLength);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(.97);
      expect(p.y).toBeGreaterThanOrEqual(-.75); expect(p.y).toBeLessThanOrEqual(.8);
    }
    expect(at(0, 6, 0).y).toBeLessThanOrEqual(.97);
  });

  it.each(SIDES)('phía %s: sân mình ở dưới, bên phải của mình ở bên phải', side => {
    const { at } = look(w, h, side), m = side === 'near' ? 1 : -1;
    expect(at(0, 0, 5 * m).y).toBeLessThan(at(0, 0, -5 * m).y);
    expect(at(2 * m, 0, 0).x).toBeGreaterThan(0);
  });
});

it('C10-02 · màn hình ngang và máy tính bảng gần vuông không dùng góc dọc', () => {
  for (const [w, h] of [[844, 390], [768, 1000]] as const) expect(portraitView(w / h, 'near')).toBeNull();
});

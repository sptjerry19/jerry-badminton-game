import kaiUrl from '../public/models/athlete.glb?url&inline';
import bonaUrl from '../public/models/roster/bona.glb?url&inline';
import jerryUrl from '../public/models/roster/jerry.glb?url&inline';
import maiUrl from '../public/models/roster/mai.glb?url&inline';
import so10Url from '../public/models/roster/so10.glb?url&inline';
import so9Url from '../public/models/roster/so9.glb?url&inline';
import pewpewUrl from '../public/models/roster/pewpew.glb?url&inline';
import xemesisUrl from '../public/models/roster/xemesis.glb?url&inline';
import gearSource from '../scripts/characters/human/looks.mjs?raw';
import { describe, expect, it } from 'vitest';
import { Mesh, type BufferGeometry, type Object3D } from 'three';
import { GLTFLoader } from '../src/core/GltfLoader';
import { gearPaints, repaint, type GearArea, type GearBase } from '../src/wardrobe/GearPaint';
import { defaultOutfit, wardrobeItems } from '../src/wardrobe/WardrobeCatalog';
import { WardrobeLook } from '../src/wardrobe/WardrobeLook';

const models = { kai: kaiUrl, mai: maiUrl, jerry: jerryUrl, bona: bonaUrl, so10: so10Url, so9: so9Url, pewpew: pewpewUrl, xemesis: xemesisUrl };
const parts = { racket: ['RacketFrame', 'Handle'], shoes: ['Shoe_L', 'Shoe_R'], pants: ['ShortsHip', 'Leg_L', 'Leg_R'], shirt: ['Torso', 'Arm_L', 'Arm_R'] } as const;
const marker = 0x00ff00;

async function load(url: string): Promise<Object3D> {
  const bytes = Uint8Array.from(atob(url.split(',')[1]!), c => c.charCodeAt(0));
  return (await new GLTFLoader().parseAsync(bytes.buffer, '')).scene;
}
function geometries(root: Object3D, nodes: readonly string[]): BufferGeometry[] {
  return nodes.flatMap(name => root.getObjectByName(name)!.children.filter((m): m is Mesh => m instanceof Mesh).map(m => m.geometry));
}
/** Vertices of an area: those that turn green when only that area is repainted. */
function painted(geometry: BufferGeometry, area: GearArea, own: GearBase = {}): number[] {
  const color = repaint(geometry, { [area]: marker }, own).getAttribute('color');
  if (!color) return []; // Bare skin has no paint, so it belongs to no area.
  return Array.from({ length: color.count }, (_, i) => i).filter(i => color.getX(i) === 0 && color.getZ(i) === 0 && color.getY(i) > 0);
}
const triangles = (g: BufferGeometry) => g.getIndex()!.count / 3;

describe('màu trang bị', () => {
  it('danh sách màu gốc trùng với màu dùng để dựng model', () => {
    for (const [area, paint] of Object.entries(gearPaints)) expect(gearSource, area).toContain('0x' + paint.toString(16).padStart(6, '0'));
  });
  it.each(Object.entries(models))('%s có đủ mọi vùng màu mà các món trong cửa hàng cần', async (_, url) => {
    const root = await load(url);
    for (const item of wardrobeItems.filter(entry => entry.paint)) {
      const own = geometries(root, parts[item.slot as keyof typeof parts]);
      for (const area of (Object.keys(item.paint!) as GearArea[]).filter(name => root.userData.gearPaints?.[name] !== null))
        expect(own.reduce((sum, g) => sum + painted(g, area, root.userData.gearPaints).length, 0), `${item.id} · ${area}`).toBeGreaterThan(10);
    }
  });
  it.each([['Kai', kaiUrl], ['MessBa', so10Url], ['RoNalđộ', so9Url], ['PewPew', pewpewUrl], ['Xemesis', xemesisUrl]])('%s: mỗi đỉnh chỉ thuộc một vùng của cùng một món', async (_, url) => {
    const root = await load(url);
    for (const item of wardrobeItems.filter(entry => entry.paint)) for (const g of geometries(root, parts[item.slot as keyof typeof parts])) {
      const all = Object.keys(item.paint!).flatMap(area => painted(g, area as GearArea, root.userData.gearPaints));
      expect(new Set(all).size, item.id).toBe(all.length);
    }
  });
  it('giữ độ đậm nhạt đã dựng sẵn và không sửa model gốc', async () => {
    const g = geometries(await load(kaiUrl), ['Shoe_L'])[0]!, before = Array.from(g.getAttribute('color').array);
    const greens = new Set(painted(g, 'upper').map(i => repaint(g, { upper: marker }).getAttribute('color').getY(i).toFixed(2)));
    expect(greens.size).toBeGreaterThan(5);
    expect(Array.from(g.getAttribute('color').array)).toEqual(before);
  });
  it('Áo Lửa thay hai dải bằng ngọn lửa, giữ dấu tích, cởi ra thì trả lại áo cũ', async () => {
    const root = await load(kaiUrl), look = new WardrobeLook(root), torso = root.getObjectByName('Torso')!;
    const cloth = torso.children.filter((m): m is Mesh => m instanceof Mesh).find(m => painted(m.geometry, 'print').length)!;
    const original = cloth.geometry, ticks = painted(original, 'tick').length;
    expect(ticks).toBeGreaterThan(0);
    look.apply({ ...defaultOutfit(), shirt: 'shirt-c' });
    expect(cloth.geometry).not.toBe(original);
    expect(painted(cloth.geometry, 'tick').length).toBe(ticks);
    expect(painted(repaint(original, { print: null, printEdge: null }), 'print').length).toBe(painted(original, 'print').length);
    expect(triangles(repaint(original, { print: null, printEdge: null }))).toBeLessThan(triangles(original));
    look.apply(defaultOutfit());
    expect(cloth.geometry).toBe(original);
  });
});

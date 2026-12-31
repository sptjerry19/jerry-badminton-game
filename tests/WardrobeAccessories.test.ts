import athleteUrl from '../public/models/athlete.glb?url&inline';
import bonaUrl from '../public/models/roster/bona.glb?url&inline';
import jerryUrl from '../public/models/roster/jerry.glb?url&inline';
import maiUrl from '../public/models/roster/mai.glb?url&inline';
import so10Url from '../public/models/roster/so10.glb?url&inline';
import so9Url from '../public/models/roster/so9.glb?url&inline';
import pewpewUrl from '../public/models/roster/pewpew.glb?url&inline';
import xemesisUrl from '../public/models/roster/xemesis.glb?url&inline';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Line, Mesh, Scene, Vector3, type BufferGeometry, type Material } from 'three';
import { GLTFLoader } from '../src/core/GltfLoader';
import { ShuttleTrail } from '../src/fx/ShuttleTrail';
import { Feedback } from '../src/game/Feedback';
import { config } from '../src/game/GameConfig';
import { GameEvents, type GameEventMap } from '../src/game/GameEvents';
import { loadCharacter } from '../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF } from '../src/player/ChibiRig';
import type { Human } from '../src/player/HumanBody';
import { defaultSettings, GuestProfileStore } from '../src/profile/GuestProfileStore';
import { accessorySlots, defaultOutfit, repairOutfit, wardrobeItems, wardrobeSlots } from '../src/wardrobe/WardrobeCatalog';
import type { HeadBand } from '../src/wardrobe/AccessoryShapes';
import { WardrobeLook } from '../src/wardrobe/WardrobeLook';

const worn = { wristband: 'wristband-a', headband: 'headband-a', socks: 'socks-a', trail: 'trail-a' };
const all = Object.values(worn);
/** Vertices in millimetres. */
function points(g: BufferGeometry): Vector3[] { const p = g.getAttribute('position'); return Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i).multiplyScalar(1000)); }

describe('F05-01 · danh mục phụ kiện', () => {
  it('bốn ô mới đều bỏ trống được và có đúng một món bán', () => {
    expect(wardrobeSlots).toEqual(['racket', 'shoes', 'pants', 'shirt']);
    expect(accessorySlots.map(slot => wardrobeItems.filter(item => item.slot === slot).map(({ id, price, owned }) => ({ id, price, owned })))).toEqual([
      [{ id: 'wristband-a', price: 300, owned: false }], [{ id: 'headband-a', price: 400, owned: false }],
      [{ id: 'socks-a', price: 350, owned: false }], [{ id: 'trail-a', price: 900, owned: false }]]);
  });
  it('bộ đồ lưu từ trước vẫn nguyên và không bị báo sửa', () => {
    const old = { ...defaultOutfit(), shirt: 'shirt-b' };
    expect(repairOutfit(old)).toStrictEqual({ outfit: old, repaired: [] });
  });
  it('giữ phụ kiện đã mua, tháo món lạ hoặc chưa mua', () => {
    expect(repairOutfit({ ...defaultOutfit(), ...worn }, all)).toStrictEqual({ outfit: { ...defaultOutfit(), ...worn }, repaired: [] });
    expect(repairOutfit({ ...defaultOutfit(), headband: 'headband-a', socks: 'wristband-a' }, ['wristband-a']))
      .toStrictEqual({ outfit: defaultOutfit(), repaired: ['headband', 'socks'] });
  });
});

describe('F05-01 · phụ kiện trên bốn nhân vật', () => {
  const drawn = (root: Awaited<ReturnType<typeof loadCharacter>>['root']) => {
    const out = new Map<Mesh, { geometry: BufferGeometry; material: Material | Material[] }>();
    root.traverse(o => { if (o instanceof Mesh) out.set(o, { geometry: o.geometry, material: o.material }); });
    return out;
  };
  it.each([['Kai', athleteUrl], ['Mai', maiUrl], ['Jerry', jerryUrl], ['Bona', bonaUrl], ['MessBa', so10Url], ['RoNalđộ', so9Url], ['PewPew', pewpewUrl], ['Xemesis', xemesisUrl]])('%s: đeo đúng chỗ, không thêm lượt vẽ, tháo ra như cũ', async (name, url) => {
    const { scene } = await new GLTFLoader().parseAsync(await (await fetch(url)).arrayBuffer(), '');
    const { root, rig } = await loadCharacter(scene, ATHLETE_RIG_DEF), look = new WardrobeLook(root);
    look.apply(defaultOutfit());
    const before = drawn(root), face = rig.racketFaceLocal.clone();
    look.apply({ ...defaultOutfit(), ...worn });
    const after = drawn(root);
    expect([...after.keys()]).toEqual([...before.keys()]);
    expect(rig.racketFaceLocal).toEqual(face);
    /** Vertices that wearing the item added to the first mesh of a part. */
    const added = (part: string) => { const mesh = [...before.keys()].find(m => m.parent!.name === part)!; return points(after.get(mesh)!.geometry).slice(before.get(mesh)!.geometry.getAttribute('position').count); };
    // The bodies are modelled, so where a band sits is measured on the skin of the wearer, not on one shared doll.
    const { rest, band } = scene.userData.human as Human & { band: HeadBand }, mm = (p: readonly number[], side: number) => new Vector3(p[0]! * side, p[1], p[2]).multiplyScalar(1000);
    for (const [part, a, b, low, high] of [['Forearm', rest.E, rest.W, .6, .92], ['Shin', rest.ankle, rest.knee, .22, .87]] as const) for (const [suffix, side] of [['_L', 1], ['_R', -1]] as const) {
      const from = mm(a, side), way = mm(b, side).sub(from), length = way.length(); way.normalize();
      const on = (p: Vector3) => { const q = p.clone().sub(from), t = q.dot(way); return { t: t / length, r: q.addScaledVector(way, -t).length() }; };
      const cloth = added(part + suffix).map(on), skin = [...before].filter(([m]) => m.parent!.name === part + suffix).flatMap(([, { geometry }]) => points(geometry)).map(on);
      expect(cloth.length).toBeGreaterThan(100);
      expect(Math.min(...cloth.map(c => c.t))).toBeGreaterThan(low);
      expect(Math.max(...cloth.map(c => c.t))).toBeLessThan(high);
      const widest = Math.max(...skin.filter(c => c.t > low && c.t < high).map(c => c.r));
      expect(Math.max(...cloth.map(c => c.r))).toBeLessThan(widest + 6);
    }
    const ring = added('Head').map(p => p.y / 1000);
    expect([Math.min(...ring), Math.max(...ring)]).toEqual([expect.closeTo(band.y - .0105, 4), expect.closeTo(band.y + .0105, 4)]);
    // No hair or skin may come through the band; a ponytail stands well clear of it.
    const through = [...after].filter(([mesh]) => mesh.parent!.name === 'Head').flatMap(([mesh, { geometry }]) => {
      const used = new Set(geometry.index!.array), own = before.get(mesh)!.geometry.getAttribute('position').count;
      return points(geometry).filter((_, i) => i < own && used.has(i));
    }).filter(p => Math.abs(p.y / 1000 - band.y) < .0074).map(p => Math.hypot(p.x / 1000 / band.x, (p.z / 1000 - band.cz) / band.z)).filter(out => out > 1.02 && out < 1.4);
    expect(through).toEqual([]);
    look.apply(defaultOutfit());
    expect(drawn(root)).toEqual(before);
  });
});

describe('F05-05 · ba công tắc hiệu ứng', () => {
  const defaults = { ...config.fx };
  afterEach(() => { Object.assign(config.fx, defaults); });
  it('mặc định bật, lưu cùng cài đặt; hồ sơ cũ hoặc giá trị lạ dùng mặc định', () => {
    const disk = new Map<string, string>(), open = () => new GuestProfileStore(() => ({ length: disk.size, key: i => [...disk.keys()][i] ?? null,
      getItem: k => disk.get(k) ?? null, setItem: (k, v) => { disk.set(k, v); } }));
    expect(defaultSettings).toMatchObject({ showTrail: true, showSmash: true, showCelebration: true });
    const { profile } = open().open('default');
    open().save({ ...profile, settings: { ...profile.settings, showTrail: false, showCelebration: false } });
    expect(open().open('default').profile.settings).toMatchObject({ showTrail: false, showSmash: true, showCelebration: false });
    const { showTrail, showSmash, ...old } = profile.settings;
    disk.set('badminton.profile.default', JSON.stringify({ ...profile, name: 'Linh', settings: { ...old, volume: .2, showCelebration: 'no' } }));
    expect(open().open('default')).toMatchObject({ persisted: true, profile: { name: 'Linh', settings: { volume: .2, showTrail: true, showSmash: true, showCelebration: true } } });
  });
  it('tắt hiệu ứng đập chỉ bỏ tia lửa và rung của cú đập, giữ nhịp dừng', () => {
    const events = new GameEvents(), sparks = vi.fn(), shake = vi.fn(), hitStop = vi.fn();
    new Feedback(events, { sparks, shake, hitStop });
    const hit = (shot: GameEventMap['shuttleHit']['shot']) => { events.emit('shuttleHit', { owner: 'near', pos: new Vector3(), speed: 50, shot, grade: 'perfect', errorMs: 0 }); events.flush(); };
    config.fx.smash = false;
    hit('jumpSmash'); hit('halfSmash');
    expect([sparks, shake, hitStop].map(f => f.mock.calls.length)).toEqual([0, 0, 2]);
    hit('drive');
    expect(sparks).toHaveBeenCalledTimes(1);
    config.fx.smash = true; hit('jumpSmash');
    expect([sparks, shake].map(f => f.mock.calls.length)).toEqual([2, 1]);
  });
  it('pháo giấy bắn trên từng người thắng, tắt thì thôi', () => {
    const confetti = vi.fn(), feedback = new Feedback(new GameEvents(), { confetti }), pair = [new Vector3(1, 0, 3), new Vector3(-1, 0, 4)];
    feedback.pointScored(pair);
    expect(confetti.mock.calls).toEqual(pair.map(pos => [pos]));
    config.fx.celebration = false; feedback.pointScored(pair);
    expect(confetti).toHaveBeenCalledTimes(2);
  });
  it('vệt mua chỉ vẽ cho cú của mình, hướng mặt về máy quay và tắt được', () => {
    const scene = new Scene(), trail = new ShuttleTrail(scene), eye = new Vector3(0, 2, 8);
    const line = scene.children.find(o => o instanceof Line)!, ribbon = () => scene.children.find(o => o instanceof Mesh) as Mesh | undefined;
    const fly = (seen?: Vector3) => { for (let i = 0; i < 5; i++) trail.update(new Vector3(i * .2, 1.5, 0), true, seen); };
    fly(eye);
    expect([line.visible, ribbon()]).toEqual([true, undefined]);
    trail.wear('trail-a'); fly(eye);
    expect([line.visible, ribbon()!.visible]).toEqual([false, true]);
    const [top, bottom] = points(ribbon()!.geometry);
    expect(top!.distanceTo(bottom!) / 1000).toBeCloseTo(config.fx.ribbon.width);
    expect(Math.abs(top!.x - bottom!.x)).toBeLessThan(1);
    fly();
    expect([line.visible, ribbon()!.visible]).toEqual([true, false]);
    trail.update(new Vector3(), false, eye);
    expect([line.visible, ribbon()!.visible]).toEqual([false, false]);
    trail.wear(undefined); fly(eye);
    expect([line.visible, ribbon()]).toEqual([true, undefined]);
  });
});

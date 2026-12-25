import { Line, Points, Scene, Vector3 } from 'three';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COURT } from '../../src/court/CourtGeometry';
import { OutfitEffects } from '../../src/fx/OutfitEffects';
import { Particles } from '../../src/fx/Particles';
import { ShuttleTrail } from '../../src/fx/ShuttleTrail';
import { Feedback } from '../../src/game/Feedback';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';
import { defaultOutfit, type Outfit } from '../../src/wardrobe/WardrobeCatalog';
import { WardrobeLook } from '../../src/wardrobe/WardrobeLook';
import { athlete } from '../online/onlineTable';

const DRESSED: Outfit = { racket: 'racket-d', shoes: 'shoes-c', pants: 'pants-c', shirt: 'shirt-c', wristband: 'wristband-b', headband: 'headband-c', socks: 'socks-b',
  trail: 'trail-c', smash: 'smash-b', celebration: 'celebration-b' };
function stage(still = false) {
  const scene = new Scene(), trail = new ShuttleTrail(scene), particles = new Particles(scene), effects = new OutfitEffects(trail, particles, () => still);
  const points = scene.children.filter((o): o is Points => o instanceof Points), line = scene.children.find((o): o is Line => o instanceof Line)!;
  /** Particles in the air. */
  const flying = () => { particles.update(1e-6); return points.at(-1)!.geometry.drawRange.count; };
  return { scene, trail, particles, effects, line, beads: points[0]!, flying };
}
const pos = new Vector3(0, 2, 1), draw = (s: ReturnType<typeof stage>, n = 10) => { for (let i = 0; i < n; i++) s.trail.update(new Vector3(0, 1, i), true); };

describe('F05 hiệu ứng của bộ đồ', () => {
  it('vệt cầu, cú đập và ăn mừng chỉ có khi đang mặc; cú không phải đập thì không có tia', () => {
    const s = stage();
    s.effects.outfit = defaultOutfit(); s.effects.hit({ pos, shot: 'jumpSmash' }); draw(s); s.effects.points(0, pos); s.effects.points(1, pos);
    expect([s.flying(), s.beads.visible, s.line.visible]).toEqual([0, false, true]);
    s.effects.outfit = DRESSED; s.effects.hit({ pos, shot: 'clear' }); draw(s);
    expect([s.flying(), s.beads.visible]).toEqual([0, true]);
    // The beads never cover the shuttle itself.
    expect(s.beads.geometry.drawRange.start).toBeGreaterThan(0);
    s.effects.hit({ pos, shot: 'halfSmash' });
    expect(s.flying()).toBeGreaterThan(0);
    s.particles.update(5); expect(s.flying()).toBe(0);
    // Another's stroke has the usual colour again.
    s.trail.tint(0xffffff); draw(s); expect(s.beads.visible).toBe(false);
  });
  it('ăn mừng một lần khi bên mình thêm điểm, không khi vào giữa trận, tua lại hay bên kia ghi điểm', () => {
    const s = stage(), burst = (won: number | null) => { s.particles.update(9); s.effects.points(won, pos); return s.flying() > 0; };
    s.effects.outfit = DRESSED;
    expect([5, 5, 6, 6, 3, 4, null, 5, 6].map(burst)).toEqual([false, false, true, false, false, true, false, false, true]);
    s.effects.reset(); expect([7, 8].map(burst)).toEqual([false, true]);
  });
  it('mỗi cài đặt tắt đúng một loại; máy chọn giảm chuyển động thì không có loại nào', () => {
    const seen = (s: ReturnType<typeof stage>) => {
      s.effects.outfit = DRESSED; s.effects.hit({ pos, shot: 'jumpSmash' }); draw(s);
      const smash = s.flying() > 0; s.particles.update(9); s.effects.points(0, pos); s.effects.points(1, pos);
      return [s.line.visible, s.beads.visible, smash, s.flying() > 0];
    };
    expect(seen(stage())).toEqual([true, true, true, true]);
    for (const [kind, wanted] of [['trail', [false, false, true, true]], ['smash', [true, true, false, true]], ['celebration', [true, true, true, false]]] as const) {
      const s = stage(); s.effects.show({ trail: true, smash: true, celebration: true, [kind]: false });
      expect(seen(s)).toEqual(wanted);
    }
    expect(seen(stage(true))).toEqual([true, false, false, false]);
  });
});

/** Ten rallies by bots with a fixed seed, drawn with this outfit; `off`: all effects turned off. */
async function tenRallies(outfit: Outfit, off = false) {
  const match = await HeadlessSingles.create(await athlete(), { seed: SEED, points: 21, difficulty: 'normal', autopilot: true }), s = stage(), look = new WardrobeLook(match.figures.near.root);
  const log: unknown[] = [], kinds = new Set<string>(); let tick = 0, rallies = 0, drawn = 0, last = '';
  look.apply(outfit); s.effects.outfit = outfit; s.effects.show({ trail: !off, smash: !off, celebration: !off });
  new Feedback(match.events, { trail: c => s.trail.tint(c), sparks: (p, e) => { if (e.owner === 'near') s.effects.hit(e); } });
  match.events.on('shuttleHit', e => {
    log.push(['hit', tick, e.owner, e.shot, e.speed, ...e.pos.toArray()]);
    if (e.shot === 'jumpSmash') kinds.add('jump smash');
    if (last === 'jumpSmash' || last === 'halfSmash') kinds.add('defence');
    if (COURT.halfLength - Math.abs(e.pos.z) < .35 || COURT.singlesHalfWidth - Math.abs(e.pos.x) < .35) kinds.add('line save');
    last = e.shot;
  });
  match.events.on('shuttleNet', e => { kinds.add('net touch'); log.push(['net', tick, e.part]); });
  match.events.on('shuttleLanded', e => log.push(['landed', tick, ...e.pos.toArray()]));
  match.events.on('rallyEnded', e => { rallies++; last = ''; log.push(['ended', tick, JSON.stringify(e), match.flow.rules.score.near, match.flow.rules.score.far]); });
  match.start();
  for (; rallies < 10; tick++) {
    if (tick > 120 * 600) throw new Error('ten rallies take too long');
    match.step(1 / 120); s.effects.points(match.flow.rules.score.near, match.figures.near.root.position);
    s.trail.update(match.shuttle.state.pos, match.shuttle.inPlay); s.particles.update(1 / 120);
    if (s.beads.visible || s.flying() > 0) drawn++;
  }
  look.dispose();
  return { log, kinds, drawn };
}
/** Its first ten rallies have all four situations of the case. */
const SEED = 20;

it('F05-05 mười pha cùng seed: bộ mặc định, mặc đủ mọi món và tắt hiệu ứng cho cùng lúc chạm, người đánh, điểm rơi, phán quyết và tỷ số', async () => {
  const plain = await tenRallies(defaultOutfit()), full = await tenRallies(DRESSED), off = await tenRallies(DRESSED, true);
  expect([...plain.kinds].sort()).toEqual(['defence', 'jump smash', 'line save', 'net touch']);
  expect([plain.drawn, full.drawn > 0, off.drawn]).toEqual([0, true, 0]);
  expect(full.log).toEqual(plain.log); expect(off.log).toEqual(plain.log);
  expect(plain.log.length).toBeGreaterThan(40);
}, 60_000);

it('F05-05 mô phỏng không đọc trang phục, hiệu ứng hay phần thưởng', () => {
  const src = resolve(import.meta.dirname, '../../src'), seen = new Set<string>();
  const visit = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, path] of readFileSync(file, 'utf8').matchAll(/^\s*(?:import|export)\s(?!type\b)[^;]*?from\s+'(\.[^']+)'/gm)) visit(join(dirname(file), path) + '.ts');
  };
  for (const file of readdirSync(join(src, 'simulation'))) visit(join(src, 'simulation', file));
  expect(seen.size).toBeGreaterThan(20);
  expect([...seen].filter(file => /\/(wardrobe|fx|rewards)\//.test(file))).toEqual([]);
});

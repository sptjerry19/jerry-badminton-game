import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import modelUrl from '../../public/models/athlete.glb?url&inline';
import { isSharedToonResource } from '../../src/court/ToonMaterials';
import { COURT_VISUALS, CourtScene, type CourtVisualId } from '../../src/court/CourtRegistry';
import { RANKED_FRAME_MS, rankedCourts } from '../../src/court/rankedCourts';
import { config } from '../../src/game/GameConfig';
import { MatchRoster } from '../../src/game/MatchRoster';
import type { GameEvents } from '../../src/game/GameEvents';
import { emptyIntent, other, type SeatId, type Side } from '../../src/game/types';
import type { ShuttleController } from '../../src/shuttle/ShuttleController';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';
import { doubles, openRally, SEATS } from './doublesMatch';

const COURTS = Object.keys(COURT_VISUALS) as CourtVisualId[], SIDES: readonly Side[] = ['near', 'far'];
const SEED = 20261224, dt = config.physics.fixedDt;
const template = parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]!), c => c.charCodeAt(0)).buffer);

/** Node has no canvas; the pictures do not matter here, only that every court can be built. */
beforeAll(() => {
  const pen: unknown = new Proxy({}, { get: (_, key) => key === 'createLinearGradient' || key === 'createRadialGradient'
    ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
  vi.stubGlobal('Path2D', class {});
});
afterAll(() => { vi.unstubAllGlobals(); });

/** Run something with this court on stage, as in the game. */
async function onCourt<T>(id: CourtVisualId, run: () => Promise<T>): Promise<T> {
  const court = new CourtScene(new THREE.Scene(), id);
  try { return await run(); } finally { court.dispose(); }
}

/** Every contact, call and score, in the order the game reports them. */
function record(events: GameEvents): unknown[] {
  const log: unknown[] = [];
  events.on('shuttleHit', e => log.push(['hit', e.owner, e.shot, ...e.pos.toArray()]));
  events.on('shuttleNet', e => log.push(['net', e.part, ...e.pos.toArray()]));
  events.on('shuttleBody', e => log.push(['body', e.owner, ...e.pos.toArray()]));
  events.on('shuttleLanded', e => log.push(['landed', ...e.pos.toArray()]));
  events.on('rallyEnded', e => log.push(['end', e.result.call, e.result.winner]));
  return log;
}

interface Rally { shuttle: ShuttleController; events: GameEvents; step(): void; score(): Record<Side, number>; stand(side: Side, x: number, z: number): void }

const idle = (side: Side) => ({ ...emptyIntent(), facingYaw: side === 'near' ? 0 : Math.PI });

/** Players who only stand still, in the middle of a rally. */
async function singlesRally(): Promise<Rally> {
  const seat = (id: SeatId, side: Side) => ({ id, side, teamId: side === 'near' ? 'A' as const : 'B' as const, characterId: 'kai' as const, displayName: id, inputSource: 'remote' as const });
  const match = await HeadlessSingles.create(await template, { seed: SEED, points: 11, difficulty: 'normal',
    roster: new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: [seat('s1', 'near'), seat('s2', 'far')] }) });
  match.start();
  // A service and its return, so what follows is judged as a rally.
  const { server } = match.flow.rules;
  for (const [owner, shot] of [[server, 'serveLong'], [other(server), 'clear']] as const) {
    match.events.emit('shuttleHit', { owner, seatId: owner === 'near' ? 's1' : 's2', pos: new THREE.Vector3(0, 1.4, 4), speed: 9, shot, grade: 'good', errorMs: 0 });
    match.events.flush();
  }
  return { shuttle: match.shuttle, events: match.events, step: () => match.step(dt, { near: idle('near'), far: idle('far') }), score: () => ({ ...match.flow.rules.score }),
    stand: (side, x, z) => { match.players[side].pos.set(x, 0, z); match.players[side].vel.set(0, 0, 0); match.figures[side].body.reset(); } };
}
async function doublesRally(): Promise<Rally> {
  const match = await doubles(SEATS, { seed: SEED });
  openRally(match);
  return { shuttle: match.shuttle, events: match.events, step: () => match.step(dt, Object.fromEntries(SEATS.map(id => [id, idle(match.seat(id).side)]))), score: () => ({ ...match.rules.score }),
    stand: (side, x, z) => SEATS.filter(id => match.seat(id).side === side).forEach((id, n) => {
      const { player, figure } = match.seat(id); player.pos.set(n ? -x - 1.5 : x, 0, z); player.vel.set(0, 0, 0); figure.body.reset(); }) };
}
const RALLIES = { đơn: singlesRally, đôi: doublesRally };

/** Launch one shuttle by `hitter`, coordinates given as for the near player, and play until the rally is over. */
async function outcome(format: keyof typeof RALLIES, hitter: Side, from: [number, number, number], velocity: [number, number, number], target?: [number, number]) {
  const rally = await RALLIES[format](), sign = hitter === 'near' ? 1 : -1, before = rally.score();
  for (const side of SIDES) rally.stand(side, 2, side === 'near' ? 6 : -6);
  if (target) rally.stand(hitter === 'near' ? 'far' : 'near', target[0] * sign, target[1] * sign);
  const log = record(rally.events), turn = (v: [number, number, number]) => new THREE.Vector3(v[0] * sign, v[1], v[2] * sign);
  rally.shuttle.launch(turn(from), turn(velocity), hitter, hitter === 'near' ? 's1' : format === 'đơn' ? 's2' : 's3');
  for (let tick = 0; tick < 3 / dt && !log.some(e => (e as unknown[])[0] === 'end'); tick++) rally.step();
  const score = rally.score();
  return { log, won: score[hitter] - before[hitter], lost: SIDES.reduce((n, s) => n + score[s] - before[s], 0) - (score[hitter] - before[hitter]) };
}
const kinds = (log: unknown[]) => (log as string[][]).map(e => e[0] === 'net' ? e[1] : e[0] === 'end' ? `end:${e[1]}` : e[0]);

describe('G01-02 · Mọi sân cùng phán quyết', () => {
  it('có đủ tám sân, ba sân cũ đứng đầu với id cũ', () => {
    expect(COURTS).toEqual(['jerry-outdoor', 'training-center', 'professional-arena', 'school-court', 'sunset-park', 'rooftop-court', 'night-stadium', 'championship-arena']);
  });

  // A shuttle dropped at x over the middle of the opponent's half: [x, in for singles, in for doubles].
  it.each([[2.59, true, true], [2.80, false, true], [3.20, false, false]] as const)('cầu rơi ở x = %d m: đơn %s, đôi %s, cả hai bên', async (x, inSingles, inDoubles) => {
    for (const [format, isIn] of [['đơn', inSingles], ['đôi', inDoubles]] as const) for (const hitter of SIDES) {
      const results = [];
      for (const id of COURTS) results.push(await onCourt(id, () => outcome(format, hitter, [x, .4, -3.35], [0, -1, 0])));
      expect(kinds(results[0]!.log)).toEqual(['landed', isIn ? 'end:in' : 'end:out']);
      expect([results[0]!.won, results[0]!.lost]).toEqual(isIn ? [1, 0] : [0, 1]);
      for (const result of results) expect(result).toEqual(results[0]);
    }
  }, 60_000);

  it.each(['đơn', 'đôi'] as const)('%s: cầu chạm mép lưới rồi qua sân', async format => {
    for (const hitter of SIDES) {
      const results = [];
      for (const id of COURTS) results.push(await onCourt(id, () => outcome(format, hitter, [.4, 1.55, .5], [0, .5, -6])));
      expect(kinds(results[0]!.log)).toEqual(['tape', 'landed', 'end:in']);
      expect([results[0]!.won, results[0]!.lost]).toEqual([1, 0]);
      for (const result of results) expect(result).toEqual(results[0]);
    }
  }, 60_000);

  it.each(['đơn', 'đôi'] as const)('%s: cầu chạm thân người', async format => {
    for (const hitter of SIDES) {
      const results = [];
      for (const id of COURTS) results.push(await onCourt(id, () => outcome(format, hitter, [0, 1, -.6], [0, 0, -20], [0, -3])));
      expect(kinds(results[0]!.log)).toEqual(['body', 'end:body']);
      expect([results[0]!.won, results[0]!.lost]).toEqual([1, 0]);
      for (const result of results) expect(result).toEqual(results[0]);
    }
  }, 60_000);

  it('trận bot cùng seed diễn ra y hệt trong 20 giây', async () => {
    const play = async () => {
      const match = await HeadlessSingles.create(await template, { seed: SEED, points: 11, difficulty: 'normal', autopilot: true });
      const log = record(match.events);
      match.start();
      for (let tick = 0; tick < 20 / dt; tick++) match.step(dt);
      return { log, score: { ...match.flow.rules.score } };
    };
    const first = await onCourt(COURTS[0]!, play);
    expect(first.log.length).toBeGreaterThan(10);
    for (const id of COURTS.slice(1)) expect(await onCourt(id, play)).toEqual(first);
  }, 60_000);
});

/** Everything under `root` that holds graphics memory, without what all courts share for good. */
function resources(root: THREE.Object3D): Set<THREE.BufferGeometry | THREE.Material | THREE.Texture> {
  const found = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
    found.add(o.geometry);
    for (const material of [o.material].flat() as THREE.Material[]) {
      if (isSharedToonResource(material)) continue;
      found.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture && !isSharedToonResource(value)) found.add(value);
    }
  });
  return found;
}

describe('G01-01 · Đổi sân', () => {
  it('chỉ dựng sân đang chọn, giải phóng sân trước, luôn một lưới, một mặt sân, một bảng điểm', () => {
    const scene = new THREE.Scene(), court = new CourtScene(scene, COURTS[0]!);
    const names = (name: string) => { let n = 0; scene.traverse(o => { if (o.name === name) n++; }); return n; };
    for (const id of [...COURTS.slice(1), COURTS[0]!]) {
      const playable = resources(court.playable), old = [...resources(scene)].filter(r => !playable.has(r)), freed = new Set<unknown>();
      for (const kind of [THREE.BufferGeometry, THREE.Material, THREE.Texture]) expect(old.some(r => r instanceof kind)).toBe(true);
      for (const resource of old) (resource as THREE.Texture).addEventListener('dispose', () => freed.add(resource));
      court.switchTo(id);
      expect(freed.size).toBe(old.length);
      expect(COURTS.filter(other => names(other))).toEqual([id]);
      expect(['court-net', 'court-mat', 'court-scoreboard'].map(names)).toEqual([1, 1, 1]);
    }
    court.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

describe('Mặt sân dùng chung', () => {
  it('chỉ thay ảnh khi bóng cây trên sân khác đi, và giải phóng ảnh cũ', () => {
    const court = new CourtScene(new THREE.Scene(), 'jerry-outdoor');
    const map = () => ((court.playable.getObjectByName('court-mat') as THREE.Mesh).material as THREE.MeshStandardMaterial).map!;
    const swaps = (id: CourtVisualId) => { const old = map(); let freed = false; old.addEventListener('dispose', () => { freed = true; }); court.switchTo(id); expect(freed).toBe(map() !== old); return freed; };
    expect((['school-court', 'training-center', 'professional-arena', 'rooftop-court', 'night-stadium', 'championship-arena', 'sunset-park', 'jerry-outdoor'] as const).map(swaps))
      .toEqual([true, true, false, false, false, false, true, true]);
    court.dispose();
  });

  it('khán giả của Professional Arena ngồi trên khán đài, nằm trong nhà thi đấu', () => {
    const court = new CourtScene(new THREE.Scene(), 'professional-arena'), box = new THREE.Box3(), matrix = new THREE.Matrix4(), steps: number[] = [];
    court.root.updateMatrixWorld(true);
    court.root.traverse(o => {
      if (!(o instanceof THREE.InstancedMesh) || o.geometry.type !== 'BoxGeometry') return;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, matrix); box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(1, 1, 1)).applyMatrix4(matrix);
        expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(9 + 1e-6);
        if (box.max.z - box.min.z > 16.9 && box.min.y < 1e-6 && box.min.x > 4.9) steps.push(+box.max.y.toFixed(2)); }
    });
    expect(steps.sort()).toEqual([.42, .88, 1.34]);
    court.dispose();
  });
});

describe('G01-04 · Sân đủ điều kiện rank', () => {
  const frames = (smooth: number) => Array.from({ length: 100 }, (_, i) => i < smooth ? RANKED_FRAME_MS - 1 : RANKED_FRAME_MS);
  const DEVICES = ['android', 'iphone'];

  it('loại sân 94%, giữ sân 95% trên cả hai máy và không đụng danh sách sân thường', () => {
    const profiles = { 'school-court': { android: frames(95), iphone: frames(94) }, 'sunset-park': { android: frames(95), iphone: frames(95) } };
    expect(rankedCourts(profiles, DEVICES)).toEqual(['sunset-park']);
    expect(Object.keys(COURT_VISUALS)).toEqual(COURTS);
  });

  it('thiếu hồ sơ, hồ sơ rỗng hoặc không có máy nào thì không đủ điều kiện', () => {
    expect(rankedCourts({ 'school-court': { android: frames(100) }, 'night-stadium': { android: frames(100), iphone: [] } }, DEVICES)).toEqual([]);
    expect(rankedCourts({ 'school-court': { android: frames(100) } }, [])).toEqual([]);
  });
});

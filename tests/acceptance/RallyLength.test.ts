import modelUrl from '../../public/models/athlete.glb?url&inline';
import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { config, type Difficulty } from '../../src/game/GameConfig';
import { createRallyMeasure, reduceRallyEvents, type RallyLogEvent } from '../../src/game/RallyEventReducer';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';

const SECONDS = 180, LONG_RALLY = 4, REQUIRED = 15;

async function simulate(seed: number, difficulty: Difficulty = 'normal') {
  const data = Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0));
  const { scene } = await new GLTFLoader().parseAsync(data.buffer, '');
  const rallies: { hits: string[]; call: string; winner: string }[] = [];
  let hits: string[] = [];
  const begin = async () => {
    const match = await HeadlessSingles.create(scene, { seed, points: 21, difficulty, autopilot: true });
    match.events.on('shuttleHit', e => { hits.push(`${e.owner}:${e.shot}`); });
    match.events.on('rallyEnded', e => { rallies.push({ hits, call: e.result.call, winner: e.result.winner }); hits = []; });
    match.start();
    return match;
  };
  let match = await begin();
  for (let tick = 0; tick < SECONDS / config.physics.fixedDt; tick++) {
    if (match.stage === 'result') match = await begin();
    match.step(config.physics.fixedDt);
  }
  return rallies;
}

/** Checks on one seed share its run; the repeatability case simulates again. */
const runs = new Map<number, ReturnType<typeof simulate>>();
function play(seed: number) {
  const run = runs.get(seed) ?? simulate(seed);
  runs.set(seed, run);
  return run;
}

describe('A02-01 · Pha cầu dài của bot Vừa', () => {
  it.each([314159, 271828, 8675309, 42807])('seed %i đạt đủ pha dài trong 180 giây', async seed => {
    const rallies = await play(seed);
    expect(rallies.filter(r => r.hits.length >= LONG_RALLY).length).toBeGreaterThanOrEqual(REQUIRED);
  }, 30_000);

  it('hai bên đều tấn công và không pha nào hỏng ngay cú trả đầu', async () => {
    const rallies = await play(314159);
    const strokes = rallies.flatMap(r => r.hits);
    expect(strokes).toContain('near:drive');
    expect(strokes).toContain('far:drive');
    expect(rallies.filter(r => r.hits.length <= 2)).toHaveLength(0);
  }, 30_000);

  it('A02-02 · cùng seed cho cùng chuỗi cú đánh', async () => {
    expect(await simulate(314159)).toEqual(await play(314159));
  }, 30_000);

  it('không tăng tầm với so với mốc A01', () => {
    const { hitRadius, reachX, reachY, reachZ } = config.swing;
    expect({ hitRadius, reachX, reachY, reachZ }).toEqual({ hitRadius: .20, reachX: .35, reachY: .30, reachZ: .25 });
  });
});

describe('Thứ tự độ khó', () => {
  // The headless autoplayer's near side is always Normal.
  it.each([42807, 75521, 101])('seed %i: bot Khó thắng bot Vừa và không tự đánh vào lưới', async seed => {
    const rallies = await simulate(seed, 'hard');
    expect(rallies.filter(r => r.winner === 'far').length).toBeGreaterThan(rallies.length / 2);
    expect(rallies.filter(r => r.call === 'net' && r.winner === 'near')).toHaveLength(0);
  }, 30_000);
});

describe('A02-03 · Đếm pha qua ranh giới lô', () => {
  const type = { S: 'serveReady', H: 'shuttleHit', R: 'rallyEnded' } as const;
  const log = (marks: string, from = 1): RallyLogEvent[] =>
    [...marks].map((mark, i) => ({ seq: from + i, type: type[mark as keyof typeof type] }));

  it('giữ bộ đếm giữa hai lô và bỏ pha dở', () => {
    const first = reduceRallyEvents(createRallyMeasure(), log('SHHHRSHH'));
    const done = reduceRallyEvents(first, log('HHRSRSHHHH', 9));
    expect(done.completed.map(r => r.hits)).toEqual([3, 4, 0]);
    expect(done).toMatchObject({ qualifying: 1, pendingHits: 4, incomplete: false });
  });

  it('bỏ bản ghi trùng và báo thiếu khi có khoảng trống', () => {
    const batch = log('SHH');
    const once = reduceRallyEvents(createRallyMeasure(), batch);
    expect(reduceRallyEvents(once, batch.slice(-1)).pendingHits).toBe(2);
    expect(reduceRallyEvents(once, log('H', 5)).incomplete).toBe(true);
  });
});

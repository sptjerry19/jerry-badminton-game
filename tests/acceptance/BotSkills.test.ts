import modelUrl from '../../public/models/athlete.glb?url&inline';
import { describe, expect, it } from 'vitest';
import { config, type Difficulty } from '../../src/game/GameConfig';
import type { SeatId, ShotType } from '../../src/game/types';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';
import { doubles, SEATS } from './doublesMatch';

const template = parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]!), c => c.charCodeAt(0)).buffer);
const SECONDS = 180, SEEDS = [314159, 42807, 75521];

interface Tally { shots: Partial<Record<ShotType, number>>; dives: number; saves: number; jumps: number; tiredActions: number; won: number; rallies: number; /** Rallies over on the fourth hit, the service included. */ fourth: number }

/** The far side plays `difficulty`; the headless near side is always a Normal bot. */
async function play(difficulty: Difficulty): Promise<Tally> {
  const out: Tally = { shots: {}, dives: 0, saves: 0, jumps: 0, tiredActions: 0, won: 0, rallies: 0, fourth: 0 };
  for (const seed of SEEDS) {
    let match!: HeadlessSingles, hits = 0;
    const begin = async () => {
      match = await HeadlessSingles.create(await template, { seed, points: 21, difficulty, autopilot: true });
      match.events.on('shuttleHit', e => {
        hits++;
        if (e.owner !== 'far') return;
        out.shots[e.shot] = (out.shots[e.shot] ?? 0) + 1;
        if (match.players.far.lungeDive.state === 'dive' || match.players.far.lungeDive.state === 'down') out.saves++;
      });
      match.events.on('rallyEnded', e => { out.rallies++; if (hits === 4) out.fourth++; hits = 0; if (e.result.winner === 'far') out.won++; });
      match.start();
    };
    await begin();
    for (let tick = 0; tick < SECONDS / config.physics.fixedDt; tick++) {
      if (match.stage === 'result') await begin();
      const { far } = match.players, before = { dive: far.lungeDive.state, ground: far.grounded, stamina: far.stamina.value };
      match.step(config.physics.fixedDt);
      if (before.dive === 'none' && far.lungeDive.state === 'dive') { out.dives++; if (before.stamina < config.stamina.dive) out.tiredActions++; }
      else if (before.ground && !far.grounded && far.lungeDive.state === 'none') { out.jumps++; if (before.stamina < config.stamina.jumpSmash) out.tiredActions++; }
    }
  }
  return out;
}
const runs = new Map<Difficulty, Promise<Tally>>();
const tally = (d: Difficulty) => { if (!runs.has(d)) runs.set(d, play(d)); return runs.get(d)!; };

describe('Kỹ năng của bot trong trận', () => {
  it('bot Khó nhảy đập, đập đứng, bỏ nhỏ và lao cứu cầu', async () => {
    const t = await tally('hard');
    expect(t.shots.jumpSmash ?? 0).toBeGreaterThanOrEqual(6);
    expect(t.shots.halfSmash ?? 0).toBeGreaterThanOrEqual(3);
    expect((t.shots.drop ?? 0) + (t.shots.block ?? 0) + (t.shots.netShot ?? 0)).toBeGreaterThanOrEqual(3);
    expect(t.dives).toBeGreaterThanOrEqual(5);
    expect(t.saves).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it('đã nhảy là đập trúng, hiếm khi vung hụt', async () => {
    const t = await tally('hard');
    expect((t.shots.jumpSmash ?? 0) / t.jumps).toBeGreaterThanOrEqual(.8);
  }, 60_000);

  it('bot Vừa thỉnh thoảng nhảy đập và cứu cầu', async () => {
    const t = await tally('normal');
    expect(t.shots.jumpSmash ?? 0).toBeGreaterThanOrEqual(2);
    expect(t.dives).toBeGreaterThanOrEqual(1);
  }, 60_000);

  it('hai bot Vừa không kết thúc phần lớn pha cầu ở cú thứ tư', async () => {
    const t = await tally('normal');
    expect(t.fourth / t.rallies).toBeLessThanOrEqual(.4);
  }, 60_000);

  it('bot Dễ chỉ đập đứng, không nhảy và không lao', async () => {
    const t = await tally('easy');
    expect(t.shots.halfSmash ?? 0).toBeGreaterThanOrEqual(1);
    expect({ jumps: t.jumps, dives: t.dives }).toEqual({ jumps: 0, dives: 0 });
  }, 60_000);

  it('không nhảy đập hay lao khi thiếu thể lực', async () => {
    for (const d of ['normal', 'hard'] as const) expect((await tally(d)).tiredActions).toBe(0);
  }, 60_000);

  it('bot Khó thắng bot Vừa rõ rệt, bot Dễ thua', async () => {
    const hard = await tally('hard'), easy = await tally('easy');
    expect(hard.won / hard.rallies).toBeGreaterThanOrEqual(.6);
    expect(easy.won / easy.rallies).toBeLessThanOrEqual(.3);
  }, 60_000);
});

describe('Kỹ năng của bot khi đánh đôi', () => {
  it('có đập và cứu cầu, hai đồng đội không cùng lao một quả', async () => {
    const match = await doubles([], { difficulty: 'hard' });
    let smashes = 0, dives = 0, clashes = 0;
    match.events.on('shuttleHit', e => { if (e.shot === 'jumpSmash' || e.shot === 'halfSmash') smashes++; });
    const diving = (id: SeatId): boolean => match.seat(id).player.lungeDive.state === 'dive';
    let before = SEATS.map(() => false);
    while (match.stage === 'play' && match.time < 240) {
      match.step(config.physics.fixedDt);
      const now = SEATS.map(diving);
      dives += now.filter((d, n) => d && !before[n]).length;
      if (now[0] && now[1] || now[2] && now[3]) clashes++;
      before = now;
    }
    expect(smashes).toBeGreaterThanOrEqual(5);
    expect(dives).toBeGreaterThanOrEqual(1);
    expect(clashes).toBe(0);
  }, 60_000);
});

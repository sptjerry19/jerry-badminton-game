import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ShuttleRecord } from '../../src/ai/DoublesTactics';
import { config } from '../../src/game/GameConfig';
import { emptyIntent, type Side } from '../../src/game/types';
import { A1, A2, B1, B2, doubles, hit, openRally, place } from './doublesMatch';

const dt = config.physics.fixedDt, still = { [A1]: { ...emptyIntent() } };

/** Send one flat shuttle to the far pair, one player in front of the other, and return its record. */
async function flatDrive(seed: number, x: number, z: number, apex: number): Promise<ShuttleRecord> {
  const match = await doubles([A1], { seed });
  openRally(match);
  place(match, A1, 2.5, 6); place(match, A2, -2.5, 6); place(match, B1, 0, -1.9); place(match, B2, 0, -4.7);
  hit(match, A1, 'drive', new Vector3(0, 1.3, 4), x, z, apex);
  const record = match.tactics.log.at(-1)!;
  for (let k = 0; k < 4 / dt && record.outcome === 'pending'; k++) match.step(dt, still);
  return record;
}

describe('E03-02 · Đổi đội hình trong pha cầu thật', () => {
  it.each([11, 104])('E03-02 trận bốn bot, hạt giống %i: đứng đúng đội hình, không chạy xuyên nhau, hiếm khi đổi người đón', async seed => {
    const match = await doubles([], { seed });
    const shape: Record<Side, string> = { near: '', far: '' }, stood = { column: 0, sides: 0 };
    const pair = (side: Side) => match.seats.filter(s => s.side === side).map(s => s.player.pos);
    let nearest = Infinity;
    match.events.on('serveReady', () => { shape.near = shape.far = ''; });
    match.events.on('shuttleHit', e => {
      const side = e.owner === 'near' ? 'far' : 'near', [a, b] = pair(side);
      if (shape[side] === 'column') { stood.column++; expect(Math.abs(a!.z - b!.z)).toBeGreaterThan(1.4); }
      if (shape[side] === 'sides') { stood.sides++; expect(Math.abs(a!.x - b!.x)).toBeGreaterThan(1.4); }
    });
    while (match.stage === 'play' && match.time < 1200) {
      match.step(dt);
      if (match.flow.state !== 'rally') continue;
      for (const side of ['near', 'far'] as const) {
        shape[side] = match.tactics.formation(side).shape;
        nearest = Math.min(nearest, pair(side)[0]!.distanceTo(pair(side)[1]!));
      }
    }
    expect(match.stage).toBe('result');
    expect(stood.column).toBeGreaterThan(20); expect(stood.sides).toBeGreaterThan(20);
    expect(nearest).toBeGreaterThan(0.4);
    const { log } = match.tactics, handed = log.filter(r => r.changes.length > 1).length;
    expect(handed / log.length).toBeLessThan(0.03);
    expect(log.filter(r => r.outcome === 'left')).toEqual([]);
  }, 60_000);
});

describe('E03-03 · Quả giữa sân bay thẳng', () => {
  it.each([[201, -0.1, -5.165, 1.704], [203, -0.8, -5.218, 1.742], [208, -0.6, -5.247, 1.703]])(
    'E03-03 hạt giống %i: giao ngay cho người phía sau, không đổi qua lại rồi bỏ', async (seed, x, z, apex) => {
      const record = await flatDrive(seed, x, z, apex);
      expect(record).toMatchObject({ outcome: 'returned', hitBy: B2, seat: B2 });
      expect(record.changes).toHaveLength(1);
    });
  it('E03-03 cầu vướng lưới không bị ghi là bỏ cầu', async () => {
    expect(await flatDrive(204, -0.9, -2.232, 1.55)).toMatchObject({ outcome: 'short', swings: {} });
  });
});

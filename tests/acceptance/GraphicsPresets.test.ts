import modelUrl from '../../public/models/athlete.glb?url&inline';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { config } from '../../src/game/GameConfig';
import { FrameLimiter, GameLoop } from '../../src/game/GameLoop';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';
import { FrameMeter } from '../../src/ui/FrameMeter';
import { doubles } from './doublesMatch';

afterEach(() => { vi.unstubAllGlobals(); });

/** Play a whole bot match through the real loop on a 60 Hz screen, drawing at most `fps`. */
async function play(fps: 30 | 60, pair = false) {
  const data = Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0));
  const { scene } = await new GLTFLoader().parseAsync(data.buffer, '');
  const match = pair ? await doubles() : await HeadlessSingles.create(scene, { seed: 314159, points: 11, difficulty: 'normal', autopilot: true });
  let hits = 0, frames = 0, now = 0, tick: FrameRequestCallback = () => {};
  match.events.on('shuttleHit', () => { hits++; });
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { tick = cb; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const loop = new GameLoop({ fixedDt: () => config.physics.fixedDt, maxFrameDt: () => config.physics.maxFrameDt, maxFps: () => fps,
    step: dt => match.step(dt), render: () => { frames++; loop.timeScale = match.flow.requestTimeScale(); } });
  if (match.stage === 'main') match.start();
  loop.start();
  let refreshes = 0;
  while (match.stage === 'play' && refreshes < 60 * 1200) tick(now = ++refreshes * 1000 / 60);
  loop.stop();
  return { frames, refreshes, result: { stage: match.stage, score: match.flow.rules.score, time: match.time, hits } };
}

it.each([['đơn', false], ['đôi', true]])('C03-02 · 30 và 60 FPS cho cùng điểm số, thời gian mô phỏng và số lần chạm · đánh %s', async (_, pair) => {
  const smooth = await play(60, pair), half = await play(30, pair);
  expect(smooth.result.hits).toBeGreaterThan(20);
  expect(smooth.result.stage).toBe('result');
  expect(half.result).toEqual(smooth.result);
  expect(smooth.frames).toBe(smooth.refreshes);
  expect(half.frames / half.refreshes).toBeCloseTo(.5, 2);
}, 60_000);

describe('C03-02 · giới hạn số khung vẽ', () => {
  it.each([[60, 60, 60], [60.1, 60, 60.1], [59.94, 60, 59.94], [90, 60, 60], [120, 60, 60], [144, 60, 60], [60, 30, 30], [120, 30, 30]])(
    'màn %d Hz, chọn %d FPS vẽ khoảng %d khung mỗi giây', (hz, fps, expected) => {
      const limiter = new FrameLimiter();
      let drawn = 0;
      // Uneven refresh timestamps, as real browsers report them.
      for (let i = 0; i < hz * 20; i++) if (limiter.due(1000 + i * 1000 / hz + (i % 3 - 1) * .4, fps)) drawn++;
      expect(Math.abs(drawn / 20 - expected)).toBeLessThan(3);
    });
});

it('C03-01 · bộ đo tính đúng p95 và tỷ lệ khung, bỏ giây khởi động', () => {
  const meter = new FrameMeter();
  for (let i = 0; i < 10; i++) meter.add(100);
  expect(meter.report()).toEqual({ frames: 0, p95: 0, under34: 0, under17: 0 });
  for (let i = 0; i < 90; i++) meter.add(16.6);
  for (let i = 0; i < 6; i++) meter.add(33.3);
  for (let i = 0; i < 4; i++) meter.add(500);
  const r = meter.report();
  expect(r).toMatchObject({ frames: 100, under34: .96, under17: .9 });
  expect(r.p95).toBeCloseTo(33.4, 5);
});

it('C03-02 · ba mức giảm dần tải và không vượt trần mật độ điểm ảnh', () => {
  const { low, medium, high } = config.graphics.presets;
  expect([low.pixelRatio, medium.pixelRatio, high.pixelRatio]).toEqual([1, 1.5, 2]);
  expect([low.shadows, medium.shadows, high.shadows]).toEqual([false, true, true]);
  expect([low.spectators, medium.spectators, high.spectators]).toEqual([false, false, true]);
});

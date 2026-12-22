import { afterEach, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { config } from '../../src/game/GameConfig';
import { GameEvents } from '../../src/game/GameEvents';
import { TrainingManager } from '../../src/training/TrainingManager';
import { TrainingStats } from '../../src/training/TrainingStats';
import { TargetZones } from '../../src/training/TargetZones';

const previous = { ...config.training };
afterEach(() => { Object.assign(config.training, previous); });

function practice() {
  Object.assign(config.training, { autoFeed: true, feedInterval: 3 });
  const events = new GameEvents();
  const feed = vi.fn();
  const manager = new TrainingManager({feed}, new TrainingStats(), new TargetZones(), events, () => .25);
  const pos = new Vector3(0, 0, 3);
  return {
    manager, events, feed,
    press: (code: string) => manager.command(code, pos),
    wait: (seconds: number) => manager.update(seconds, pos),
  };
}

it('A06-02 · chuyển cả 5 bài và điều khiển máy bắn', () => {
  const { manager, feed, press, wait } = practice();
  for (const [digit, mode, kind] of [
    [1, 'smash', 'lift'], [2, 'defense', 'smash'], [3, 'net', 'short'],
  ] as const) {
    feed.mockClear();
    press('Digit' + digit);
    expect(manager.mode).toBe(mode);
    wait(2.9);
    expect(feed).not.toHaveBeenCalled();
    wait(.1);
    expect(feed).toHaveBeenCalledTimes(1);
    press('KeyT');
    expect(feed.mock.calls.map(([k]) => k)).toEqual([kind, kind]);
    wait(2); // The next drill starts a new timer.
  }
  feed.mockClear();
  press('Digit4');
  expect(manager.mode).toBe('serve');
  wait(4);
  press('KeyT');
  press('Digit5');
  expect(manager.mode).toBe('free');
  wait(4);
  expect(feed).not.toHaveBeenCalled();
  press('KeyT');
  expect(feed).toHaveBeenCalledTimes(1);
  press('Digit1');
  press('KeyB');
  manager.stats.miss();
  press('KeyR');
  expect(manager.stats.snapshot().misses).toBe(0);
  wait(4);
  expect(feed).toHaveBeenCalledTimes(1);
  press('KeyB');
  wait(3);
  expect(feed).toHaveBeenCalledTimes(2);
});

it('A06-04 · bỏ sự kiện của máy và sự kiện ngoài buổi tập', () => {
  const { manager, events, press } = practice();
  function sequence() {
    const pos = new Vector3(-1.8, 0, -5.85);
    for (const owner of ['near', 'far'] as const) {
      events.emit('shuttleHit', {owner, pos, shot:'jumpSmash', speed:owner === 'near' ? 40 : 55,
        grade:'perfect', errorMs:-20});
      events.emit('swingMissed', {owner});
      events.emit('shuttleLanded', {pos, lastHitter:owner});
    }
    events.flush();
  }
  sequence();
  const snapshot = manager.stats.snapshot();
  expect(snapshot).toEqual({hits:1, misses:1, targetHits:1, fastestSmashKmh:144, avgTimingMs:20});
  manager.active = false;
  sequence();
  expect(manager.stats.snapshot()).toEqual(snapshot);
  manager.active = true;
  press('KeyR');
  expect(manager.stats.snapshot()).toEqual({hits:0, misses:0, targetHits:0, fastestSmashKmh:0, avgTimingMs:0});
  expect(snapshot.targetHits).toBe(1);
});

import { describe, expect, it, vi } from 'vitest';
import { MessageSound } from '../../src/social/MessageSound';
import { MemoryStorage } from './fakes';

/** Realtime reduced to the one call the sound listens to. */
function setup(storage = new MemoryStorage()) {
  const listeners = new Set<() => void>(), play = vi.fn();
  const sound = new MessageSound({ onArrival: fn => { listeners.add(fn); return () => { listeners.delete(fn); }; } }, () => storage);
  sound.play = play;
  return { sound, play, storage, arrive: () => { for (const fn of listeners) fn(); } };
}

describe('D07-02 · âm báo tin riêng', () => {
  it('D07-02: kêu khi có tin mới, tắt một lần là im, và nhớ trên thiết bị', () => {
    const t = setup();
    t.arrive(); expect(t.play).toHaveBeenCalledTimes(1);
    expect(t.sound.toggle()).toBe(false);
    t.arrive(); expect(t.play).toHaveBeenCalledTimes(1);
    const again = setup(t.storage);
    again.arrive(); expect([again.sound.on, again.play.mock.calls.length]).toEqual([false, 0]);
    again.sound.toggle(); again.arrive();
    expect([setup(t.storage).sound.on, again.play.mock.calls.length]).toEqual([true, 1]);
  });
  it('trình duyệt chặn bộ nhớ thì vẫn tắt được cho tới khi đóng trang', () => {
    const play = vi.fn(), sound = new MessageSound({ onArrival: fn => { fn(); return () => {}; } }, () => { throw new Error('blocked'); });
    sound.play = play;
    expect([sound.on, sound.toggle(), sound.on]).toEqual([true, false, false]);
  });
});

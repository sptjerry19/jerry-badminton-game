import { describe, expect, it } from 'vitest';
import type { AssistOrder } from '../../src/assist/AssistControl';
import { SwipeInput } from '../../src/core/SwipeInput';
import { config } from '../../src/game/GameConfig';

const PHONE = { width: 390, height: 844 }, WIDE = { width: 844, height: 390 };
interface SwipeAt { screen?: { width: number; height: number }; x?: number; y?: number; id?: number; rest?: number }
/** A straight swipe at an even speed, sampled every 16 ms like a real screen. */
function swipe(input: SwipeInput, dx: number, dy: number, ms: number, { screen = PHONE, x = screen.width / 2, y = screen.height * .8, id = 1, rest = 0 }: SwipeAt = {}): AssistOrder | null {
  input.down(id, x, y, 1000, screen);
  for (let t = 16; t < ms; t += 16) input.move(id, x + dx * t / ms, y + dy * t / ms, 1000 + t);
  input.move(id, x + dx, y + dy, 1000 + ms);
  return input.up(id, x + dx, y + dy, 1000 + ms + rest);
}

describe('C10-01 · nhận cử chỉ vuốt', () => {
  it.each([
    [-60, -120, 400, 'drop', 'left'], [60, -120, 400, 'drop', 'right'], [-90, -200, 90, 'clear', 'left'], [90, -200, 90, 'clear', 'right'],
  ] as const)('(%s, %s) trong %s ms là %s %s', (dx, dy, ms, stroke, side) => {
    expect(swipe(new SwipeInput(), dx, dy, ms)).toEqual({ stroke, side });
    expect(swipe(new SwipeInput(), dx, dy, ms, { screen: WIDE, y: 300 })).toEqual({ stroke, side });
  });

  it('vuốt ngang cũng là lệnh', () => {
    expect(swipe(new SwipeInput(), 120, 0, 400)).toEqual({ stroke: 'drop', side: 'right' });
  });

  it('vuốt thẳng ở nửa trái là trái, nửa phải là phải', () => {
    expect(swipe(new SwipeInput(), 4, -150, 400, { x: 100 })?.side).toBe('left');
    expect(swipe(new SwipeInput(), -4, -150, 400, { x: 300 })?.side).toBe('right');
  });

  it('chạm 20 px, vuốt xuống, chạm ở mép: không có lệnh', () => {
    expect(swipe(new SwipeInput(), 12, -16, 60)).toBeNull();
    expect(swipe(new SwipeInput(), 40, 150, 100)).toBeNull();
    for (const x of [10, 380]) {
      const input = new SwipeInput();
      expect(input.down(1, x, 700, 0, PHONE)).toBe(false);
      input.move(1, 200, 500, 50); expect(input.up(1, 200, 500, 60)).toBeNull();
    }
  });

  it('vuốt nhanh rồi dừng 120 ms trước khi nhấc là nhẹ', () => {
    expect(swipe(new SwipeInput(), 90, -200, 90)?.stroke).toBe('clear');
    expect(swipe(new SwipeInput(), 90, -200, 90, { rest: 120 })?.stroke).toBe('drop');
  });

  it('ngón thứ hai bị bỏ qua, mỗi lần vuốt tối đa một lệnh', () => {
    const input = new SwipeInput();
    expect(input.down(1, 200, 700, 0, PHONE)).toBe(true); expect(input.down(2, 100, 700, 5, PHONE)).toBe(false);
    input.move(2, 100, 400, 60); expect(input.up(2, 100, 400, 60)).toBeNull();
    input.move(1, 260, 500, 60); expect(input.up(1, 260, 500, 70)).not.toBeNull(); expect(input.up(1, 260, 500, 80)).toBeNull();
    expect(input.down(3, 200, 700, 100, PHONE)).toBe(true);
  });

  it('hai mẫu cùng mốc thời gian không cho tốc độ vô hạn', () => {
    const input = new SwipeInput();
    input.down(1, 200, 700, 0, PHONE); input.move(1, 215, 680, 300); input.move(1, 230, 655, 300);
    expect(input.up(1, 230, 655, 300)?.stroke).toBe('drop');
  });

  it('tốc độ đúng bằng ngưỡng là mạnh, thấp hơn là nhẹ', () => {
    const { strong } = config.assist.swipe, speed = (v: number) => swipe(new SwipeInput(), 0, -v * PHONE.width * .16, 160)?.stroke;
    expect(speed(strong * 1.02)).toBe('clear'); expect(speed(strong * .95)).toBe('drop');
  });
});

it('C10-04 · cancel hoặc clear rồi nhấc muộn: không có lệnh, lần sau vẫn vuốt được', () => {
  for (const stop of [(i: SwipeInput) => i.cancel(1), (i: SwipeInput) => i.clear()]) {
    const input = new SwipeInput();
    input.down(1, 200, 700, 0, PHONE); input.move(1, 250, 500, 60); stop(input);
    input.move(1, 280, 400, 80); expect(input.up(1, 280, 400, 90)).toBeNull();
    expect(swipe(input, 60, -120, 400)).toEqual({ stroke: 'drop', side: 'right' });
  }
});

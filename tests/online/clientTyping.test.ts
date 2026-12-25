import { describe, expect, it } from 'vitest';
import { InputState } from '../../src/core/InputState';
import { TypingKeys } from '../../src/ui/QuickChat';

const press = (code: string, change: Partial<KeyboardEvent> = {}) => ({ code, key: code === 'NumpadEnter' ? 'Enter' : code, repeat: false, isComposing: false, keyCode: 0, ...change }) as KeyboardEvent;

describe('D07-03 · gõ chat trong trận', () => {
  it('Enter gửi, Esc đóng, phím khác chỉ là chữ', () => {
    const keys = new TypingKeys();
    expect(keys.down(press('Enter'))).toBe('send'); expect(keys.down(press('NumpadEnter'))).toBe('send');
    expect(keys.down(press('Escape'))).toBe('close');
    for (const code of ['KeyW', 'Space', 'Digit1', 'KeyE', 'KeyQ', 'ShiftLeft', 'Tab']) expect(keys.down(press(code))).toBe('type');
  });
  it('Enter và Esc của bộ gõ tiếng Việt chỉ chốt chữ, không gửi và không đóng', () => {
    const keys = new TypingKeys();
    expect(keys.down(press('Enter', { isComposing: true }))).toBe('type');
    expect(keys.down(press('Enter', { keyCode: 229 }))).toBe('type');
    expect(keys.down(press('Escape', { isComposing: true }))).toBe('type');
  });
  it('phím đang giữ từ trước khi mở ô không thành chữ, phím giữ trong ô vẫn lặp chữ', () => {
    const keys = new TypingKeys();
    expect(keys.down(press('KeyW', { repeat: true }))).toBe('drop');
    expect(keys.down(press('Enter', { repeat: true }))).toBe('drop');
    keys.down(press('KeyA')); expect(keys.down(press('KeyA', { repeat: true }))).toBe('type');
    keys.down(press('Enter')); expect(keys.down(press('Enter', { repeat: true }))).toBe('drop');
  });
  it('mở ô thì thả phím đang giữ, đóng ô thì không phím cũ nào chạy lại', () => {
    const input = new InputState(), keys = new TypingKeys();
    input.keyDown('KeyW', false); input.keyDown('Space', false);
    input.clear();
    const opened = input.sampleFrame(0, 0);
    expect([opened.moveX, opened.moveY, opened.jumpPressed, opened.cancelActions]).toEqual([0, 0, false, true]);
    keys.down(press('KeyE')); expect(keys.up('KeyE')).toBe(true);
    // W was pressed before the field opened: the game may hear its release, and its repeats are no new press.
    expect(keys.up('KeyW')).toBe(false); input.keyUp('KeyW'); input.keyDown('KeyD', true);
    const closed = input.sampleFrame(0, 0);
    expect([closed.moveX, closed.moveY, closed.jumpPressed, closed.smashPressed, closed.cancelActions]).toEqual([0, 0, false, false, false]);
  });
});

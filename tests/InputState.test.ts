import { describe, it, expect } from 'vitest';
import { InputState } from '../src/core/InputState';
const frame = (s: InputState) => s.sampleFrame(0, 0);
describe('InputState', () => {
  it('E is a one-frame smash edge and may share the jump edge', () => {
    const s = new InputState(); s.keyDown('Space', false); s.keyDown('KeyE', false);
    const f = frame(s);
    expect(f.smashPressed).toBe(true);
    expect(f.jumpPressed).toBe(true);
    expect(f.powerPressed).toBe(false);
    s.keyDown('KeyE', true);
    expect(frame(s).smashPressed).toBe(false);
    s.keyUp('KeyE'); s.keyDown('KeyE', false); s.clear();
    expect(frame(s).smashPressed).toBe(false);
  });
  it('W+D gives raw (1,1)', () => {
    const s = new InputState(); s.keyDown('KeyW', false); s.keyDown('KeyD', false);
    const f = frame(s); expect([f.moveX, f.moveY]).toEqual([1, 1]);
  });
  it('left mouse: powerPressed on first frame, powerReleased on release frame', () => {
    const s = new InputState(); s.mouseDown(0);
    let f = frame(s); expect(f.powerPressed).toBe(true); expect(f.powerHeld).toBe(true); expect(f.powerReleased).toBe(false);
    f = frame(s); expect(f.powerPressed).toBe(false); expect(f.powerHeld).toBe(true);
    s.mouseUp(0);
    f = frame(s); expect(f.powerReleased).toBe(true); expect(f.powerHeld).toBe(false);
    expect(frame(s).powerReleased).toBe(false);
  });
  it('press and release inside one frame still gives both edges', () => {
    const s = new InputState(); s.mouseDown(0); s.mouseUp(0);
    const f = frame(s); expect(f.powerPressed).toBe(true); expect(f.powerReleased).toBe(true);
  });
  it('right mouse maps to soft press/hold/release', () => {
    const s = new InputState(); s.mouseDown(2);
    let f = frame(s); expect(f.softPressed).toBe(true); expect(f.softHeld).toBe(true);
    s.mouseUp(2);
    f = frame(s); expect(f.softReleased).toBe(true); expect(f.softHeld).toBe(false);
  });
  it('clear() while holding left mouse: no powerReleased, cancelActions for exactly one frame', () => {
    const s = new InputState(); s.mouseDown(0); frame(s);
    s.clear();
    const f = frame(s);
    expect(f.powerHeld).toBe(false); expect(f.powerReleased).toBe(false); expect(f.cancelActions).toBe(true);
    expect(frame(s).cancelActions).toBe(false);
    s.mouseUp(0); expect(frame(s).powerReleased).toBe(false);
  });
  it('clear() while holding right mouse: no softReleased', () => {
    const s = new InputState(); s.mouseDown(2); frame(s);
    s.clear();
    const f = frame(s);
    expect(f.softHeld).toBe(false); expect(f.softReleased).toBe(false); expect(f.cancelActions).toBe(true);
    s.mouseUp(2); expect(frame(s).softReleased).toBe(false);
  });
  it('Q gives lungePressed exactly one frame', () => {
    const s = new InputState(); s.keyDown('KeyQ', false);
    expect(frame(s).lungePressed).toBe(true);
    expect(frame(s).lungePressed).toBe(false);
    s.keyDown('KeyQ', true); expect(frame(s).lungePressed).toBe(false);
  });
  it('Space gives jumpPressed once; Shift gives sprint', () => {
    const s = new InputState(); s.keyDown('Space', false); s.keyDown('ShiftLeft', false);
    const f = frame(s); expect(f.jumpPressed).toBe(true); expect(f.sprint).toBe(true);
    expect(frame(s).jumpPressed).toBe(false);
  });
  it('S gives moveY = -1 and backHeld', () => {
    const s = new InputState(); s.keyDown('KeyS', false);
    const f = frame(s); expect(f.moveY).toBe(-1); expect(f.backHeld).toBe(true);
  });
  it('carries camYaw/camPitch', () => {
    const f = new InputState().sampleFrame(1.5, -0.4); expect([f.camYaw, f.camPitch]).toEqual([1.5, -0.4]);
  });
});

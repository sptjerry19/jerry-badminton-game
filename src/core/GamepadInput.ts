import { config } from '../game/GameConfig';
import type { PlayerIntent } from '../game/types';
import { clamp } from './math';

/** Buttons in the order of the Gamepad API's `standard` mapping, by their place on an Xbox controller. */
export const PAD_BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'] as const;
export type PadButton = typeof PAD_BUTTONS[number];
/** What is printed on the controller. */
export type PadFamily = 'xbox' | 'playstation' | 'nintendo';
/** The part of a browser's `Gamepad` that is read. */
export interface PadSnapshot {
  readonly id: string; readonly index: number; readonly mapping: string; readonly connected: boolean;
  readonly axes: readonly number[]; readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}
export interface PadPoll {
  /** Buttons that went down since the last poll. */
  readonly pressed: readonly PadButton[];
  /** Somebody is holding it: a new button, or a stick pushed well beyond drift. */
  readonly used: boolean;
  /** The controller in use has gone. True once. */
  readonly lost: boolean;
  /** A device whose buttons the browser cannot name was plugged in. True once per device. */
  readonly unsupported: boolean;
}

const familyOf = (id: string): PadFamily => /054c|dualshock|dualsense|playstation/i.test(id) ? 'playstation' : /057e|nintendo|joy-con|pro controller/i.test(id) ? 'nintendo' : 'xbox';
const isTrigger = (b: PadButton): boolean => b === 'lt' || b === 'rt';

/** A stick without its dead zone, 0 to 1 from the middle to the rim. */
function stick(x = 0, y = 0): { x: number; y: number } {
  const { deadZone, outerZone } = config.gamepad, length = Math.hypot(x, y);
  if (!(length > deadZone)) return { x: 0, y: 0 };
  const share = clamp((length - deadZone) / (outerZone - deadZone), 0, 1) / length;
  return { x: x * share, y: y * share };
}

/**
 * State of the controller in use, free of the browser: `poll` once a frame with what `navigator.getGamepads()` gave.
 * Presses and releases wait for the next `apply`, so a fixed tick misses none.
 */
export class GamepadInput {
  /** Controller in use; the labels stay with the last one. */
  family: PadFamily = 'xbox';
  /** Left and right stick, `y` down. */
  left = { x: 0, y: 0 };
  right = { x: 0, y: 0 };
  private index: number | null = null;
  private readonly down = new Map<number, Set<PadButton>>();
  private held = new Set<PadButton>();
  /** Held when the game stopped listening; they count again after they were let go. */
  private readonly blocked = new Set<PadButton>();
  private readonly pressed = new Set<PadButton>();
  private readonly released = new Set<PadButton>();
  private readonly strangers = new Set<number>();
  private cancel = false;

  isHeld(button: PadButton): boolean { return this.held.has(button); }

  /** Read every controller. The one with a new press is the one in use. */
  poll(pads: readonly (PadSnapshot | null)[]): PadPoll {
    const seen = pads.filter((p): p is PadSnapshot => Boolean(p?.connected)), usable = seen.filter(p => p.mapping === 'standard');
    const stranger = seen.find(p => p.mapping !== 'standard' && !this.strangers.has(p.index));
    if (stranger) this.strangers.add(stranger.index);
    for (const index of this.strangers) if (!seen.some(p => p.index === index)) this.strangers.delete(index);

    const lost = this.index !== null && !usable.some(p => p.index === this.index);
    if (lost) { this.clear(); this.index = null; }
    for (const index of this.down.keys()) if (!usable.some(p => p.index === index)) this.down.delete(index);

    const fresh = new Map<number, PadButton[]>();
    for (const pad of usable) {
      const before = this.down.get(pad.index) ?? new Set<PadButton>(), now = new Set(PAD_BUTTONS.filter((b, i) => this.isDown(pad, b, i, before.has(b))));
      fresh.set(pad.index, [...now].filter(b => !before.has(b)));
      this.down.set(pad.index, now);
    }
    const pad = usable.find(p => fresh.get(p.index)!.length) ?? usable.find(p => p.index === this.index) ?? (lost ? undefined : usable[0]);
    if (!pad) return { pressed: [], used: false, lost, unsupported: Boolean(stranger) };
    if (pad.index !== this.index) {
      // The press that made this the controller in use counts; what it held before does not.
      if (this.index !== null) { this.clear(); for (const b of fresh.get(pad.index)!) this.blocked.delete(b); }
      this.index = pad.index; this.family = familyOf(pad.id);
    }

    const now = this.down.get(pad.index)!;
    for (const b of this.blocked) if (!now.has(b)) this.blocked.delete(b);
    const held = new Set([...now].filter(b => !this.blocked.has(b))), pressed = [...held].filter(b => !this.held.has(b));
    for (const b of pressed) this.pressed.add(b);
    for (const b of this.held) if (!held.has(b)) this.released.add(b);
    this.held = held;
    const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes, { wakeZone } = config.gamepad;
    this.left = stick(lx, ly); this.right = stick(rx, ry);
    return { pressed, used: pressed.length > 0 || Math.hypot(lx, ly) > wakeZone || Math.hypot(rx, ry) > wakeZone, lost, unsupported: Boolean(stranger) };
  }

  /** Stop listening: pause, a menu, another window. Nothing is released, and what is still held has to be pressed anew. */
  clear(): void {
    for (const now of this.down.values()) for (const b of now) this.blocked.add(b);
    this.held.clear(); this.pressed.clear(); this.released.clear();
    this.left = { x: 0, y: 0 }; this.right = { x: 0, y: 0 };
    this.cancel = true;
  }

  /** Add the controller to what the keyboard and the mouse ask for, and use up its presses. Once per fixed tick. */
  apply(out: PlayerIntent): void {
    const { held, pressed, released, left } = this;
    if (left.x || left.y) { out.moveX = left.x; out.moveY = -left.y; }
    out.sprint ||= held.has('lb') || held.has('l3');
    out.jumpPressed ||= pressed.has('a'); out.lungePressed ||= pressed.has('b'); out.smashPressed ||= pressed.has('x');
    out.powerHeld ||= held.has('rt'); out.powerPressed ||= pressed.has('rt'); out.powerReleased ||= released.has('rt');
    out.softHeld ||= held.has('lt'); out.softPressed ||= pressed.has('lt'); out.softReleased ||= released.has('lt');
    out.backHeld ||= left.y > config.gamepad.backStick;
    out.cancel ||= this.cancel;
    pressed.clear(); released.clear(); this.cancel = false;
  }

  /** Metres the right stick moves the aim in `seconds`; `z` towards the player, as the stick reads. */
  aimShift(seconds: number): { x: number; z: number } {
    const { aimSpeed, aimCurve } = config.gamepad, { x, y } = this.right, length = Math.hypot(x, y);
    if (!length) return { x: 0, z: 0 };
    // Fine near the middle, fast at the rim. The same slider as for the mouse and for touch.
    const pace = length ** (aimCurve - 1) * seconds * config.camera.sensitivity / config.camera.baseSensitivity;
    return { x: x * pace * aimSpeed.x, z: y * pace * aimSpeed.z };
  }

  private isDown(pad: PadSnapshot, button: PadButton, at: number, before: boolean): boolean {
    const state = pad.buttons[at];
    if (!state) return false;
    return isTrigger(button) ? state.value > (before ? config.gamepad.triggerRelease : config.gamepad.triggerPress) : state.pressed;
  }
}

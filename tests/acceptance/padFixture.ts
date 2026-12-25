import type { PadButton, PadSnapshot } from '../../src/core/GamepadInput';
import { PAD_BUTTONS } from '../../src/core/GamepadInput';

/** Ids as Chrome reports them on Windows. */
export const PAD_IDS = {
  xbox: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
  playstation: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
  nintendo: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)',
} as const;

/** A controller whose sticks and buttons a test sets by hand; `value` is how far a button is pressed. */
export function fakePad(id: string = PAD_IDS.xbox, index = 0, mapping = 'standard') {
  const values = new Map<PadButton, number>(), axes = [0, 0, 0, 0];
  return {
    press(button: PadButton, value = 1) { values.set(button, value); return this; },
    release(...buttons: PadButton[]) { for (const b of buttons) values.delete(b); return this; },
    left(x: number, y: number) { axes[0] = x; axes[1] = y; return this; },
    right(x: number, y: number) { axes[2] = x; axes[3] = y; return this; },
    get snapshot(): PadSnapshot {
      return { id, index, mapping, connected: true, axes: [...axes],
        buttons: PAD_BUTTONS.map(b => { const value = values.get(b) ?? 0; return { value, pressed: value > 0 }; }) };
    },
  };
}

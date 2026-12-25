import { GamepadInput, type PadButton } from '../core/GamepadInput';
import { config } from '../game/GameConfig';
import { PadNavigator } from './PadNavigator';
import { padLabels, padNames, type PadLabels } from './padLabels';
import './gamepad.css';

export interface PadHost {
  /** Something with buttons to press is open; otherwise the controller plays. */
  inMenu(): boolean;
  /** A button went down on court. */
  command(button: PadButton): void;
  /** The player took up the controller (its labels) or put it down for something else (null). */
  changed(labels: PadLabels | null): void;
  /** The controller in use was unplugged or ran out of power. */
  lost(): void;
}
/** Mouse movement in a menu, in pixels, that means the hand is on the mouse again. */
const MOUSE_TAKES_OVER = 6;

/** Reads controllers every frame and knows whether one is in use: on court it plays, in menus it moves the focus. */
export class PadControl {
  readonly input = new GamepadInput();
  private readonly nav: PadNavigator;
  private readonly note = document.createElement('p');
  private readonly events = new AbortController();
  private labels: PadLabels | null = null;
  private last = 0;
  private noteTimer?: ReturnType<typeof setTimeout>;

  constructor(root: HTMLElement, private readonly host: PadHost) {
    this.nav = new PadNavigator(root);
    this.note.className = 'jb-pad-note'; this.note.setAttribute('role', 'status'); this.note.hidden = true; root.append(this.note);
    const options = { signal: this.events.signal, capture: true };
    // Our own Escape and clicks are not trusted, so they never look like another device.
    addEventListener('pointerdown', e => { if (e.isTrusted) this.release(); }, options);
    addEventListener('keydown', e => { if (e.isTrusted && this.host.inMenu()) this.release(); }, options);
    addEventListener('mousemove', e => { if (e.isTrusted && Math.hypot(e.movementX, e.movementY) > MOUSE_TAKES_OVER && this.host.inMenu()) this.release(); }, options);
    // Capturing also hears every button that loses the focus.
    addEventListener('blur', e => { if (e.target === window) this.clear(); }, options);
  }
  /** The controller is what the player uses now. */
  get active(): boolean { return this.labels !== null; }
  get names(): PadLabels | null { return this.labels; }

  /** Call once per display frame, before the simulation. */
  poll(now: number): void {
    const seconds = Math.min((now - this.last) / 1000, config.physics.maxFrameDt); this.last = now;
    // Another window has the player's attention, and may be using the same controller.
    // Its buttons are still followed, so one held from there does not count as pressed here.
    if (!document.hasFocus()) { if (this.input.poll(pads()).lost) this.release(); this.input.clear(); return; }
    const { pressed, used, lost, unsupported } = this.input.poll(pads());
    if (unsupported) this.say('Trình duyệt chưa nhận đúng loại tay cầm này. Hãy thử chế độ XInput hoặc nối bằng cáp USB.');
    if (lost && this.active) { this.release(); this.say('Tay cầm đã ngắt kết nối.'); this.host.lost(); return; }
    const labels = padLabels[this.input.family], menu = this.host.inMenu();
    if (used && this.labels !== labels) {
      const fresh = !this.active;
      this.labels = labels; document.body.classList.add('jb-gamepad'); this.host.changed(labels);
      if (fresh) {
        const silent = navigator.userActivation?.hasBeenActive === false;
        this.say(`Đang dùng tay cầm ${padNames[this.input.family]}.${silent ? ' Bấm một phím hoặc bấm chuột một lần để bật tiếng.' : ''}`);
        // In a menu the first press only shows where the focus is.
        if (menu && this.nav.focusDefault()) { this.nav.settle(this.input, now); return; }
      }
    }
    if (!this.active) return;
    if (menu) this.nav.update(this.input, pressed, now, seconds);
    else for (const button of pressed) this.host.command(button);
  }
  /** Drop what is held or waiting, when the screen changes. */
  clear(): void { this.input.clear(); this.nav.reset(); }
  dispose(): void { this.events.abort(); clearTimeout(this.noteTimer); this.note.remove(); document.body.classList.remove('jb-gamepad'); }

  private release(): void {
    if (!this.active) return;
    this.labels = null; this.clear(); document.body.classList.remove('jb-gamepad'); this.host.changed(null);
  }
  private say(text: string): void {
    this.note.textContent = text; this.note.hidden = false;
    clearTimeout(this.noteTimer); this.noteTimer = setTimeout(() => { this.note.hidden = true; }, config.gamepad.noteMs);
  }
}
/** Empty where the browser has no controllers or the page may not read them. */
function pads(): readonly (Gamepad | null)[] { try { return navigator.getGamepads?.() ?? []; } catch { return []; } }

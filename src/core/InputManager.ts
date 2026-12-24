import { InputState } from './InputState';

export type UiKey = 'KeyR' | 'KeyB' | 'KeyH' | 'F3' | 'Escape'
  | 'Digit1' | 'Digit2' | 'Digit3' | 'Digit4' | 'Digit5';
const UI_KEYS = new Set<string>(['KeyR', 'KeyB', 'KeyH', 'F3', 'Escape', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']);
const PREVENT = new Set(['F3', 'Space', 'Tab']);

export class InputManager {
  readonly state = new InputState();
  private dx = 0; private dy = 0; private wheel = 0;
  private uiCbs = new Map<string, Array<() => void>>();
  private lockCbs: Array<(locked: boolean) => void> = [];
  private refusedCbs: Array<() => void> = [];

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.pointerLocked && (e.code === 'Tab' || (e.target instanceof Element && e.target.closest('.jb-menu')))) return;
      if (PREVENT.has(e.code)) e.preventDefault();
      this.state.keyDown(e.code, e.repeat);
      if (!e.repeat && UI_KEYS.has(e.code)) this.uiCbs.get(e.code)?.forEach((cb) => cb());
    });
    window.addEventListener('keyup', (e) => this.state.keyUp(e.code));
    window.addEventListener('mousedown', (e) => { if (this.pointerLocked) { e.preventDefault(); this.state.mouseDown(e.button); } });
    window.addEventListener('mouseup', (e) => this.state.mouseUp(e.button));
    window.addEventListener('mousemove', (e) => { if (this.pointerLocked) { this.dx += e.movementX; this.dy += e.movementY; } });
    window.addEventListener('wheel', (e) => { if (this.pointerLocked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => this.state.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.state.clear(); });
    document.addEventListener('pointerlockchange', () => {
      const locked = this.pointerLocked;
      if (!locked) this.state.clear();
      this.lockCbs.forEach((cb) => cb(locked));
    });
    document.addEventListener('pointerlockerror', () => this.refusedCbs.forEach((cb) => cb()));
  }

  get pointerLocked(): boolean { return document.pointerLockElement === this.canvas; }
  requestPointerLock(): void { void this.canvas.requestPointerLock(); }
  onPointerLockChange(cb: (locked: boolean) => void): void { this.lockCbs.push(cb); }
  /** The browser refused the lock: no permission, or asked too soon after Esc. */
  onPointerLockRefused(cb: () => void): void { this.refusedCbs.push(cb); }
  onUiKey(code: UiKey, cb: () => void): void {
    const l = this.uiCbs.get(code) ?? []; l.push(cb); this.uiCbs.set(code, l);
  }
  consumeMouseDelta(): { dx: number; dy: number; wheel: number } {
    const r = { dx: this.dx, dy: this.dy, wheel: this.wheel };
    this.dx = this.dy = this.wheel = 0;
    return r;
  }
}

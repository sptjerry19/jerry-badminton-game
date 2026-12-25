import type { GamepadInput, PadButton } from '../core/GamepadInput';
import { config } from '../game/GameConfig';

export type PadDirection = 'up' | 'down' | 'left' | 'right';
export interface Box { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

/** Being out of line costs this many times its distance, so a row or a column is followed to its end first. */
const ACROSS = 5;
/** Edges may overlap by this many pixels and still count as one after the other. */
const SLACK = 4;
/** Index of the box to go to from `from`, or -1 when nothing lies that way. Only what starts beyond the middle of `from` counts. */
export function pickNext(from: Box, boxes: readonly Box[], way: PadDirection): number {
  const flat = way === 'left' || way === 'right', sign = way === 'left' || way === 'up' ? -1 : 1;
  /** Near edge, far edge and the two sides, seen along the way. */
  const turn = (b: Box) => { const [lo, hi, a, z] = flat ? [b.left, b.right, b.top, b.bottom] : [b.top, b.bottom, b.left, b.right]; return sign > 0 ? { near: lo, far: hi, a, z } : { near: -hi, far: -lo, a, z }; };
  const here = turn(from), middle = (here.a + here.z) / 2;
  let best = -1, least = Infinity;
  boxes.forEach((box, i) => {
    const b = turn(box), along = b.near - here.far;
    if (box === from || along < -SLACK && (b.near + b.far) / 2 <= here.far) return;
    const across = Math.max(0, b.a - here.z, here.a - b.z), cost = Math.max(0, along) + across * ACROSS + Math.abs((b.a + b.z) / 2 - middle) * .05;
    if (cost < least) { least = cost; best = i; }
  });
  return best;
}

/** The 3D preview in the lobby takes the focus for its keys, but there is nothing on it to press. */
const CONTROLS = 'button,select,a[href],input:not([type=hidden]),textarea,summary,[tabindex]:not([tabindex="-1"],canvas)';
/** Never something that spends coins. */
const DEFAULTS = '.jb-play-entry,.jb-primary:not(.jb-checkout *)';
/** What opens on top of a screen takes the focus. */
const PANELS = 'dialog[open],.jb-community-drawer:not([hidden])';
/** Ways back a menu may offer, by class or by what the button says. */
const BACK_CLASS = '.jb-return', BACK_TEXT = /^(❮|‹|×|✕|Quay lại|Tiếp tục|Đóng|Xong|Về menu|Về sảnh|Bỏ qua \/ về .+)$/;
const isToggle = (el: Element): el is HTMLInputElement => el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio');

/** Moves the browser's focus through whatever menu is on screen, so no menu has to know about controllers. */
export class PadNavigator {
  private way: PadDirection | null = null;
  private again = 0;
  private looked = -Infinity;
  /** Where the focus was last seen, and in which panel. */
  private last: Box | null = null;
  private panel: Element | null = null;

  constructor(private readonly root: HTMLElement) {}

  /** One frame in a menu. `now` in milliseconds. */
  update(input: GamepadInput, pressed: readonly PadButton[], now: number, seconds: number): void {
    this.keepFocus(now);
    const way = this.direction(input);
    if (way !== this.way) { this.way = way; this.again = now + config.gamepad.repeatDelayMs; if (way) this.go(way); }
    else if (way && now >= this.again) { this.again = now + config.gamepad.repeatMs; this.go(way); }
    if (input.right.y) this.scroll(input.right.y * config.gamepad.scrollSpeed * seconds);
    if (pressed.includes('a')) this.press();
    else if (pressed.includes('b')) this.back();
  }
  /** Take the direction held now as already followed: it was the press that brought the controller in. */
  settle(input: GamepadInput, now: number): void { this.way = this.direction(input); this.again = now + config.gamepad.repeatDelayMs; }
  /** Forget a held direction, when another screen opens. */
  reset(): void { this.way = null; this.looked = -Infinity; this.last = null; this.panel = null; }
  /** Put the focus on something that can be pressed. True when it had to be moved. */
  focusDefault(): boolean {
    const all = this.controls();
    if (all.includes(document.activeElement as HTMLElement)) return false;
    const panel = this.openPanel(), inside = panel ? all.filter(el => panel.contains(el)) : [], pool = inside.length ? inside : all;
    // A list that was drawn anew lost its button: stay in the same place. On a new screen or panel start with its main button.
    const first = this.last && panel === this.panel ? nearest(this.last, pool) : pool.find(el => el.matches(DEFAULTS)) ?? pool[0];
    this.panel = panel;
    if (first) this.focus(first);
    return Boolean(first);
  }

  /** D-pad, or the left stick pushed mostly one way. */
  private direction(input: GamepadInput): PadDirection | null {
    const held = (['up', 'down', 'left', 'right'] as const).find(b => input.isHeld(b)), { x, y } = input.left;
    if (held || Math.hypot(x, y) < config.gamepad.wakeZone) return held ?? null;
    return Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
  }
  private keepFocus(now: number): void {
    const at = document.activeElement;
    // Menus put the focus on a heading, or lose it with a button that went away. Looking for all controls every frame would be slow.
    if (at instanceof HTMLElement && at.matches(CONTROLS) && at.checkVisibility()) {
      const panel = this.openPanel();
      if (!panel || panel === this.panel || panel.contains(at)) { this.last = boxOf(at); this.panel = panel; return; }
      at.blur();
    }
    if (now - this.looked < config.gamepad.repeatMs) return;
    this.looked = now; this.focusDefault();
  }
  private openPanel(): Element | null { return [...document.querySelectorAll(PANELS)].filter(el => el.checkVisibility()).pop() ?? null; }
  private go(way: PadDirection): void {
    const at = document.activeElement as HTMLElement | null, flat = way === 'left' || way === 'right';
    if (flat && at instanceof HTMLInputElement && at.type === 'range') { this.slide(at, way === 'right' ? 1 : -1); return; }
    if (flat && at instanceof HTMLSelectElement) { this.choose(at, way === 'right' ? 1 : -1); return; }
    const all = this.controls();
    if (!at || !all.includes(at)) { this.focusDefault(); return; }
    const others = all.filter(el => el !== at), next = pickNext(boxOf(at), others.map(boxOf), way);
    if (next >= 0) this.focus(others[next]!);
  }
  private press(): void {
    const at = document.activeElement as HTMLElement | null;
    if (!at || !this.root.contains(at)) return;
    if (at instanceof HTMLSelectElement) this.choose(at, 1, true); else at.click();
  }
  /** One step back, as Escape does it; where nobody listens to that, the button that says so. */
  back(): void {
    const dialog = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].pop(), at = document.activeElement;
    const from = at && at !== document.body && (!dialog || dialog.contains(at)) ? at : dialog ?? this.controls()[0] ?? this.root, before = this.picture();
    const escape = (type: string) => new KeyboardEvent(type, { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
    const handled = !from.dispatchEvent(escape('keydown')); from.dispatchEvent(escape('keyup'));
    if (handled || this.picture() !== before) return;
    if (dialog) { if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close(); return; }
    const all = this.controls();
    (all.find(el => el.matches(BACK_CLASS)) ?? all.find(el => BACK_TEXT.test((el.textContent ?? '').trim()) || el.ariaLabel === 'Quay lại' || el.ariaLabel === 'Đóng'))?.click();
  }
  private picture(): string { return [this.root.dataset.view, document.querySelectorAll('dialog[open]').length, this.controls().length].join(); }

  private slide(input: HTMLInputElement, sign: number): void {
    const step = Number(input.step) || 1, span = Number(input.max) - Number(input.min), before = input.value;
    const steps = Math.max(1, Math.round(span / step / config.gamepad.sliderSteps));
    if (sign > 0) input.stepUp(steps); else input.stepDown(steps);
    if (input.value !== before) tell(input);
  }
  private choose(select: HTMLSelectElement, sign: number, round = false): void {
    const { options } = select, open = [...options].filter(o => !o.disabled && !o.hidden), at = open.indexOf(options[select.selectedIndex]!) + sign;
    const next = open[round ? (at + open.length) % open.length : at];
    if (next && !next.selected) { select.selectedIndex = next.index; tell(select); }
  }
  private focus(el: HTMLElement): void { el.focus({ preventScroll: true }); (isToggle(el) ? el.closest('label') ?? el : el).scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  private scroll(pixels: number): void {
    const at = document.activeElement, box = scroller(at && this.root.contains(at) && at !== this.root ? at : null) ?? scroller(document.elementFromPoint(innerWidth / 2, innerHeight / 2));
    box?.scrollBy(0, pixels);
  }
  /** Everything that a mouse could press now. What lies under a dialog or a drawer is left out by itself. */
  private controls(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(CONTROLS)].filter(el => !(el as HTMLButtonElement).disabled && el.checkVisibility({ visibilityProperty: true }) && reachable(el));
  }
}

/** Radio buttons and switches are often drawn by their label. */
function boxOf(el: HTMLElement): DOMRect { return (isToggle(el) ? el.closest('label') ?? el : el).getBoundingClientRect(); }
function nearest(to: Box, all: readonly HTMLElement[]): HTMLElement | undefined {
  let best: HTMLElement | undefined, least = Infinity;
  for (const el of all) {
    const b = boxOf(el), far = Math.hypot(b.left + b.right - to.left - to.right, b.top + b.bottom - to.top - to.bottom);
    if (far < least) { least = far; best = el; }
  }
  return best;
}
function tell(el: HTMLElement): void { for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true })); }
function scroller(el: Element | null): Element | null {
  for (; el && el !== document.documentElement; el = el.parentElement) if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  return null;
}
/** On top at its middle, or only scrolled out of sight inside a box that is. */
function reachable(el: HTMLElement): boolean {
  const box = boxOf(el);
  if (!box.width || !box.height) return false;
  const inner = scroller(el.parentElement), frame = inner?.getBoundingClientRect(), x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2;
  const onTop = (px: number, py: number, owner: Element) => { const hit = document.elementFromPoint(px, py); return Boolean(hit && (owner.contains(hit) || el.closest('label')?.contains(hit))); };
  if (inner && frame && (y < frame.top || y > frame.bottom)) return onTop((frame.left + frame.right) / 2, (frame.top + frame.bottom) / 2, inner);
  return onTop(x, y, el);
}

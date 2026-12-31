import { icon } from '../ui/Visuals';
import { safeMediaUrl } from './links';

type Child = Node | string | null | false | undefined;
/** Build an element. Strings become text, never markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((child): child is Node | string => Boolean(child)));
  return node;
}
export function button(label: string, action: () => void, className = ''): HTMLButtonElement {
  const node = h('button', className, label);
  node.type = 'button'; node.onclick = action;
  return node;
}
const PICTURE = '<svg class="jb-symbol" aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M1 3h22v18H1zM3 5v11l5-6 5 6 3-3 5 5V5zm13 1a2 2 0 1 1 0 4 2 2 0 0 1 0-4"/></svg>';
/** One of the game's own drawings. */
export function symbol(id: Parameters<typeof icon>[0] | 'picture'): HTMLElement {
  const node = h('span', 'jb-social-icon');
  node.ariaHidden = 'true'; node.innerHTML = id === 'picture' ? PICTURE : icon(id);
  return node;
}
/** Round picture that falls back to the first letter of the name. */
export function avatar(name: string, picture: string | null): HTMLElement {
  const node = h('span', 'jb-avatar', Array.from(name.trim())[0]?.toLocaleUpperCase('vi') ?? '?'), url = safeMediaUrl(picture, location.origin);
  node.ariaHidden = 'true';
  if (url) {
    const image = h('img');
    image.alt = ''; image.referrerPolicy = 'no-referrer'; image.decoding = 'async';
    image.onerror = () => image.remove();
    image.src = url;
    node.append(image);
  }
  return node;
}
/** Copy text; false when the browser does not allow it. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* Not offered on pages without HTTPS; the older way still works there. */ }
  const field = h('textarea', 'jb-sr', text), focused = document.activeElement;
  // Inside the open menu, or the browser would not select it.
  (focused?.parentElement ?? document.body).append(field);
  field.select();
  let copied = false;
  try { copied = document.execCommand('copy'); } catch { /* Left to the player. */ }
  field.remove();
  if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  return copied;
}
/** Key press that belongs to an input method, such as Enter accepting a Vietnamese word. */
export const isComposing = (event: KeyboardEvent): boolean => event.isComposing || event.keyCode === 229;

/** Side panel of the lobby. Place `el` inside a `.jb-menu`; keys typed in it never reach the game. */
export class Drawer {
  readonly el = h('aside', 'jb-community-drawer jb-social-drawer');
  protected readonly body = h('div', 'jb-social-body');
  protected readonly back = button('❮', () => this.goBack(), 'jb-social-back');
  /** Spoken and shown result of the last action. */
  private readonly notice = h('p', 'jb-social-notice');
  private readonly heading = h('h2');
  private readonly events = new AbortController();
  private readonly held = new Set<string>();
  private opener: Element | null = null;

  constructor(private readonly onClose: () => void) {
    const close = button('×', () => this.close());
    close.ariaLabel = 'Đóng'; this.back.ariaLabel = 'Quay lại'; this.back.hidden = true;
    this.heading.tabIndex = -1; this.notice.setAttribute('role', 'status');
    this.el.hidden = true;
    this.el.append(h('header', 'jb-community-heading', this.back, this.heading, close), this.notice, this.body);
    this.el.addEventListener('keydown', event => {
      event.stopPropagation(); this.held.add(event.code);
      if (event.key === 'Escape' && !isComposing(event) && !event.defaultPrevented) { event.preventDefault(); this.close(); }
    });
    // A key pressed before the drawer took focus still has to be released in the game.
    this.el.addEventListener('keyup', event => { if (this.held.delete(event.code)) event.stopPropagation(); });
    // The game cancels context menus everywhere, which would also block pasting here.
    this.el.addEventListener('contextmenu', event => event.stopPropagation());
    const fit = () => this.fit(), view = window.visualViewport;
    for (const name of ['resize', 'scroll']) view?.addEventListener(name, fit, { signal: this.events.signal });
  }
  get isOpen(): boolean { return !this.el.hidden; }
  close(): void {
    if (this.el.hidden) return;
    const focused = this.el.contains(document.activeElement);
    if (focused) (document.activeElement as HTMLElement).blur();
    this.el.hidden = true;
    this.closed();
    // The lobby may have been drawn anew meanwhile, with another button in its place.
    const { opener } = this, key = opener instanceof HTMLElement && !opener.isConnected ? opener.dataset.a : undefined;
    const target = key ? document.querySelector(`.jb-menu:not([hidden]) [data-a="${CSS.escape(key)}"]`) : opener;
    if (focused && target instanceof HTMLElement && target.isConnected) target.focus({ preventScroll: true });
    this.onClose();
  }
  dispose(): void { this.events.abort(); this.el.remove(); }

  protected reveal(): void {
    if (this.el.hidden) this.opener = document.activeElement;
    this.el.hidden = false;
    this.fit();
    this.heading.focus({ preventScroll: true });
  }
  protected setTitle(title: string): void { this.heading.textContent = title; this.el.ariaLabel = title; }
  protected say(text: string): void { this.notice.textContent = text; }
  protected goBack(): void {}
  /** Stop work that only matters while the drawer is visible. */
  protected closed(): void {}
  /** Stay above an on-screen keyboard, which covers the page without resizing it. */
  private fit(): void {
    const view = window.visualViewport;
    if (!view || this.el.hidden) return;
    this.el.style.setProperty('--view-top', view.offsetTop + 'px');
    this.el.style.setProperty('--view-height', view.height + 'px');
    this.el.classList.toggle('is-short', view.height < 500);
    this.el.classList.toggle('is-tiny', view.height < 280);
  }
}

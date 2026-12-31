import { gameApi, gameErrorText, type GameClient } from '../online/gameApi';
import type { Social } from '../social';
import { JbamError } from '../social/JbamClient';
import { button, h, isComposing, symbol } from '../social/dom';
import { hubSections, type HubSection, type Mounted } from './hubSections';
import { iconButton } from './NightParts';
import './style.css';
import './arena.css';
import './community.css';
import './online.css';
import './hub.css';

export interface GameHubActions {
  /** Show the sign-in form over the hub. */
  signIn(): void;
  /** Somebody signed in while the hub was open. */
  signedIn(): void;
  /** Enter the online room with this code. */
  join(code: string): void;
  /** Go back to the lobby. */
  back(): void;
}

/** One lobby screen for everything around online matches. Each part is a section of `hubSections`, loaded when it is first opened. */
export class GameHub {
  /** In the page only while the hub is shown. */
  readonly el = h('section', 'jb-menu jb-night jb-online jb-hub');
  private readonly heading = h('h1', '', 'Khu online');
  private readonly nav = h('nav');
  /** Spoken and shown result of the last action. */
  private readonly notice = h('p', 'jb-online-notice');
  private readonly body = h('div', 'jb-hub-body');
  private readonly api: GameClient;
  private readonly held = new Set<string>();
  private readonly stop: () => void;
  private section: string;
  private params: Record<string, string> = {};
  private mounted: Mounted | void = undefined;
  /** Changes with everything shown in `body`, so what arrives late is dropped. */
  private turn = 0;
  /** What the sections with `offered` answered for `askedFor`. */
  private readonly offers = new Map<string, boolean>();
  private askedFor: number | null = null;
  /** Who the body was built for: an account, or why there is none. */
  private shownFor: number | 'signed-out' | 'checking' | null = null;

  constructor(private readonly parent: HTMLElement, private readonly social: Social, private readonly actions: GameHubActions, private readonly sections: readonly HubSection[] = hubSections) {
    this.api = gameApi(social.matches);
    this.section = sections[0].id;
    this.el.hidden = true;
    this.heading.tabIndex = -1; this.nav.ariaLabel = 'Mục của khu online';
    this.notice.setAttribute('role', 'status');
    const back = iconButton('back', 'back', 'Quay lại', () => this.actions.back(), 'jb-return');
    this.el.append(h('div', 'jb-page jb-full jb-online-card jb-hub-card', h('div', 'bar', back, this.heading), h('div', 'jb-hub-columns', this.nav, h('div', 'jb-hub-main', this.notice, this.body))));
    // Nothing typed or pressed here is meant for the game.
    this.el.addEventListener('keydown', event => {
      event.stopPropagation(); this.held.add(event.code);
      if (event.key === 'Escape' && !event.repeat && !event.defaultPrevented && !isComposing(event)) { event.preventDefault(); this.actions.back(); }
    });
    // A key pressed before the hub took focus still has to be released in the game.
    this.el.addEventListener('keyup', event => { if (this.held.delete(event.code)) event.stopPropagation(); });
    // The game cancels context menus everywhere, which would also block pasting here.
    this.el.addEventListener('contextmenu', event => event.stopPropagation());
    this.stop = social.session.subscribe(() => this.follow());
  }
  /** Show the hub at the section open last, or at `sectionId`. */
  show(sectionId = this.section, params: Record<string, string> = {}): void {
    this.parent.append(this.el);
    this.el.hidden = false;
    this.ask();
    this.open(sectionId, params);
    this.heading.focus({ preventScroll: true });
  }
  hide(): void {
    if (this.el.hidden) return;
    this.clear();
    // A hidden button keeps focus until the next frame, so a second Enter would press it again.
    if (this.el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.shownFor = null; this.held.clear();
    this.el.hidden = true;
    this.el.remove();
  }
  dispose(): void { this.stop(); this.hide(); }

  private open(sectionId: string, params: Record<string, string> = {}): void {
    if (!this.sections.some(s => s.id === sectionId)) throw new Error(`No hub section "${sectionId}"`);
    this.section = sectionId; this.params = params;
    this.paint();
  }
  /** Sign-in, sign-out or another account; a new name or picture changes nothing here. */
  private follow(): void {
    if (this.el.hidden || this.who() === this.shownFor) return;
    this.ask();
    this.paint();
    if (typeof this.shownFor !== 'number') return;
    this.actions.signedIn();
    this.heading.focus({ preventScroll: true });
  }
  private who(): number | 'signed-out' | 'checking' { const { status, user } = this.social.session.state; return user?.id ?? (status === 'checking' ? 'checking' : 'signed-out'); }
  /** Ask who may see what. Until the answer, and when there is none, the last one for the same member holds. */
  private ask(): void {
    const who = this.who();
    if (typeof who !== 'number') return;
    if (who !== this.askedFor) { this.offers.clear(); this.askedFor = who; }
    for (const section of this.sections) section.offered?.(this.api).then(yes => {
      if (who !== this.askedFor) return;
      this.offers.set(section.id, yes);
      if (this.shownFor !== who) return;
      if (yes || section.id !== this.section) this.paintNav(); else this.paint();
    }, () => {});
  }
  private has(section: HubSection): boolean { return !section.offered || this.offers.get(section.id) === true; }
  private paintNav(): void {
    // The buttons stay, so the pressed one keeps its focus.
    if (this.nav.childElementCount !== this.sections.length) this.nav.replaceChildren(...this.sections.map(s => button(s.title, () => this.open(s.id))));
    this.sections.forEach((s, n) => {
      const entry = this.nav.children[n] as HTMLElement;
      if (!this.has(s) && entry === document.activeElement) this.heading.focus({ preventScroll: true });
      entry.ariaCurrent = s.id === this.section ? 'page' : null; entry.hidden = !this.has(s);
    });
  }
  private paint(): void {
    if (!this.has(this.sections.find(s => s.id === this.section)!)) { this.section = this.sections[0].id; this.params = {}; }
    const who = this.shownFor = this.who(), held = document.activeElement, inBody = this.body.contains(held);
    this.clear();
    this.nav.hidden = typeof who !== 'number';
    // Focus on something that goes away would leave the hub, and Escape with it.
    if (inBody || this.nav.hidden && this.nav.contains(held)) this.heading.focus({ preventScroll: true });
    this.paintNav();
    if (typeof who === 'number') void this.mount();
    else if (who === 'checking') this.message(null, 'Đang kiểm tra đăng nhập…');
    else this.message('users', 'Đăng nhập Jbam để xem hồ sơ và các hoạt động online.', button('Đăng nhập', () => this.actions.signIn(), 'jb-primary'));
  }
  private async mount(): Promise<void> {
    const turn = this.turn, current = () => turn === this.turn, { title, load } = this.sections.find(s => s.id === this.section)!, user = this.social.session.user!;
    this.message(null, 'Đang tải…');
    const host = h('section', 'jb-hub-section');
    host.ariaLabel = title;
    try {
      const panel = await load();
      if (!current()) return;
      const mounted = await panel.mount(host, { api: this.api, user, params: this.params,
        say: (text, error = false) => { if (current()) this.say(text, error); }, open: (id, params) => { if (current()) this.open(id, params); },
        join: code => { if (current()) this.actions.join(code); } });
      if (!current()) { mounted?.dispose?.(); return; }
      this.mounted = mounted;
      this.body.replaceChildren(host);
    } catch (error) {
      // Anything else is a bug of the section or a part of the game that did not load.
      if (!(error instanceof JbamError)) console.error(error);
      if (!current()) return;
      this.message('screen', gameErrorText(error), button('Thử lại', () => this.paint(), 'jb-primary'));
    }
  }
  private clear(): void {
    this.turn++;
    this.mounted?.dispose?.(); this.mounted = undefined;
    this.say(''); this.body.replaceChildren();
  }
  private say(text: string, error = false): void { this.notice.textContent = text; this.notice.classList.toggle('is-error', error); }
  /** Without an `art` it is something to wait for. */
  private message(art: 'users' | 'screen' | null, text: string, ...more: HTMLElement[]): void {
    const line = h('p', '', text);
    line.setAttribute('role', 'status');
    this.body.replaceChildren(h('div', 'jb-online-message', art ? symbol(art) : h('i', 'jb-online-spinner'), line, ...more));
  }
}

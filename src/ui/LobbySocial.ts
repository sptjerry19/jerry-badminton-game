import type { Social } from '../social';
import type { Person } from '../social/SocialApi';
import { avatar, h } from '../social/dom';
import { BackGuard } from './BackGuard';
import type { AccountPanel } from './AccountPanel';
import type { CommunityKind, CommunityPanel } from './CommunityPanel';

export interface LobbySocialActions {
  /** Open the profile kept on this device. */
  profiles(): void;
  /** Enter the match room of an invite. */
  joinRoom(code: string): void;
  /** Make or reuse a room for a friend and return its code; null when cancelled. Without it "Mời đấu" is hidden. */
  roomFor?(friend: Person): Promise<string | null>;
  /** A drawer could not be loaded. */
  failed(text: string): void;
}
/** Lobby buttons this class fills in and marks. It answers only `login`; the menu decides where the others lead. */
export interface LobbySocialButtons { profile: HTMLElement; login: HTMLElement; friends: HTMLElement; messages: HTMLElement; /** Opens the two above; it is marked while one of them has something new. */ community: HTMLElement }
interface Panels { account: AccountPanel; community: CommunityPanel }
const OFFERED_KEY = 'badminton.sync.offered.';

/** The lobby's Jbam side: account in the header, badges, and the drawers, which load at first use. */
export class LobbySocial {
  private panels?: Panels;
  private loading?: Promise<Panels>;
  /** Changes with every open or close, so a drawer that loads late does not appear over something else. */
  private turn = 0;
  private asked = 0;
  private userId: number | null = null;
  private local = { name: '', picture: '' };
  private face = '';
  /** Menu that holds the drawers now. */
  private place: HTMLElement;
  private readonly stop = new AbortController();
  private readonly guard = new BackGuard(() => this.isOpen, () => this.close());

  /** `card` is the lobby's menu; drawers are placed inside it. */
  constructor(private readonly card: HTMLElement, private readonly social: Social,
    private readonly buttons: LobbySocialButtons, private readonly actions: LobbySocialActions) {
    this.place = card;
    const { signal } = this.stop;
    buttons.login.onclick = () => this.openAccount();
    const stops = [
      social.session.subscribe(() => this.refresh()),
      social.player.subscribe(() => this.refresh()),
      social.sync.subscribe(() => this.offerImport()),
      social.economy.subscribe(() => this.offerImport()),
      social.realtime.onCounts(() => this.showUnread()),
      social.realtime.subscribe(({ type }) => { if (type === 'NotificationChanged' || type === 'resync') void this.countRequests(); }),
    ];
    signal.addEventListener('abort', () => { for (const end of stops) end(); });
    // Drawers handle Escape themselves; this is for when the focus is on the lobby behind them.
    window.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.defaultPrevented && this.isOpen && !this.menu.querySelector('dialog[open]')) { event.preventDefault(); this.close(); }
    }, { signal });
  }
  /** A drawer is showing. */
  get isOpen(): boolean { return Boolean(this.panels && (this.panels.account.isOpen || this.panels.community.isOpen)); }
  /** Show the lobby header again, with the local profile used while signed out. */
  show(local: { name: string; picture: string }): void {
    this.local = local;
    this.refresh();
    void this.countRequests();
  }
  /** Keep the drawers, also an open one, over another menu; null brings them back to the lobby. */
  moveTo(menu: HTMLElement | null): void {
    const place = menu ?? this.card;
    if (place === this.place) return;
    this.place = place;
    if (this.panels) place.append(this.panels.account.el, this.panels.community.el);
  }
  /** Sign in, or see the signed-in account. */
  openAccount(): void { void this.open(({ account, community }) => { community.close(); account.open(); }); }
  /** Open the friends or messages drawer, or close it when it already shows. */
  toggle(kind: CommunityKind): void { void this.open(({ account, community }) => { account.close(); community.toggle(kind); }); }
  /** Close whichever drawer is open, and drop one that is still loading. */
  close(): void {
    this.turn++;
    this.panels?.account.close(); this.panels?.community.close();
  }
  dispose(): void {
    this.turn++;
    this.stop.abort(); this.guard.dispose();
    this.panels?.account.dispose(); this.panels?.community.dispose();
  }

  private get menu(): HTMLElement { return this.place.closest<HTMLElement>('.jb-menu')!; }
  private get visible(): boolean { return !this.menu.hidden; }
  private async open(show: (panels: Panels) => void): Promise<void> {
    const turn = ++this.turn, current = () => turn === this.turn && this.visible && !this.stop.signal.aborted;
    try {
      const panels = this.panels ??= await (this.loading ??= this.load());
      if (!current()) return;
      show(panels);
      this.guard.update();
    } catch {
      this.loading = undefined;
      if (current()) this.actions.failed('Chưa mở được phần này. Kiểm tra mạng rồi thử lại.');
    }
  }
  /** The panels must not import arena.css: sharing it with a lazy chunk moves it ahead of the lobby's other styles in the build. */
  private async load(): Promise<Panels> {
    const [{ AccountPanel }, { CommunityPanel }] = await Promise.all([import('./AccountPanel'), import('./CommunityPanel')]);
    const { roomFor } = this.actions, closed = () => { this.guard.update(); void this.countRequests(); };
    return {
      account: new AccountPanel(this.place, this.social, { localProfile: () => this.actions.profiles(), closed }),
      community: new CommunityPanel(this.place, this.social, {
        signIn: () => this.openAccount(), closed,
        joinRoom: code => { this.close(); this.actions.joinRoom(code); },
        requests: count => { this.asked++; this.showRequests(count); },
        ...(roomFor && { roomFor: friend => roomFor(friend) }),
      }),
    };
  }

  private refresh(): void {
    const { state: { status }, user } = this.social.session, { profile, login } = this.buttons, shown = user && (this.social.player.current ?? user);
    const name = shown?.name ?? this.local.name, face = JSON.stringify([user?.id, name, shown ? shown.avatar : this.local.picture]);
    login.hidden = status !== 'signed-out';
    profile.querySelector(':scope>span')!.textContent = name;
    if (face !== this.face) {
      this.face = face;
      let picture: HTMLElement;
      if (shown) picture = avatar(name, shown.avatar);
      else { picture = h('img'); (picture as HTMLImageElement).alt = ''; (picture as HTMLImageElement).src = this.local.picture; }
      profile.querySelector('i')!.replaceChildren(picture);
    }
    if ((user?.id ?? null) !== this.userId) {
      this.userId = user?.id ?? null;
      this.badge(this.buttons.friends, '', '');
      void this.countRequests();
    }
    this.showUnread();
    this.offerImport();
  }
  private showUnread(): void {
    const { messages } = this.social.realtime.counts;
    this.badge(this.buttons.messages, messages ? messages > 99 ? '99+' : String(messages) : '', 'tin chưa đọc');
  }
  /** Jbam's counts mix every kind of notification, so waiting requests are counted from their list. */
  private async countRequests(): Promise<void> {
    const asked = ++this.asked, { userId } = this;
    // Several reasons to ask in one turn need one request.
    await null;
    if (userId === null || !this.visible || asked !== this.asked) return;
    try {
      const { items, more } = await this.social.api.people('received');
      if (asked === this.asked && userId === this.userId) this.showRequests(items.length ? items.length + (more ? '+' : '') : '');
    } catch { /* Keep the last number; the next event asks again. */ }
  }
  private showRequests(count: string): void { this.badge(this.buttons.friends, count, 'lời mời kết bạn'); }
  private badge(button: HTMLElement, count: string, meaning: string): void {
    const node = button.querySelector('b')!;
    node.textContent = count; node.hidden = !count;
    if (count) button.setAttribute('aria-label', `${button.querySelector('span')!.textContent}, ${count} ${meaning}`); else button.removeAttribute('aria-label');
    const { friends, messages, community } = this.buttons, news = [friends, messages].map(b => b.getAttribute('aria-label')).filter(Boolean);
    community.querySelector('b')!.hidden = !news.length;
    if (news.length) community.setAttribute('aria-label', ['Cộng đồng', ...news].join('. ')); else community.removeAttribute('aria-label');
  }
  private prizes(): string { const { quests, mails } = this.social.economy.claimable, count = quests + mails; return count ? `, ${count} phần thưởng chưa nhận` : ''; }
  /** Mark the header while the guest's progress can be imported, and open the question by itself only once per account. */
  private offerImport(): void {
    const { sync } = this.social, { profile } = this.buttons, waiting = sync.guestOffer;
    profile.querySelector('b')!.hidden = !waiting;
    profile.setAttribute('aria-label', !this.userId ? 'Hồ sơ khách' : `Tài khoản Jbam của ${this.social.player.current?.name ?? this.social.session.user?.name ?? ''}` + (waiting ? ', có tiến trình khách chưa chép' : '') + this.prizes());
    if (!waiting || sync.status !== 'saved' || !this.visible) return;
    const key = OFFERED_KEY + this.userId;
    try {
      if (localStorage.getItem(key)) return;
      if (!this.panels?.account.isOpen) {
        if (this.isOpen || this.menu.querySelector('dialog[open]')) return;
        this.openAccount();
      }
      localStorage.setItem(key, '1');
    } catch { /* Without storage only the mark is shown. */ }
  }
}

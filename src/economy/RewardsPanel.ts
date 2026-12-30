import { button, h } from '../social/dom';
import { errorText } from '../social/JbamClient';
import { coins } from '../ui/Visuals';
import { economyText, type Economy, type EconomyState, type GameEvent } from './Economy';
import './rewards.css';

export type RewardsTab = 'quests' | 'events' | 'mails';
const TABS: readonly [RewardsTab, string][] = [['quests', 'Nhiệm vụ'], ['events', 'Sự kiện'], ['mails', 'Hộp thư']];
const QUEST = { daily: ['ngày', 'hôm nay'], weekly: ['tuần', 'tuần này'] } as const;
const PHASE = { open: 'Đang diễn ra', soon: 'Sắp diễn ra', over: 'Đã kết thúc' } as const;
/** How soon a button follows Jbam's clock. */
const TICK_MS = 250;

/** Where Jbam's clock stands in an event: the opening moment is part of it, the closing one is not. */
export function eventPhase({ opensAt, closesAt }: Pick<GameEvent, 'opensAt' | 'closesAt'>, now: number): keyof typeof PHASE {
  return now < Date.parse(opensAt) ? 'soon' : now < Date.parse(closesAt) ? 'open' : 'over';
}
const clock = (iso: string): string => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
const day = (iso: string): string => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));
/** A moment in the player's own time zone, such as `16:00 25/12/2026`. */
export const moment = (iso: string): string => `${clock(iso)} ${day(iso)}`;
/** A stretch of time in the player's own time zone; the date is written once when it does not change. */
export const period = (from: string, to: string): string => day(from) === day(to) ? `${clock(from)}–${clock(to)} ${day(from)}` : `${moment(from)} – ${moment(to)}`;
const zone = (): string => new Intl.DateTimeFormat('vi-VN', { timeZoneName: 'shortOffset' }).formatToParts().find(part => part.type === 'timeZoneName')?.value ?? '';

/** Quests, events and letters of the member. Place `el` in a screen and call `open` and `close` with it. */
export class RewardsPanel {
  readonly el = h('div', 'jb-community jb-rewards');
  private readonly tabs = h('div', 'seg');
  private readonly said = h('p', 'jb-rewards-said');
  private readonly list = h('div', 'jb-rewards-list');
  private readonly stop: () => void;
  private tab: RewardsTab = 'quests';
  private busy = false;
  private seen = '';
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly economy: Economy, private readonly signIn: () => void) {
    this.said.setAttribute('role', 'status');
    this.el.append(this.tabs, this.said, this.list);
    this.stop = economy.subscribe(() => { if (this.timer !== undefined) this.render(); });
  }
  open(tab: RewardsTab): void {
    this.tab = tab; this.said.textContent = '';
    this.close();
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.render();
    // Always: the answer from while the game was loading tells Jbam's time late.
    void this.economy.refresh();
  }
  close(): void { clearInterval(this.timer); this.timer = undefined; }
  dispose(): void { this.close(); this.stop(); }

  /** Moments that change what may be pressed. */
  private phases(): string {
    const { state, now } = this.economy;
    return state ? [...state.events.map(event => eventPhase(event, now)), ...state.quests.map(quest => now >= Date.parse(quest.resetsAt))].join() : '';
  }
  private tick(): void {
    const { state, now } = this.economy;
    // Only Jbam knows the new day's progress.
    if (state?.quests.some(quest => now >= Date.parse(quest.resetsAt))) void this.economy.refreshIfOld();
    if (this.phases() !== this.seen) this.render();
  }
  private async run(work: () => Promise<void>, done: string): Promise<void> {
    this.busy = true; this.said.textContent = ''; this.render();
    let result = done;
    try { await work(); } catch (error) { result = economyText(error); }
    this.busy = false; this.said.textContent = result; this.render();
  }
  private render(): void {
    const { state, member, failed, claimable } = this.economy, held = (document.activeElement as HTMLElement | null)?.dataset.key;
    this.seen = this.phases();
    this.tabs.replaceChildren(...TABS.map(([id, label]) => {
      const waiting = id === 'events' ? 0 : claimable[id], tab = this.action('tab-' + id, label, () => { this.tab = id; this.said.textContent = ''; this.render(); }, true);
      tab.ariaPressed = String(id === this.tab);
      if (waiting) tab.append(h('b', 'jb-count', String(waiting)));
      return tab;
    }));
    this.list.replaceChildren(...(!member ? [h('p', '', 'Đăng nhập Jbam để làm nhiệm vụ, nhận thưởng và tham gia sự kiện.'), this.action('sign-in', 'Đăng nhập Jbam', this.signIn, true)]
      : state ? this.rows(state) : failed ? [h('p', '', errorText(null)), this.action('retry', 'Thử lại', () => void this.economy.refresh(), true)] : [h('p', '', 'Đang tải…')]));
    if (held) this.el.querySelector<HTMLElement>(`[data-key="${held}"]`)?.focus({ preventScroll: true });
  }
  private rows({ quests, events, mails, balance }: EconomyState): HTMLElement[] {
    const { now } = this.economy, note = (text: string) => h('p', 'jb-rewards-note', text), money = h('span', 'jb-rewards-money');
    money.innerHTML = coins(balance);
    if (this.tab === 'quests') return [money, ...quests.map(quest => {
      const [span, when] = QUEST[quest.id], wins = Math.min(quest.wins, quest.goal);
      return this.row(quest.id, `Nhiệm vụ ${span}: thắng ${quest.goal} trận online ${when}`, `Đã thắng ${wins}/${quest.goal} · Làm mới lúc ${moment(quest.resetsAt)}`,
        this.claim('quest-' + quest.id, quest, quest.wins >= quest.goal, () => this.economy.claimQuest(quest.id)), '', wins / quest.goal);
    }), note(`Giờ hiển thị theo múi giờ của bạn (${zone()}). Trận với máy không tính.`)];
    if (this.tab === 'mails') return mails.length ? [money, ...mails.map(mail => this.row('mail-' + mail.id, mail.title, mail.body, mail.coins ? this.claim('mail-' + mail.id, mail, true, () => this.economy.claimMail(mail.id)) : null, moment(mail.sentAt)))] : [note('Hộp thư trống.')];
    if (!events.length) return [note('Chưa có sự kiện nào.')];
    const order = ['open', 'soon', 'over'], phase = (event: GameEvent) => eventPhase(event, now);
    return [...[...events].sort((a, b) => order.indexOf(phase(a)) - order.indexOf(phase(b))).map(event =>
      this.row('event-' + event.id, event.title, event.text, event.joined ? this.action('join-' + event.id, 'Đã tham gia')
        : this.action('join-' + event.id, 'Tham gia', () => void this.run(() => this.economy.join(event.id), 'Đã ghi danh.'), phase(event) === 'open'),
      `${PHASE[phase(event)]} · ${period(event.opensAt, event.closesAt)}`)), note(`Giờ hiển thị theo múi giờ của bạn (${zone()}).`)];
  }
  private row(id: string, title: string, text: string, action: HTMLElement | null, when = '', progress?: number): HTMLElement {
    const row = h('article', 'jb-rewards-row', h('div', '', h('strong', '', title), when && h('small', '', when), h('p', '', text)), action);
    row.dataset.row = id;
    if (progress !== undefined) {
      const bar = h('i', 'jb-rewards-progress');
      // The text above says the same in numbers.
      bar.ariaHidden = 'true'; bar.style.setProperty('--done', `${progress * 100}%`);
      row.firstElementChild!.append(bar);
    }
    return row;
  }
  private claim(key: string, { claimed, coins: amount }: { claimed: boolean; coins: number }, ready: boolean, work: () => Promise<void>): HTMLElement {
    const node = this.action(key, claimed ? 'Đã nhận' : '', () => void this.run(work, `Đã nhận ${amount.toLocaleString('vi-VN')} xu.`), ready && !claimed);
    if (!claimed) node.innerHTML = 'Nhận ' + coins(amount);
    return node;
  }
  private action(key: string, label: string, work: () => void = () => {}, enabled = false): HTMLButtonElement {
    const node = button(label, work);
    node.dataset.key = key; node.disabled = !enabled || this.busy;
    return node;
  }
}

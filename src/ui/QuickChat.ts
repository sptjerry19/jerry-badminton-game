import { QUICK_PHRASES, type QuickPhrase } from '../net/LobbyProtocol';
import type { ChatEvent, OnlineSession } from '../online/OnlineSession';
import { problemText } from '../online/texts';
import { button, h } from '../social/dom';
import { clickAnyFinger } from './HUD';

const PHRASES = Object.keys(QUICK_PHRASES) as QuickPhrase[];
/** `lines`: how many stay visible. `lineMs`: how long one stays on court. */
export const quickChatConfig = { lines: 3, lineMs: 6000 };

/** The four phrases of a room as buttons, and what was said last. Everything shown is set as text. */
export class QuickChat {
  readonly el = h('div', 'jb-chat');
  private readonly feed = h('div', 'jb-chat-feed');
  private readonly phrases = h('div', 'jb-chat-phrases');
  private readonly toggle = button('Chat', () => this.open(Boolean(this.phrases.hidden)), 'jb-chat-toggle');
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly stop: () => void;

  /** `court`: over a running match, where lines go away by themselves, the buttons fold up on touch screens, and keys 1–4 speak because the mouse is taken. */
  constructor(parent: HTMLElement, private readonly session: Pick<OnlineSession, 'chat' | 'onChat' | 'state'>, private readonly court = false) {
    this.el.classList.toggle('is-court', court);
    this.feed.setAttribute('role', 'log'); this.feed.ariaLabel = 'Tin nhắn nhanh';
    this.phrases.setAttribute('role', 'group'); this.phrases.ariaLabel = 'Quick Chat';
    PHRASES.forEach((phrase, n) => {
      const b = button(QUICK_PHRASES[phrase], () => this.say(phrase));
      if (court) b.prepend(h('kbd', '', String(n + 1)), ' ');
      this.phrases.append(b);
    });
    this.el.append(this.toggle, this.phrases, this.feed);
    for (const b of this.el.querySelectorAll('button')) {
      clickAnyFinger(b);
      // Focus would stay on the button, and then the jump key presses it.
      if (court) b.onpointerdown = event => event.preventDefault();
    }
    this.start();
    parent.append(this.el);
    this.stop = session.onChat(event => this.show(event));
  }
  /** Handle a key press; false when it is not a phrase. */
  key(code: string): boolean {
    if (this.el.hidden) return false;
    const phrase = PHRASES[['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code)];
    if (phrase) this.session.chat(phrase);
    return Boolean(phrase);
  }
  /** Show it for a new match or room, with nothing said yet. Switched off on the server, it says so in a menu and stays away from the court. */
  start(): void {
    const off = this.session.state.service.includes('chat');
    this.clear();
    this.toggle.hidden = off || !this.folds; this.open(!off && !this.folds);
    this.el.hidden = off && this.court;
    if (off) this.feed.append(h('p', '', problemText('chat-off')));
  }
  hide(): void { this.clear(); this.el.hidden = true; }
  dispose(): void { this.stop(); this.clear(); this.el.remove(); }

  /** Only where thumbs need the room. */
  private get folds(): boolean { return this.court && document.body.classList.contains('jb-touch'); }
  private open(open: boolean): void { this.phrases.hidden = !open; this.toggle.ariaExpanded = String(open); }
  private say(phrase: QuickPhrase): void { if (this.folds) this.open(false); this.session.chat(phrase); }
  private show(event: ChatEvent): void {
    if (this.el.hidden) return;
    this.feed.querySelector('.is-refused')?.remove();
    const refused = 'refused' in event;
    const line = refused ? h('p', 'is-refused', `Bạn nhắn nhanh quá, đợi ${Math.max(1, Math.ceil(event.refused / 1000))} giây.`)
      : h('p', event.mine ? 'is-mine' : '', h('b', '', event.mine ? 'Bạn' : event.name), ': ' + QUICK_PHRASES[event.phrase]);
    this.feed.append(line);
    while (this.feed.childElementCount > quickChatConfig.lines) this.feed.firstElementChild!.remove();
    if (!this.court && !refused) return;
    const timer = setTimeout(() => { this.timers.delete(timer); line.remove(); }, refused ? Math.min(event.refused, quickChatConfig.lineMs) : quickChatConfig.lineMs);
    this.timers.add(timer);
  }
  private clear(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear(); this.feed.replaceChildren();
  }
}

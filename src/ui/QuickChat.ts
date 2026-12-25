import { QUICK_PHRASES, type QuickPhrase } from '../net/LobbyProtocol';
import type { ChatEvent, OnlineSession } from '../online/OnlineSession';
import { problemText } from '../online/texts';
import { button, h } from '../social/dom';
import { ChatField } from './ChatField';
import { clickAnyFinger } from './HUD';

const PHRASES = Object.keys(QUICK_PHRASES) as QuickPhrase[];
/** `lines`: how many stay visible. `lineMs`: how long one stays on court. */
export const quickChatConfig = { lines: 3, lineMs: 6000 };

/** Chat of a room: the four phrases as buttons, a field for own words, and what was said last. Everything shown is set as text. */
export class QuickChat {
  readonly el = h('div', 'jb-chat');
  private readonly feed = h('div', 'jb-chat-feed');
  private readonly phrases = h('div', 'jb-chat-phrases');
  private readonly toggle = button('Chat', () => this.open(Boolean(this.phrases.hidden)), 'jb-chat-toggle');
  private readonly write = button('Viết tin', () => this.field.open(), 'jb-chat-write');
  private readonly field: ChatField;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly stop: () => void;

  /**
   * `typing`: over a running match, where lines go away by themselves, the buttons fold up on touch screens, and keys 1–4 and Enter speak because
   * the mouse is taken. It is told when the player begins and stops typing.
   */
  constructor(parent: HTMLElement, private readonly session: Pick<OnlineSession, 'chat' | 'say' | 'onChat' | 'state'>, private readonly typing?: (on: boolean) => void) {
    this.el.classList.toggle('is-court', this.court);
    this.feed.setAttribute('role', 'log'); this.feed.ariaLabel = 'Tin nhắn trong phòng';
    this.phrases.setAttribute('role', 'group'); this.phrases.ariaLabel = 'Quick Chat';
    this.field = new ChatField(text => this.session.say(text), typing && (on => { this.open(!on && !this.folds); typing(on); }));
    PHRASES.forEach((phrase, n) => {
      const b = button(QUICK_PHRASES[phrase], () => this.say(phrase));
      if (this.court) b.prepend(h('kbd', '', String(n + 1)), ' ');
      this.phrases.append(b);
    });
    if (this.court) { this.write.prepend(h('kbd', '', 'Enter'), ' '); this.phrases.append(this.write); }
    this.el.append(this.toggle, this.phrases, this.field.el, this.feed);
    for (const b of this.el.querySelectorAll('button')) {
      clickAnyFinger(b);
      // Focus would stay on the button, and then the jump key presses it.
      if (this.court) b.onpointerdown = event => event.preventDefault();
    }
    this.start();
    parent.append(this.el);
    this.stop = session.onChat(event => this.show(event));
  }
  /** Handle a key press over the match; false when chat has no use for it. */
  key(event: KeyboardEvent): boolean {
    if (this.el.hidden) return false;
    if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (this.write.hidden || event.target instanceof HTMLButtonElement) return false;
      event.preventDefault();
      this.field.open();
      return true;
    }
    const phrase = PHRASES[['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(event.code)];
    if (phrase) this.session.chat(phrase);
    return Boolean(phrase);
  }
  /** Stop typing without sending; false when nobody was. */
  stopTyping(): boolean { return this.field.close(); }
  /** Show it for a new match or room, with nothing said yet. What is switched off on the server is said in a menu and stays away from the court. */
  start(): void {
    const off = (['chat', 'text'] as const).filter(name => this.session.state.service.includes(name));
    this.clear();
    for (const b of this.phrases.children) (b as HTMLElement).hidden = off.includes(b === this.write ? 'text' : 'chat');
    if (!this.court) this.field.el.hidden = off.includes('text');
    this.el.hidden = this.court && off.length > 1;
    this.open(!this.folds);
    if (!this.court) this.feed.append(...off.map(name => h('p', '', problemText(`${name}-off`))));
  }
  hide(): void { this.clear(); this.el.hidden = true; }
  dispose(): void { this.stop(); this.clear(); this.field.dispose(); this.el.remove(); }

  private get court(): boolean { return this.typing !== undefined; }
  /** Only where thumbs need the room. */
  private get folds(): boolean { return this.court && document.body.classList.contains('jb-touch'); }
  /** The field takes the place of the buttons while it is open. */
  private open(open: boolean): void {
    const writing = this.court && this.field.isOpen;
    this.toggle.hidden = writing || !this.folds; this.phrases.hidden = writing || !open;
    this.toggle.ariaExpanded = String(open);
  }
  private say(phrase: QuickPhrase): void { if (this.folds) this.open(false); this.session.chat(phrase); }
  private show(event: ChatEvent): void {
    if (this.el.hidden) return;
    this.feed.querySelector('.is-refused')?.remove();
    const refused = 'refused' in event;
    const line = refused ? h('p', 'is-refused', `Bạn nhắn nhanh quá, đợi ${Math.max(1, Math.ceil(event.refused / 1000))} giây.`)
      : h('p', event.mine ? 'is-mine' : '', h('b', '', event.mine ? 'Bạn' : event.name), ': ' + ('phrase' in event ? QUICK_PHRASES[event.phrase] : event.text));
    this.feed.append(line);
    while (this.feed.childElementCount > quickChatConfig.lines) this.feed.firstElementChild!.remove();
    if (!this.court && !refused) return;
    const timer = setTimeout(() => { this.timers.delete(timer); line.remove(); }, refused ? Math.min(event.refused, quickChatConfig.lineMs) : quickChatConfig.lineMs);
    this.timers.add(timer);
  }
  private clear(): void {
    this.field.close(); this.field.clear();
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear(); this.feed.replaceChildren();
  }
}

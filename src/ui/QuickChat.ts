import { chatText, QUICK_PHRASES, ROOM_TEXT_MAX, TEAM_PHRASES, type ChatChannel, type QuickPhrase } from '../net/LobbyProtocol';
import type { ChatEvent, OnlineSession, OnlineState } from '../online/OnlineSession';
import { problemText } from '../online/texts';
import { button, h, isComposing } from '../social/dom';
import { clickAnyFinger } from './HUD';

const PHRASES = Object.keys(QUICK_PHRASES) as QuickPhrase[];
const LABELS: Readonly<Record<string, string>> = { ...QUICK_PHRASES, ...TEAM_PHRASES };
/** `lines`: how many stay visible, on court and in a menu. `lineMs`: how long one stays on court. */
export const quickChatConfig = { lines: 3, menuLines: 8, lineMs: 6000 };

/** Tells what a key means while a message is written. */
export class TypingKeys {
  private readonly held = new Set<string>();
  down(event: Pick<KeyboardEvent, 'code' | 'key' | 'repeat' | 'isComposing' | 'keyCode'>): 'send' | 'close' | 'type' | 'drop' {
    // Held since before the field opened: it moved the player and is no letter.
    if (event.repeat && !this.held.has(event.code)) return 'drop';
    this.held.add(event.code);
    // Accepts or drops a word of the input method.
    if (isComposing(event as KeyboardEvent)) return 'type';
    if (event.key === 'Enter') return event.repeat ? 'drop' : 'send';
    return event.key === 'Escape' ? 'close' : 'type';
  }
  /** Whether the released key was pressed in the field, so that nobody else has to hear of it. */
  up(code: string): boolean { return this.held.delete(code); }
}

/** Chat of a room: the phrases as buttons, a field for own words, and what was said last. Everything shown is set as text. */
export class QuickChat {
  readonly el = h('div', 'jb-chat');
  private readonly feed = h('div');
  private readonly phrases = h('div', 'jb-chat-phrases');
  private readonly opener = button('Nhắn tin', () => this.write(), 'jb-chat-write');
  private readonly field = h('input');
  private readonly to = button('', () => { this.team = !this.team; this.address(); this.field.focus({ preventScroll: true }); }, 'jb-chat-to');
  private readonly form = h('form', 'jb-chat-form', this.field, this.to, h('button', '', 'Gửi'));
  private readonly people = h('div', 'jb-chat-mute');
  private readonly toggle = button('Chat', () => this.open(Boolean(this.phrases.hidden)), 'jb-chat-toggle');
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly keys = new TypingKeys();
  private readonly stops: (() => void)[];
  private readonly court: boolean;
  private team = false;
  /** The last own text, given back when the server did not pass it on. */
  private sent = '';
  private listed = '';

  /**
   * `onType`: this one is over a running match and calls it when its field takes the keyboard. There lines go away by themselves, the
   * buttons fold up on touch screens, and the phrases have keys and Enter opens the field, because the mouse is taken.
   */
  constructor(parent: HTMLElement, private readonly session: Pick<OnlineSession, 'chat' | 'say' | 'mute' | 'onChat' | 'subscribe' | 'state'>, private readonly onType?: () => void) {
    const court = this.court = Boolean(onType);
    this.el.classList.toggle('is-court', court);
    this.feed.setAttribute('role', 'log'); this.feed.ariaLabel = 'Tin nhắn';
    this.phrases.setAttribute('role', 'group'); this.phrases.ariaLabel = 'Quick Chat';
    this.people.setAttribute('role', 'group'); this.people.ariaLabel = 'Ẩn tin nhắn của từng người';
    for (const phrase of PHRASES) this.phrases.append(button(QUICK_PHRASES[phrase], () => this.phrase(phrase)));
    if (court) {
      for (const b of this.phrases.children) b.prepend(h('kbd'), ' ');
      this.phrases.append(this.opener);
      this.opener.prepend(h('kbd', '', 'Enter'), ' ');
    }
    Object.assign(this.field, { type: 'text', autocomplete: 'off', maxLength: ROOM_TEXT_MAX, enterKeyHint: 'send', ariaLabel: 'Tin nhắn' });
    // The box keeps to its lower end by itself (column-reverse), also after it was hidden or put on another screen.
    this.el.append(this.toggle, this.phrases, this.form, this.people, h('div', 'jb-chat-feed', this.feed));
    for (const b of this.phrases.children) this.reach(b as HTMLButtonElement);
    this.reach(this.toggle);
    this.form.onsubmit = event => { event.preventDefault(); this.submit(); };
    this.form.addEventListener('keydown', event => {
      event.stopPropagation();
      const does = this.keys.down(event);
      if (does === 'drop' || (does === 'close' && court)) event.preventDefault();
      if (does === 'close' && court) this.close();
      if (does === 'send' && event.target === this.field) { event.preventDefault(); this.submit(); }
    });
    this.form.addEventListener('keyup', event => { if (this.keys.up(event.code)) event.stopPropagation(); });
    // The game cancels context menus everywhere, which would also block pasting here.
    this.form.addEventListener('contextmenu', event => event.stopPropagation());
    if (court) this.form.addEventListener('focusout', event => { if (!this.form.contains(event.relatedTarget as Node | null)) this.close(); });
    this.start();
    parent.append(this.el);
    this.stops = [session.onChat(event => this.show(event)), session.subscribe(state => this.follow(state))];
  }
  /** The field on court has the keyboard. */
  get typing(): boolean { return this.court && !this.form.hidden; }
  /** Handle a key press; false when it is not for the chat. */
  key(code: string): boolean {
    if (this.el.hidden) return false;
    if (code === 'Enter' || code === 'NumpadEnter') { if (this.off('text')) return false; this.write(); return true; }
    const phrase = this.off('chat') ? undefined : PHRASES[Number(/^Digit(\d)$/.exec(code)?.[1]) - this.firstKey];
    if (phrase) this.phrase(phrase);
    return Boolean(phrase);
  }
  /** Show it for a new match or room, with nothing said yet. What the server switched off is gone; a menu says so. */
  start(): void {
    const off = (['chat', 'text'] as const).filter(name => this.off(name)), none = off.length > 1;
    this.clear(); this.close();
    this.field.value = this.sent = ''; this.team = false; this.address();
    for (const b of this.phrases.children) (b as HTMLElement).hidden = this.off(b === this.opener ? 'text' : 'chat');
    this.toggle.hidden = none || !this.folds; this.open(!none && !this.folds);
    this.form.hidden = this.court || this.off('text');
    this.el.hidden = none && this.court;
    if (this.court) PHRASES.forEach((_, n) => { this.phrases.children[n]!.firstElementChild!.textContent = String(n + this.firstKey); });
    if (!this.court) this.feed.append(...off.map(name => h('p', '', problemText(`${name}-off`))));
    this.follow(this.session.state);
  }
  hide(): void { this.close(); this.clear(); this.el.hidden = true; }
  /** On court: give the keyboard back to the player. What was written stays for the next time. */
  close(): void {
    if (!this.typing) return;
    this.form.hidden = true;
    if (this.form.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }
  dispose(): void { for (const stop of this.stops) stop(); this.clear(); this.el.remove(); }

  private off(name: 'chat' | 'text'): boolean { return this.session.state.service.includes(name); }
  /** Only where thumbs need the room. */
  private get folds(): boolean { return this.court && document.body.classList.contains('jb-touch'); }
  private get doubles(): boolean { return this.session.state.room?.format === 'doubles'; }
  /** In doubles the first three digits are the calls to the partner. */
  private get firstKey(): number { return this.doubles ? 1 + Object.keys(TEAM_PHRASES).length : 1; }
  private get channel(): ChatChannel { return this.team ? 'team' : this.court ? 'match' : 'room'; }
  private open(open: boolean): void { this.phrases.hidden = !open; this.toggle.ariaExpanded = String(open); }
  private write(): void {
    if (this.folds) this.open(false);
    this.form.hidden = false;
    this.onType?.();
    this.field.focus({ preventScroll: true });
  }
  private phrase(phrase: QuickPhrase): void { if (this.folds) this.open(false); this.sent = ''; this.session.chat(phrase, this.court ? 'match' : 'room'); }
  private submit(): void {
    const text = chatText(this.field.value, ROOM_TEXT_MAX);
    if (text) { this.session.say(text, this.channel); this.sent = text; }
    this.field.value = '';
    this.close();
  }
  private address(): void {
    this.to.hidden = !this.doubles;
    this.to.textContent = this.team ? 'Đội' : 'Tất cả'; this.to.ariaLabel = `Gửi cho: ${this.team ? 'đội mình' : 'tất cả'}. Bấm để đổi`;
    this.field.placeholder = this.team ? 'Nhắn đội' : 'Nhắn tin';
  }
  /** On court: a tap with any finger, and no focus, or the jump key would press the button. */
  private reach(b: HTMLButtonElement): void { clickAnyFinger(b); if (this.court) b.onpointerdown = event => event.preventDefault(); }
  /** One switch for every other person in the room. The court has no free mouse for it; the pause menu does. */
  private follow({ room, user, muted }: OnlineState): void {
    const others = this.court || this.off('chat') && this.off('text') ? [] : room?.players.filter(p => !p.bot && p.id !== user?.id) ?? [], key = JSON.stringify([others.map(p => [p.id, p.name]), muted]);
    if (key === this.listed) return;
    this.listed = key;
    const focused = [...this.people.children].indexOf(document.activeElement!);
    this.people.replaceChildren(...others.map(({ id, name }) => {
      const b = button((muted.includes(id) ? 'Hiện lại ' : 'Ẩn lời ') + name, () => this.session.mute(id, !this.session.state.muted.includes(id)));
      b.ariaPressed = String(muted.includes(id));
      return b;
    }));
    (this.people.children[focused] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }
  private show(event: ChatEvent): void {
    if (this.el.hidden) return;
    this.feed.querySelector('.is-refused')?.remove();
    const refused = 'refused' in event;
    if (refused && !this.field.value) this.field.value = this.sent;
    if (refused || event.mine) this.sent = '';
    const line = refused ? h('p', 'is-refused', `Bạn nhắn nhanh quá, đợi ${Math.max(1, Math.ceil(event.refused / 1000))} giây.`)
      : h('p', event.mine ? 'is-mine' : '', h('b', '', event.mine ? 'Bạn' : event.name), event.channel === 'team' && ' (đội)', ': ' + (event.text ?? LABELS[event.phrase]));
    this.feed.append(line);
    while (this.feed.childElementCount > (this.court ? quickChatConfig.lines : quickChatConfig.menuLines)) this.feed.firstElementChild!.remove();
    this.feed.parentElement!.scrollTop = 0;
    if (!this.court && !refused) return;
    const timer = setTimeout(() => { this.timers.delete(timer); line.remove(); }, refused ? Math.min(event.refused, quickChatConfig.lineMs) : quickChatConfig.lineMs);
    this.timers.add(timer);
  }
  private clear(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear(); this.feed.replaceChildren();
  }
}

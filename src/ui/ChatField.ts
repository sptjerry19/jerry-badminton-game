import { ROOM_TEXT_MAX } from '../net/LobbyProtocol';
import { h, isComposing } from '../social/dom';

/**
 * One line of own words for the others in the room. Over a running match (`typing` given) it is open only while it has the
 * keyboard: every key belongs to it, and an Enter or Escape of an input method, as Vietnamese typing uses them, goes to that method.
 */
export class ChatField {
  readonly el = h('form', 'jb-chat-field');
  private readonly input = h('input');
  private readonly events = new AbortController();

  /** `typing` is told when the field opens and closes, so that the match can let go of its controls. */
  constructor(private readonly say: (text: string) => void, private readonly typing?: (on: boolean) => void) {
    const { input, el } = this, send = h('button', 'jb-chat-submit', 'Gửi');
    Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'send', maxLength: ROOM_TEXT_MAX, placeholder: 'Viết cho phòng…' });
    input.ariaLabel = 'Tin nhắn cho phòng';
    el.append(input, send);
    el.onsubmit = event => { event.preventDefault(); this.send(); };
    // The keyboard stays with the text: touching "Gửi" must neither close the field nor hide the on-screen keys first.
    send.onpointerdown = event => event.preventDefault();
    // The game cancels context menus everywhere, which would also block pasting here.
    el.addEventListener('contextmenu', event => event.stopPropagation());
    if (!typing) return;
    el.hidden = true;
    el.addEventListener('keydown', event => {
      event.stopPropagation();
      if (isComposing(event)) return;
      if (event.key === 'Enter') { event.preventDefault(); this.send(); }
      if (event.key === 'Escape') { event.preventDefault(); input.value = ''; this.close(); }
    });
    input.onblur = () => this.close();
    // Reaching for the court ends the typing first, so the same press already plays. The text waits for the next time.
    window.addEventListener('pointerdown', event => { if (!(event.target instanceof Node && el.contains(event.target))) this.close(); }, { capture: true, signal: this.events.signal });
  }
  get isOpen(): boolean { return !this.el.hidden; }
  /** Over a match: take the keyboard. */
  open(): void {
    if (this.isOpen) return;
    this.el.hidden = false;
    this.input.focus({ preventScroll: true });
    this.typing?.(true);
  }
  /** Over a match: give the keyboard back; what is typed is kept, not sent. False when it was not open. */
  close(): boolean {
    if (!this.typing || !this.isOpen) return false;
    this.el.hidden = true;
    this.input.blur();
    this.typing(false);
    return true;
  }
  clear(): void { this.input.value = ''; }
  dispose(): void { this.events.abort(); }

  private send(): void {
    // Closing first lets an input method finish its word.
    this.close();
    const text = this.input.value.trim();
    this.clear();
    if (text) this.say(text);
  }
}

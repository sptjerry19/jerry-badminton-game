import { avatar, button, h, isComposing, symbol } from '../social/dom';
import type { ChannelApi, ChannelMessage, ChannelReport } from '../social/ChannelApi';
import { ChannelThread } from '../social/ChannelThread';
import { errorText } from '../social/JbamClient';

/** `pollMs`: how often new messages are asked for while the channel is on screen. `reasons`: what a report can say. */
export const channelConfig = { pollMs: 4000, nearBottomPx: 60, reasons: ['Xúc phạm, quấy rối', 'Spam, quảng cáo', 'Nội dung không phù hợp'] };

export interface ChannelViewDeps {
  readonly api: ChannelApi;
  /** The signed-in member. */
  readonly me: number;
  readonly maxLength: number;
  /** When a message was written, for reading. */
  time(at: number): string;
  /** Show and speak the result of an action. */
  say(text: string): void;
  /** The channel was closed to this member meanwhile. */
  closed(): void;
}

/** The shared channel in the messages drawer: read, write, report. It asks for news itself until `dispose()`. */
export class ChannelView {
  /** The scrolling messages and the line to write in, for a `jb-chat` body. */
  readonly nodes: readonly HTMLElement[];
  private readonly scroll = h('div', 'jb-chat-scroll');
  private readonly rows = h('div', 'jb-chat-rows');
  private readonly input = h('input');
  private readonly submit = h('button', 'jb-social-accent', 'Gửi');
  private readonly shown = new Map<number, { row: HTMLElement; reported: boolean }>();
  private readonly thread: ChannelThread;
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly resized = new ResizeObserver(() => { if (this.stick) this.toBottom(); });
  private stick = true;

  constructor(private readonly deps: ChannelViewDeps) {
    const { input, scroll, submit } = this, form = h('form', 'jb-chat-composer jb-channel-composer', input, submit);
    Object.assign(input, { type: 'text', autocomplete: 'off', enterKeyHint: 'send', maxLength: deps.maxLength, placeholder: 'Viết cho mọi người…' });
    input.ariaLabel = 'Tin nhắn cho kênh chung';
    input.oninput = () => this.refresh();
    // An Enter that only accepts a word belongs to the input method.
    input.onkeydown = event => { if (event.key === 'Enter' && isComposing(event)) event.stopPropagation(); else if (event.key === 'Enter') { event.preventDefault(); void this.send(); } };
    submit.onpointerdown = event => { if (document.activeElement === input) event.preventDefault(); };
    form.onsubmit = event => { event.preventDefault(); void this.send(); };
    scroll.setAttribute('role', 'log'); scroll.ariaLabel = 'Kênh chung'; scroll.tabIndex = 0;
    scroll.onscroll = () => { this.stick = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < channelConfig.nearBottomPx; };
    scroll.append(this.rows);
    for (const node of [scroll, this.rows]) this.resized.observe(node);
    this.nodes = [scroll, form];
    this.thread = new ChannelThread(deps.api, () => this.draw());
    this.timer = setInterval(() => { if (!document.hidden) void this.thread.load(); }, channelConfig.pollMs);
    this.draw();
    void this.thread.load();
  }
  /** Ask for news now. */
  load(): void { void this.thread.load(); }
  dispose(): void { clearInterval(this.timer); this.resized.disconnect(); this.thread.dispose(); }

  private async send(): Promise<void> {
    const text = this.input.value;
    if (!text.trim() || this.thread.sending) return;
    this.deps.say('');
    this.stick = true;
    const problem = await this.thread.send(text);
    if (problem) this.deps.say(problem); else if (this.input.value === text) this.input.value = '';
    this.refresh();
  }
  private refresh(): void { this.submit.disabled = !this.thread.loaded || this.thread.sending || !this.input.value.trim(); }
  private toBottom(): void { this.scroll.scrollTop = this.scroll.scrollHeight; }
  private draw(): void {
    const { thread, rows } = this;
    if (thread.closed) { this.deps.closed(); return; }
    this.refresh();
    if (!thread.loaded) {
      rows.replaceChildren(h('p', 'jb-social-busy', thread.error ? errorText(thread.error) : 'Đang tải…'), ...(thread.error ? [button('Thử lại', () => this.load(), 'jb-social-more')] : []));
      return;
    }
    if (thread.messages.length) rows.replaceChildren(...thread.messages.map(message => this.row(message)));
    else rows.replaceChildren(h('p', 'jb-social-busy', 'Chưa có tin nào. Hãy mở lời trước.'));
    if (this.stick) this.toBottom();
  }
  /** The same element as long as nothing about the message changes, so that an open report or a selection stays. */
  private row(message: ChannelMessage): HTMLElement {
    const known = this.shown.get(message.id);
    if (known && known.reported === message.reported) return known.row;
    const mine = message.author.id === this.deps.me, row = h('div', 'jb-channel-row' + (mine ? ' is-mine' : ''));
    this.shown.set(message.id, { row, reported: message.reported });
    const bubble = h('article', 'jb-bubble' + (mine ? ' is-mine' : ''), mine ? h('span', 'jb-sr', 'Bạn: ') : h('b', 'jb-channel-author', message.author.name),
      h('p', '', message.body), h('small', '', message.at === null ? '' : this.deps.time(message.at), message.reported && ' · Bạn đã báo cáo'));
    if (mine) { row.append(bubble); return row; }
    const report = button('', () => this.askReason(message, row, report), 'jb-channel-report');
    report.append(symbol('flag')); report.ariaLabel = `Báo cáo tin của ${message.author.name}`; report.title = 'Báo cáo';
    report.hidden = message.reported;
    row.append(avatar(message.author.name, message.author.avatar), bubble, report);
    return row;
  }
  private askReason(message: ChannelMessage, row: HTMLElement, opener: HTMLElement): void {
    const close = () => { reasons.remove(); opener.hidden = false; };
    const reasons = h('div', 'jb-person-actions jb-channel-reasons', h('p', '', 'Báo cáo tin này vì:'), ...channelConfig.reasons.map(reason => button(reason, () => void send(reason))),
      button('Thôi', () => { close(); opener.focus(); }));
    const send = async (reason: string) => {
      for (const b of reasons.querySelectorAll('button')) b.disabled = true;
      try { await this.thread.report(message.id, reason); this.deps.say('Đã gửi báo cáo tới người duyệt.'); } catch (error) { close(); this.deps.say(errorText(error)); }
    };
    opener.hidden = true;
    row.append(reasons);
    reasons.querySelector('button')!.focus({ preventScroll: true });
    reasons.scrollIntoView({ block: 'nearest' });
  }
}

/** One open report for a reviewer: the message, who wrote it, who reported it and why. */
export function reportCard({ reason, reporter, at, message }: ChannelReport, time: (at: number) => string, review: (hide: boolean) => void): HTMLElement {
  return h('article', 'jb-person jb-channel-card', h('p', 'jb-channel-quote', message.body),
    h('small', '', `Tin #${message.id} của ${message.author.name}`, message.hidden && ' · đã ẩn'), h('small', '', `Lý do: ${reason}`), h('small', '', `${reporter} báo cáo`, at !== null && ' lúc ' + time(at)),
    h('div', 'jb-person-actions', button(message.hidden ? 'Đã xử lý' : 'Ẩn tin', () => review(true), 'jb-social-danger'), button('Bỏ qua', () => review(false))));
}

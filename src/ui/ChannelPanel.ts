import './club.css';
import { COMMON_CHANNEL, REPORT_REASONS, SILENCE_HOURS, type ChannelMessage, type ChannelPage, type ChannelRights, type Report, type ReportAction, type ReportList, type ReportReason } from '../clubs/ClubApi';
import { createLocalRecordId } from '../core/localRecordId';
import { CHAT_MAX, chatText } from '../net/LobbyProtocol';
import { gameErrorCode, gameErrorText } from '../online/gameApi';
import { button, h, isComposing } from '../social/dom';
import type { HubContext, Mounted } from './hubSections';

/** `pollMs`: how often an open channel asks for news while the page is visible. `retryMs`: after a failed try. `lines`: messages kept on screen. */
export const channelViewConfig = { pollMs: 3000, retryMs: 10_000, lines: 100 };

const REASONS: Record<ReportReason, string> = { spam: 'Quảng cáo, làm phiền', abuse: 'Xúc phạm, quấy rối', content: 'Nội dung phản cảm', privacy: 'Lộ thông tin riêng', other: 'Lý do khác' };
const hoursText = (hours: number) => hours < 24 ? hours + ' giờ' : hours / 24 + ' ngày';
const ERRORS = {
  'client-used': 'Tin này chưa gửi được. Hãy sửa một chút rồi gửi lại.', 'own-report': 'Việc này nói về chính bạn. Hãy để người vận hành khác xử lý.',
  'chat-too-fast': 'Bạn nhắn nhanh quá. Đợi vài giây rồi gửi lại.', silenced: 'Bạn đang bị tạm dừng nhắn tin.',
  'reports-too-fast': 'Bạn đã báo cáo nhiều tin. Hãy đợi ít phút.', 'bad-request': 'Nội dung này không gửi được.',
};
const clock = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const time = (at: number): HTMLElement => { const node = h('time', '', clock.format(at)); node.dateTime = new Date(at).toISOString(); return node; };

/** Safari sends the Enter that ends a word of the input method as an ordinary one; it must not send the form. */
export const keepWord = (event: KeyboardEvent): void => { if (event.key === 'Enter' && isComposing(event)) event.preventDefault(); };
/** Whose lines a member does not want to see, kept on this device for each account. */
const mutes = {
  key: (user: number) => 'badminton.channel.muted.' + user,
  read(user: number): Map<number, string> {
    try { return new Map((JSON.parse(localStorage.getItem(this.key(user)) ?? '[]') as [number, string][]).map(([id, name]) => [Number(id), String(name)])); } catch { return new Map(); }
  },
  write(user: number, muted: Map<number, string>): void { try { localStorage.setItem(this.key(user), JSON.stringify([...muted])); } catch { /* Then it holds until the panel is closed. */ } },
};

/**
 * One channel: what was said, a field to write, and hiding or reporting a message. Text is only ever set as text.
 * `closed`: the member may not read it any more. What is shown goes right after it, so move the focus out of `el`.
 * `heard`: called with every answer, after it is shown.
 */
export function channelView({ api, user, say }: Pick<HubContext, 'api' | 'user' | 'say'>, channel: string | number, closed: () => void, heard?: (page: ChannelPage) => void): { el: HTMLElement; dispose(): void } {
  const path = `/channels/${channel}/messages`, el = h('div', 'jb-channel'), feed = h('ol', 'jb-channel-feed'), state = h('p', 'jb-channel-state'), people = h('div', 'jb-channel-muted');
  const field = h('input'), send = h('button', '', 'Gửi'), form = h('form', 'jb-channel-form', field, send);
  const muted = mutes.read(user.id), shown = new Map<number, { item: HTMLElement; author: number }>();
  let after = 0, gone = false, asking = false, again = false, sending = false, timer: ReturnType<typeof setTimeout> | undefined;
  /** A message that may or may not have arrived. Sent again unchanged, it keeps its id. */
  let unsure: { client: string; text: string } | null = null;
  Object.assign(field, { type: 'text', autocomplete: 'off', maxLength: CHAT_MAX, enterKeyHint: 'send', ariaLabel: 'Tin nhắn', placeholder: 'Nhắn tin' });
  feed.setAttribute('role', 'log'); feed.ariaLabel = 'Tin nhắn'; feed.tabIndex = 0;
  state.setAttribute('role', 'status'); state.tabIndex = -1; people.setAttribute('role', 'group'); people.ariaLabel = 'Người bạn đang ẩn lời';
  el.append(feed, state, form, people);

  const drop = (id: number) => { shown.get(id)?.item.remove(); shown.delete(id); };
  /** What had the focus may go or be hidden. Without focus in the hub its keys would reach the game and Escape nobody. */
  const holding = (change: () => void) => {
    const held = el.contains(document.activeElement);
    change();
    const now = document.activeElement as HTMLElement | null;
    if (held && !(el.contains(now) && now!.offsetParent)) (state.textContent ? state : feed).focus({ preventScroll: true });
  };
  const take = ({ messages, hidden, silencedUntil }: ChannelPage) => {
    const low = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40;
    for (const message of messages) if (!shown.has(message.id)) { const item = line(message); shown.set(message.id, { item, author: message.author.id }); feed.append(item); after = Math.max(after, message.id); }
    hidden.forEach(drop);
    for (const id of [...shown.keys()].slice(0, -channelViewConfig.lines)) drop(id);
    form.hidden = silencedUntil !== null;
    state.textContent = silencedUntil !== null ? `Bạn bị tạm dừng nhắn tin đến ${clock.format(silencedUntil)}.` : shown.size ? '' : 'Chưa có tin nào.';
    if (low) feed.scrollTop = feed.scrollHeight;
  };
  const poll = async (): Promise<void> => {
    if (gone) return;
    if (asking) { again = true; return; }
    clearTimeout(timer); asking = true; again = false;
    let wait = channelViewConfig.pollMs;
    try {
      const page = await api.get<ChannelPage>(path, { after: after || undefined });
      if (gone) return;
      holding(() => take(page));
      heard?.(page);
    } catch (error) {
      if (gone) return;
      if (gameErrorCode(error) === 'not-found') { dispose(); closed(); el.replaceChildren(); return; }
      wait = channelViewConfig.retryMs; state.textContent = gameErrorText(error);
    } finally { asking = false; }
    if (again) void poll(); else if (!document.hidden) timer = setTimeout(poll, wait);
  };
  const follow = () => { if (document.hidden) clearTimeout(timer); else void poll(); };

  form.onsubmit = async event => {
    event.preventDefault();
    const text = chatText(field.value);
    if (!text || sending) return;
    if (unsure?.text !== text) unsure = { client: createLocalRecordId(), text };
    sending = true; send.ariaDisabled = 'true';
    try {
      await api.post(path, unsure);
      unsure = null;
      // Something new may have been typed meanwhile.
      if (chatText(field.value) === text) field.value = '';
      say('');
      feed.scrollTop = feed.scrollHeight;
    } catch (error) { if (!gone) say(gameErrorText(error, ERRORS), true); }
    sending = false; send.ariaDisabled = null;
    void poll();
  };
  field.onkeydown = keepWord;

  const paintMuted = () => holding(() => {
    for (const { item, author } of shown.values()) item.hidden = muted.has(author);
    people.replaceChildren(...[...muted].map(([id, name]) => button('Hiện lại ' + name, () => { muted.delete(id); mutes.write(user.id, muted); paintMuted(); })));
  });
  function line({ id, author, text, at }: ChannelMessage): HTMLElement {
    const own = author.id === user.id, item = h('li', own ? 'is-mine' : '', h('p', '', h('b', '', own ? 'Bạn' : author.name), ' ', time(at), h('span', '', text)));
    item.hidden = muted.has(author.id);
    if (own) return item;
    const more = button('⋯', () => { if (item.contains(menu)) close(); else { item.append(menu); more.ariaExpanded = 'true'; (menu.firstElementChild as HTMLElement).focus(); } }, 'jb-channel-more');
    const close = () => { menu.remove(); more.ariaExpanded = 'false'; more.focus({ preventScroll: true }); };
    const mute = () => { muted.set(author.id, author.name); mutes.write(user.id, muted); close(); paintMuted(); say(`Đã ẩn lời ${author.name} trên máy này.`); };
    const reason = h('select', '', ...REPORT_REASONS.map(r => new Option(REASONS[r], r))), note = h('input');
    Object.assign(note, { type: 'text', autocomplete: 'off', maxLength: CHAT_MAX, placeholder: 'Ghi chú, không bắt buộc', ariaLabel: 'Ghi chú' }); reason.ariaLabel = 'Lý do báo cáo';
    const report = h('form', 'jb-channel-report', reason, note, h('button', '', 'Gửi báo cáo'));
    note.onkeydown = keepWord;
    report.onsubmit = async event => {
      event.preventDefault();
      try {
        await api.post(`${path}/${id}/reports`, { reason: reason.value, ...(note.value.trim() && { note: note.value }) });
        if (gone) return;
        close(); say('Đã gửi báo cáo. Người vận hành sẽ xem lại.');
      } catch (error) {
        if (gone) return;
        say(gameErrorText(error, { ...ERRORS, 'not-found': 'Tin này không còn nữa.' }), true);
        if (gameErrorCode(error) === 'not-found') void poll();
      }
    };
    const menu = h('div', 'jb-channel-menu', button('Ẩn lời ' + author.name, mute), report);
    menu.onkeydown = event => { if (event.key === 'Escape' && !isComposing(event)) { event.preventDefault(); close(); } };
    more.ariaLabel = `Ẩn hoặc báo cáo tin của ${author.name}`; more.ariaExpanded = 'false';
    item.append(more);
    return item;
  }
  function dispose(): void { gone = true; clearTimeout(timer); document.removeEventListener('visibilitychange', follow); }

  document.addEventListener('visibilitychange', follow);
  paintMuted();
  void poll();
  return { el, dispose };
}

/** "Kênh chung": the common channel for those who have it, and the reports for operators. */
export async function mount(host: HTMLElement, context: HubContext): Promise<Mounted> {
  const { common, reviews } = await context.api.get<ChannelRights>('/channels'), closed = () => h('p', 'jb-online-info', 'Kênh chung chưa mở cho tài khoản của bạn.');
  // First, because the view starts to ask at once and a section that fails to load is never disposed.
  const reports = reviews ? await queue(context) : null;
  let view: ReturnType<typeof channelView> | null = null;
  if (common) {
    const heading = h('h2', '', 'Kênh chung');
    heading.tabIndex = -1;
    view = channelView(context, COMMON_CHANNEL, () => { if (view!.el.contains(document.activeElement)) heading.focus({ preventScroll: true }); view!.el.replaceWith(closed()); context.say('Kênh chung đã đóng với tài khoản của bạn.', true); });
    host.append(heading, h('p', 'jb-channel-note', 'Ai có kênh này cũng đọc được tin bạn gửi. Đừng gửi thông tin riêng.'), view.el);
  } else host.append(closed());
  if (reports) host.append(reports);
  return { dispose() { view?.dispose(); } };
}

/** Reports for operators: the waiting ones, or those already answered. */
async function queue({ api, say }: HubContext): Promise<HTMLElement> {
  const filter = { state: 'new', page: 1 }, list = h('ul', 'jb-report-list'), position = h('span'), heading = h('h2', '', 'Báo cáo');
  let pages = 1, turn = 0;
  heading.tabIndex = -1; list.ariaLabel = 'Báo cáo'; position.setAttribute('role', 'status');
  const load = async (change: Partial<typeof filter> = {}) => {
    Object.assign(filter, change);
    const mine = ++turn, answer = await api.get<ReportList>('/reports', filter);
    if (mine !== turn) return;
    ({ pages } = answer); filter.page = answer.page;
    // What is pressed may go: a row, or the pages when one is left.
    if (list.contains(document.activeElement) || pages < 2 && pager.contains(document.activeElement)) heading.focus({ preventScroll: true });
    list.replaceChildren(...answer.reports.length ? answer.reports.map(row) : [h('li', '', filter.state === 'new' ? 'Không có báo cáo nào đang chờ.' : 'Chưa xử lý báo cáo nào.')]);
    position.textContent = `Trang ${answer.page}/${pages}`; pager.hidden = pages < 2;
    for (const b of states.children) b.ariaPressed = String((b as HTMLElement).dataset.state === filter.state);
  };
  const go = (change: Partial<typeof filter>) => { load(change).catch(error => say(gameErrorText(error), true)); };
  const states = h('div', 'jb-online-segment', ...[['new', 'Đang chờ'], ['resolved', 'Đã xử lý']].map(([state, label]) => { const b = button(label, () => go({ state, page: 1 })); b.dataset.state = state; return b; }));
  const step = (label: string, by: number) => button(label, () => { const page = filter.page + by; if (page >= 1 && page <= pages) go({ page }); });
  const pager = h('div', 'jb-online-row', step('Trang trước', -1), position, step('Trang sau', 1));
  const done = ({ action, hours, by, at }: NonNullable<Report['resolved']>) => `${{ none: 'Bỏ qua', hide: 'Đã ẩn tin', silence: `Cấm nhắn ${hoursText(hours ?? 0)}` }[action]} · ${by} · ${clock.format(at)}`;
  const row = (report: Report): HTMLElement => {
    const { id, author, reporter, text, club, reason, note, at, sentAt, resolved, silencedUntil } = report;
    const until = silencedUntil !== null && `${author.name} đang bị cấm nhắn đến ${clock.format(silencedUntil)}.`;
    const lift = async () => {
      try { await api.delete('/silences/' + author.id); say(`${author.name} nhắn lại được rồi.`); await load(); } catch (error) { say(gameErrorText(error, ERRORS), true); }
    };
    const resolve = async (action: ReportAction, hours?: number) => {
      try {
        const now = await api.put<Report>('/reports/' + id, { action, hours });
        // An earlier, longer silence goes on, so the end is told and not only the hours chosen here.
        say(`Báo cáo ${id}: ${done(now.resolved!)}.` + (now.resolved!.action === 'silence' && now.silencedUntil !== null ? ` Hết cấm lúc ${clock.format(now.silencedUntil)}.` : ''));
        heading.focus({ preventScroll: true });
        await load();
      } catch (error) { say(gameErrorText(error, ERRORS), true); }
    };
    const hours = h('select', '', ...SILENCE_HOURS.map(n => new Option(hoursText(n), String(n))));
    hours.ariaLabel = 'Thời gian cấm nhắn';
    return h('li', '', h('p', '', h('b', '', REASONS[reason]), ` · ${club === null ? 'Kênh chung' : 'Câu lạc bộ ' + club}`), h('blockquote', '', h('b', '', author.name), ' ', time(sentAt), h('span', '', text)),
      h('p', 'jb-channel-note', `${reporter.name} báo lúc ${clock.format(at)}`, note && `: ${note}`),
      until && h('div', 'jb-report-acts', h('p', 'jb-channel-note', until), button('Cho nhắn lại', () => void lift())),
      resolved ? h('p', 'jb-channel-note', done(resolved)) : h('div', 'jb-report-acts', button('Bỏ qua', () => void resolve('none')), button('Ẩn tin', () => void resolve('hide')), hours, button('Cấm nhắn', () => void resolve('silence', Number(hours.value)))));
  };
  await load();
  return h('div', 'jb-hub-section', heading, states, list, pager);
}

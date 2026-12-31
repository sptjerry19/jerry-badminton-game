import './club.css';
import './operator.css';
import { CHAT_MAX } from '../net/LobbyProtocol';
import { gameErrorText } from '../online/gameApi';
import { SEASON_LABEL_MAX, type MatchUndone, type MetricKind, type MetricPage, type RankedSwitch, type RatedMatch, type SeasonClosed, type SeasonList, type SeasonRow } from '../operator/OperatorApi';
import { button, h, isComposing } from '../social/dom';
import type { HubContext, Mounted } from './hubSections';

const ERRORS = {
  'ranked-locked': 'Máy chủ đang đặt RANKED=off nên không mở được ở đây.', 'matches-waiting': 'Còn trận đã xong nhưng chưa tính được điểm. Hãy đợi vài phút rồi thử lại.',
  'season-closed': 'Mùa của trận này đã chốt nên không hoàn tác được nữa.', 'bad-request': 'Nội dung chưa hợp lệ. Hãy kiểm tra lại.',
};
const KINDS: Record<MetricKind, string> = { abandoned: 'Trận bị bỏ', complaint: 'Báo cáo', suspicious: 'Điểm bất thường', 'server-error': 'Lỗi máy chủ', wait: 'Thời gian chờ', fps: 'Khung hình' };
const UNITS: Partial<Record<MetricKind, string>> = { wait: ' giây', fps: ' FPS' };
/** Minutes back from now; an empty one is everything that is kept. */
const WINDOWS = [['5', '5 phút qua'], ['60', '1 giờ qua'], ['1440', '24 giờ qua'], ['10080', '7 ngày qua'], ['', 'Từ trước tới nay']];
const clock = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const number = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const signed = (value: number) => (value > 0 ? '+' : '') + value;

/** "Vận hành", for operators only: ranked switch, seasons, taking a match back, numbers, and the way to the reports. */
export async function mount(host: HTMLElement, { api, say, open }: HubContext): Promise<Mounted> {
  let busy = false, gone = false, turn = 0;
  const [first, list, numbers] = await Promise.all([api.get<RankedSwitch>('/operator/switches'), api.get<SeasonList>('/operator/seasons'), api.get<MetricPage>('/operator/metrics', { minutes: WINDOWS[0][0] })]);
  const ranked = h('div', 'jb-hub-section'), seasons = h('div', 'jb-hub-section'), match = h('div', 'jb-hub-section'), metrics = h('div', 'jb-hub-section');
  const heading = (text: string) => { const node = h('h2', '', text); node.tabIndex = -1; return node; };
  const note = (text: string) => h('p', 'jb-channel-note', text);
  /** Paint a part anew. Focus on something that goes away would leave the hub, and Escape with it. */
  const paint = (part: HTMLElement, ...children: (Node | false)[]) => {
    const held = part.contains(document.activeElement);
    part.replaceChildren(...children.filter(child => child !== false));
    if (held) part.querySelector('h2')!.focus({ preventScroll: true });
  };
  /** One change at a time; what the server refused is said, and nothing on the screen changes. */
  const act = async (work: () => Promise<void>, errors: Record<string, string> = {}) => {
    if (busy) return;
    busy = true;
    try { await work(); } catch (error) { if (!gone) say(gameErrorText(error, { ...ERRORS, ...errors }), true); }
    busy = false;
  };
  /** Say what will happen and ask, right above the button. "Hủy" has the focus and changes nothing. */
  const ask = (opener: HTMLElement, lines: string[], yes: string, run: () => void) => {
    host.querySelector('.jb-club-ask')?.remove();
    const close = () => { box.remove(); opener.focus({ preventScroll: true }); }, cancel = button('Hủy', close);
    const box = h('div', 'jb-club-ask', ...lines.map(line => h('p', '', line)), h('div', 'jb-online-row', cancel, button(yes, () => { close(); run(); }, 'jb-online-quiet is-sure')));
    box.setAttribute('role', 'alertdialog'); box.ariaLabel = lines[0];
    box.onkeydown = event => { if (event.key === 'Escape' && !isComposing(event)) { event.preventDefault(); close(); } };
    (opener.closest('form') ?? opener).before(box);
    cancel.focus(); box.scrollIntoView({ block: 'nearest' });
  };
  /** One line to fill in; `run` gets the button, to ask above it. */
  const form = (label: string, submit: string, max: number, run: (value: string, opener: HTMLElement) => void) => {
    const field = h('input'), send = h('button', '', submit), node = h('form', 'jb-channel-form', field, send);
    Object.assign(field, { type: 'text', autocomplete: 'off', maxLength: max, placeholder: label, ariaLabel: label });
    // Safari sends the Enter that ends a word of the input method as an ordinary one.
    field.onkeydown = event => { if (event.key === 'Enter' && isComposing(event)) event.preventDefault(); };
    node.onsubmit = event => { event.preventDefault(); const value = field.value.trim(); if (value) run(value, send); else field.focus(); };
    return { node, field };
  };

  const paintRanked = ({ open: on, locked, changed }: RankedSwitch) => {
    const turnTo = (to: boolean) => void act(async () => { const now = await api.put<RankedSwitch>('/operator/switches/ranked', { open: to }); if (gone) return; paintRanked(now); say(now.open ? 'Đã mở đấu xếp hạng.' : 'Đã tạm đóng đấu xếp hạng.'); });
    const press: HTMLButtonElement = button(on ? 'Tạm đóng' : 'Mở lại', () => ask(press, on
      ? ['Tạm đóng đấu xếp hạng?', 'Không ghép trận xếp hạng mới. Người đang chờ được báo và rời hàng, không bị phạt. Trận đang đánh vẫn tính điểm. Đấu thường không đổi.']
      : ['Mở lại đấu xếp hạng?', 'Ai cũng xếp hàng được ngay. Người chờ lúc trước phải tự xếp hàng lại.'], on ? 'Tạm đóng' : 'Mở', () => turnTo(!on)), 'jb-club-small');
    paint(ranked, heading('Đấu xếp hạng'), h('p', on ? 'jb-operator-on' : 'jb-operator-off', on ? 'Đang mở' : 'Đang đóng'),
      changed !== null && note(`${changed.by} đổi lần cuối lúc ${clock.format(changed.at)}.`), locked ? note(ERRORS['ranked-locked']) : press);
  };

  const paintSeasons = ({ seasons: all, waiting, gifts }: SeasonList) => {
    const row = ({ id, label, starts, ends, open: on, places, rewards, coins }: SeasonRow) => {
      const table = `Đơn ${places.singles} hạng, đôi ${places.doubles} hạng`;
      return h('li', '', h('strong', '', label), h('small', '', on ? `Từ ${clock.format(starts)}, đang diễn ra` : `${clock.format(starts)} – ${clock.format(ends!)}`),
        h('small', '', on ? table : `${table} · ${rewards} phần thưởng đã ghi để chuyển cho Jbam, tổng ${number(coins)} xu`), !on && button('Xem bảng', () => open('ranking', { season: String(id) })));
    };
    const now = all.find(s => s.open);
    const next = now && form('Tên mùa mới', 'Chốt mùa…', SEASON_LABEL_MAX, (label, opener) => ask(opener, [
      `Chốt ${now.label} và mở ${label}?`,
      `Bảng của ${now.label} khóa hẳn: đơn ${now.places.singles} hạng, đôi ${now.places.doubles} hạng. ${now.rewards} phần thưởng được ghi lại và chuyển cho Jbam, tổng ${number(now.coins)} xu.`,
      `${label} bắt đầu ngay: điểm của mọi người lại gần 1500 hơn và ai cũng phân hạng lại từ đầu. Trận xếp hạng đang đánh sẽ tính cho ${label}, nên hãy tạm đóng đấu xếp hạng và đợi các trận xong trước.`,
      'Việc này không lấy lại được.',
    ], 'Chốt mùa', () => void act(async () => {
      const answer = await api.post<SeasonClosed>(`/operator/seasons/${now.id}/close`, { next: label });
      if (gone) return;
      paintSeasons(answer); paintFilter(answer);
      say(answer.done ? `Đã chốt ${now.label} và mở ${label}.` : `${now.label} đã được chốt từ trước. Không có gì thay đổi.`);
    })));
    paint(seasons, heading('Mùa giải'), h('ul', 'jb-club-list', ...all.map(row)), waiting > 0 && note(`${waiting} trận đã xong đang đợi tính điểm. Chưa chốt mùa được.`),
      !gifts.sending && gifts.waiting > 0 && note(`${gifts.waiting} phần quà và thư đang chờ, chưa chuyển cho Jbam vì máy chủ đang tắt việc gửi (JBAM_GIFTS). Không mất gì; bật lên thì sẽ được gửi.`),
      gifts.sending && gifts.waiting > 0 && note(`${gifts.waiting} phần quà và thư đang chờ Jbam nhận.`),
      gifts.refused > 0 && note(`${gifts.refused} phần quà và thư bị Jbam từ chối. Xem nhật ký máy chủ, dòng gift-refused.`), next !== undefined && next.node);
  };

  const paintMatch = (shown?: RatedMatch) => {
    const find = form('Mã trận', 'Xem trận', 100, value => look(value)), parts: HTMLElement[] = [];
    find.field.value = shown?.match ?? '';
    if (shown) {
      const { match: id, players, format, season, at, later, undone, closed } = shown;
      parts.push(note(`Trận ${format === 'singles' ? 'đơn' : 'đôi'} · ${season} · ${clock.format(at)}`), h('ul', 'jb-club-list', ...players.map(p => h('li', '', h('strong', '', p.name), h('small', '', `Trận này: ${p.before} → ${p.after} (${signed(p.change)})`),
        p.undone && h('small', '', `Hoàn tác: ${p.undone.before} → ${p.undone.after} (${signed(p.undone.change)})`), h('small', '', `Hiện tại: ${p.rating}`)))));
      const after = later ? `${later} trận sau đó đã tính trên điểm cũ và giữ nguyên.` : '';
      if (undone) parts.push(note(`${undone.by} đã hoàn tác lúc ${clock.format(undone.at)}: ${undone.note} ${after}`));
      else if (closed) parts.push(note(ERRORS['season-closed']));
      else parts.push(form('Lý do hoàn tác', 'Hoàn tác…', CHAT_MAX, (reason, opener) => ask(opener, [
        'Hoàn tác trận này?', players.map(p => `${p.name}: ${p.rating} → ${p.rating - p.change}`).join('. ') + '.',
        `Trận không còn tính vào phân hạng. Xu, XP và lịch sử đấu giữ nguyên. ${after}`, 'Tên bạn và lý do được ghi lại. Không làm ngược lại được.',
      ], 'Hoàn tác', () => void act(async () => {
        const answer = await api.post<MatchUndone>(`/operator/matches/${encodeURIComponent(id)}/undo`, { note: reason });
        if (gone) return;
        paintMatch(answer); say(answer.done ? 'Đã hoàn tác trận.' : 'Trận này đã được hoàn tác từ trước. Không có gì thay đổi.');
      }))).node);
    }
    paint(match, heading('Hoàn tác một trận'), find.node, ...parts);
  };
  const look = (id: string) => void act(async () => {
    const answer = await api.get<RatedMatch>('/operator/matches/' + encodeURIComponent(id));
    if (gone) return;
    say(''); paintMatch(answer);
    const title = match.querySelector('h2')!;
    title.focus({ preventScroll: true }); title.scrollIntoView({ block: 'nearest' });
  }, { 'not-found': 'Không có trận xếp hạng nào mang mã này.' });

  const season = h('select'), time = h('select', '', ...WINDOWS.map(([value, text]) => new Option(text, value))), rows = h('div', 'jb-hub-section');
  season.ariaLabel = 'Mùa'; time.ariaLabel = 'Khoảng thời gian';
  const paintFilter = ({ seasons: all }: SeasonList) => { const { value } = season; season.replaceChildren(new Option('Mọi mùa', ''), ...all.map(s => new Option(s.label, String(s.id)))); season.value = value; };
  const paintNumbers = (page: MetricPage) => {
    const opened = new Set([...rows.querySelectorAll<HTMLElement>('details[open]')].map(d => d.dataset.kind));
    rows.replaceChildren(...page.rows.map(({ kind, label, count, median, sources }) => {
      const unit = UNITS[kind as MetricKind], line = h('summary', '', h('strong', '', label ?? KINDS[kind as MetricKind]), h('span', '', unit ? `${count} mẫu` : String(count)), unit !== undefined && h('span', '', 'Trung vị ' + (median === null ? '–' : number(median) + unit)));
      const box = h('details', '', line, sources.length ? h('ul', '', ...sources.map(s => h('li', '', h('code', '', s.id), h('small', '', [clock.format(s.at), s.value !== null && number(s.value) + unit, s.detail].filter(Boolean).join(' · ')),
        (kind === 'suspicious' || kind === 'abandoned' && s.detail === 'ranked') && button('Xem trận', () => look(s.id))))) : note('Không có gì trong khoảng này.'));
      box.dataset.kind = kind; box.open = opened.has(kind);
      return box;
    }), note(`Mỗi mục hiện các nguồn mới nhất. Số liệu được giữ ${page.days} ngày.`));
  };
  const refresh = async () => {
    const mine = ++turn;
    try { const page = await api.get<MetricPage>('/operator/metrics', { season: season.value || undefined, minutes: time.value || undefined }); if (mine === turn && !gone) paintNumbers(page); } catch (error) { if (mine === turn && !gone) say(gameErrorText(error), true); }
  };
  season.onchange = time.onchange = () => void refresh();

  paintRanked(first); paintSeasons(list); paintMatch(); paintFilter(list); paintNumbers(numbers);
  metrics.append(heading('Số liệu'), h('div', 'jb-operator-filter', season, time, button('Làm mới', () => void refresh())), rows);
  host.append(ranked, seasons, match, metrics, heading('Báo cáo'), button('Mở danh sách báo cáo', () => open('reports'), 'jb-club-small'));
  return { dispose() { gone = true; } };
}

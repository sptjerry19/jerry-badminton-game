import './club.css';
import './tournament.css';
import { createLocalRecordId } from '../core/localRecordId';
import type { MyClub } from '../clubs/ClubApi';
import { h } from '../social/dom';
import { live, type Live } from '../tournaments/live';
import { tournamentConfig, type Person, type PartnerList, type TournamentEntry, type TournamentList, type TournamentMatch, type TournamentPage } from '../tournaments/TournamentApi';
import { byeSeeds, dateText, entryChoices, entryName, formatName, logText, matchChoices, outcomeText, rounds, seedName, STATE_NAMES, TOURNAMENT_ERRORS } from '../tournaments/view';
import { gameErrorText } from '../online/gameApi';
import type { HubContext, Mounted } from './hubSections';

const ENTRANTS = [['all', 'Cá nhân và câu lạc bộ'], ['people', 'Chỉ cá nhân'], ['clubs', 'Chỉ câu lạc bộ']] as const;
const FORMATS = [['singles', 'Đánh đơn'], ['doubles', 'Đánh đôi']] as const;
const POINTS = [[21, '21 điểm'], [11, '11 điểm']] as const;
const minutes = (n: number) => n < 60 ? `${n} phút` : n === 60 ? '1 giờ' : `${n / 60} giờ`;
const note = (...children: Parameters<typeof h>[2][]) => h('p', 'jb-channel-note', ...children);
const prizeText = (prize: number) => prize ? `Thưởng mỗi người vô địch: ${prize} xu (ghi lại để Jbam chuyển sau)` : 'Không có thưởng xu';
const labelled = (text: string, control: HTMLElement) => h('label', 'jb-tour-label', text, control);
const form = (submit: () => void, ...children: Parameters<typeof h>[2][]) => { const node = h('form', 'jb-tour-form', ...children); node.onsubmit = event => { event.preventDefault(); submit(); }; return node; };
const send = (text: string, key: string) => { const b = h('button', '', text); b.dataset.k = key; return b; };
/** A moment as `datetime-local` wants it. */
const local = (at: number) => new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** "Giải đấu": the list, or with `params.id` one tournament. */
export async function mount(host: HTMLElement, context: HubContext): Promise<Mounted> {
  return context.params.id ? detail(host, context, context.params.id) : list(host, context);
}

async function list(host: HTMLElement, { api, params, say, open }: HubContext): Promise<Mounted> {
  const load = () => api.get<TournamentList>('/tournaments', { page: params.page });
  let creating = false, ticket = createLocalRecordId();
  const box = h('div', 'jb-hub-section jb-club');
  const screen: Live<TournamentList> = live(box, await load(), { load, say, errors: TOURNAMENT_ERRORS, view: ({ tournaments, page, pages, host: can }) => {
    const row = ({ id, name, format, points, places, entered, club, closes, prize, state, mine }: TournamentList['tournaments'][number]) => h('li', 'jb-tour-row',
      h('strong', '', name), h('small', '', `${STATE_NAMES[state]} · ${formatName(format)} · ${points} điểm · ${entered}/${places} suất`),
      h('small', '', `${club ? `Của ${club}` : 'Của máy chủ'} · ${prize ? `thưởng ${prize} xu` : 'không thưởng xu'}${state === 'registration' ? ` · đóng đăng ký ${dateText(closes)}` : ''}`),
      mine && h('b', 'jb-tour-mine', 'Bạn đang dự'), screen.button('open:' + id, 'Xem', () => open('tournaments', { id: String(id), page: String(page) })));
    const go = (to: number) => open('tournaments', { page: String(to) });
    return [
      h('h2', '', 'Giải đấu'),
      ...can.operator || can.club ? [creating ? create(can) : screen.button('create', 'Tạo giải mới', () => { creating = true; screen.paint(); box.querySelector<HTMLElement>('[data-k="new:name"]')?.focus(); }, 'jb-club-small')] : [],
      tournaments.length ? h('ul', 'jb-club-list', ...tournaments.map(row)) : note('Chưa có giải nào.'),
      ...pages > 1 ? [h('div', 'jb-online-row', screen.button('prev', 'Trang trước', () => page > 1 && go(page - 1)), h('span', '', `Trang ${page}/${pages}`), screen.button('next', 'Trang sau', () => page < pages && go(page + 1)))] : [],
    ];
  } });
  function create({ operator, club }: TournamentList['host']): HTMLElement {
    const name = screen.field('new:name', Object.assign(h('input'), { type: 'text', autocomplete: 'off', maxLength: tournamentConfig.name.max }), 'Tên giải');
    const who = operator && club ? screen.select('new:who', 'Người tổ chức', [['server', 'Máy chủ'], ['club', club.name]]) : null;
    // Painted again, because a club's tournament has fewer choices.
    if (who) who.onchange = () => screen.paint();
    const forClub = who ? who.value === 'club' : !operator;
    const format = screen.select('new:format', 'Nội dung', FORMATS), points = screen.select('new:points', 'Điểm mỗi trận', POINTS);
    const places = screen.select('new:places', 'Số suất tối đa', Array.from({ length: tournamentConfig.places.max - tournamentConfig.places.min + 1 }, (_, n) => [n + tournamentConfig.places.min, `${n + tournamentConfig.places.min} suất`] as const), 8);
    const entrants = screen.select('new:entrants', 'Ai được dự', ENTRANTS);
    const closes = screen.field('new:closes', Object.assign(h('input'), { type: 'datetime-local', value: local(screen.now() + 86_400_000) }), 'Đóng đăng ký lúc');
    const checkIn = screen.select('new:checkin', 'Thời gian điểm danh', tournamentConfig.checkInMinutes.map(n => [n, minutes(n)] as const), 10);
    const prize = screen.field('new:prize', Object.assign(h('input'), { type: 'number', min: '0', max: String(tournamentConfig.maxPrize), step: '1', value: '0', inputMode: 'numeric' }), 'Thưởng mỗi người (xu)');
    return form(() => void screen.act(async () => {
      const made = await api.post<TournamentPage>('/tournaments', { ticket, club: forClub, name: name.value.trim(), format: format.value, points: Number(points.value), places: Number(places.value),
        entrants: forClub ? 'people' : entrants.value, closes: new Date(closes.value).getTime() || 0, checkInMinutes: Number(checkIn.value), prize: forClub ? 0 : Number(prize.value) });
      ticket = createLocalRecordId();
      open('tournaments', { id: String(made.id) });
      return screen.data;
    }, ''),
    ...who ? [labelled('Người tổ chức', who)] : [note(forClub ? `Giải của ${club!.name}: chỉ thành viên dự, không có thưởng xu.` : 'Giải của máy chủ.')],
    labelled('Tên giải', name), labelled('Nội dung', format), labelled('Điểm mỗi trận', points), labelled('Số suất tối đa', places), !forClub && labelled('Ai được dự', entrants),
    labelled('Đóng đăng ký lúc', closes), labelled('Thời gian điểm danh', checkIn), !forClub && labelled('Thưởng mỗi người (xu)', prize),
    h('div', 'jb-online-row', send('Tạo giải', 'new:send'), screen.button('new:cancel', 'Bỏ', () => { creating = false; screen.forget('new:'); screen.paint(); })));
  }
  screen.paint();
  host.append(box);
  return { dispose: () => screen.dispose() };
}

async function detail(host: HTMLElement, { api, user, params, say, open, join }: HubContext, id: string): Promise<Mounted> {
  const at = '/tournaments/' + encodeURIComponent(id), load = () => api.get<TournamentPage>(at);
  /** The form being filled: a new entry of the reader, one of their club, or other people in an old one. */
  let editing: { entry: TournamentEntry | null; club: boolean } | null = null;
  /** Who the form can name; null while asked. */
  let choices: { people: Person[]; friends: boolean } | null = null;
  /** Entry ids, best first, as the organiser arranged them. */
  let order: number[] = [];
  const box = h('div', 'jb-hub-section jb-club');

  const pick = async (entry: TournamentEntry | null, club: boolean) => {
    const mine = editing = { entry, club };
    choices = null; screen.forget('entry:'); say(''); screen.paint();
    try {
      const answer = club ? { people: (await api.get<MyClub>('/clubs/mine')).club?.members ?? [], friends: true } : await api.get<PartnerList>('/tournaments/partners');
      if (editing !== mine) return;
      choices = answer; screen.paint();
      box.querySelector<HTMLElement>('[data-k="entry:0"]')?.focus();
    } catch (error) {
      if (editing !== mine) return;
      editing = null; say(gameErrorText(error, TOURNAMENT_ERRORS), true); screen.paint();
    }
  };
  /** Sign up or change an entry with these people. */
  const submit = (people: number[], entry: TournamentEntry | null, club: boolean) => screen.act(async () => {
    const answer = entry ? await api.put<TournamentPage>(`${at}/entries/${entry.id}`, { people }) : await api.post<TournamentPage>(at + '/entries', { people, club });
    editing = null;
    return answer;
  }, entry ? 'Đã đổi suất.' : 'Đã đăng ký.');

  function picker(page: TournamentPage): HTMLElement {
    const { entry, club } = editing!, size = page.format === 'doubles' ? 2 : 1, title = entry ? `Đổi người cho suất ${entryName(entry)}` : club ? `Đăng ký đại diện ${page.me.club?.name}` : 'Đăng ký đánh đôi';
    const cancel = screen.button('entry:cancel', 'Bỏ', () => { editing = null; screen.paint(); });
    if (!choices) return h('div', 'jb-tour-form', h('p', '', title), note('Đang tải danh sách người…'), cancel);
    const options = [['', 'Chọn người…'] as const, ...choices.people.map(p => [p.id, p.name] as const)];
    // Without a club entry the reader is one of the two.
    const selects = Array.from({ length: club ? size : 1 }, (_, n) => screen.select('entry:' + n, club ? `Người thứ ${n + 1}` : 'Bạn đánh đôi', options, entry ? (club ? entry.people[n]?.id : entry.people.find(p => p.id !== user.id)?.id) : ''));
    return form(() => {
      if (selects.some(s => !s.value) || new Set(selects.map(s => s.value)).size !== selects.length) { say('Hãy chọn đủ người, không chọn trùng.', true); return; }
      const people = selects.map(s => Number(s.value));
      void submit(club ? people : [user.id, ...people], entry, club);
    }, h('p', '', title), ...selects.map(s => labelled(s.ariaLabel!, s)),
    !club && !choices.friends && note('Chưa hỏi được danh sách bạn bè từ Jbam, nên chỉ hiện người cùng câu lạc bộ.'),
    !choices.people.length && note('Chưa có ai để chọn.'), h('div', 'jb-online-row', send(entry ? 'Đổi' : 'Đăng ký', 'entry:send'), cancel));
  }

  function register(page: TournamentPage): Node[] {
    if (page.state !== 'registration') return [];
    if (screen.now() >= page.closes) return [note('Đã hết hạn đăng ký. Chờ người tổ chức chốt danh sách.')];
    if (editing) return [picker(page)];
    const { me, entrants, entries, places, format } = page, full = entries.length >= places;
    if (full) return [note('Đã đủ suất.')];
    return [h('div', 'jb-online-row',
      me.entry === null && entrants !== 'clubs' && screen.button('join', format === 'singles' ? 'Đăng ký dự giải' : 'Đăng ký đôi (chọn bạn đánh)', () => void (format === 'singles' ? submit([user.id], null, false) : pick(null, false))),
      me.club && screen.button('join-club', `Đăng ký thành viên ${me.club.name}`, () => void pick(null, true)))];
  }

  function entryList(page: TournamentPage): Node[] {
    const { entries, state, me } = page, locking = me.organiser && state === 'registration';
    order = [...order.filter(n => entries.some(e => e.id === n)), ...entries.map(e => e.id).filter(n => !order.includes(n))];
    const shown = locking ? order.map(n => entries.find(e => e.id === n)!) : entries;
    const move = (from: number, step: number) => { const to = from + step; if (to < 0 || to >= order.length) return; [order[from], order[to]] = [order[to], order[from]]; screen.paint(); };
    const arrow = (entry: TournamentEntry, n: number, step: number) => {
      const b = screen.button(`move:${entry.id}:${step}`, step < 0 ? '▲' : '▼', () => move(n, step), 'jb-tour-move');
      b.ariaLabel = `${step < 0 ? 'Đưa lên' : 'Đưa xuống'}: ${entryName(entry)}`; b.ariaDisabled = n + step < 0 || n + step >= order.length ? 'true' : null;
      return b;
    };
    const row = (entry: TournamentEntry, n: number) => {
      const can = entryChoices(page, entry, user.id, screen.now()), who = entryName(entry);
      const drop = (label: string, question: string) => { const b: HTMLButtonElement = screen.button('drop:' + entry.id, label, () => screen.ask(b, question, label, () => void screen.act(() => api.delete<TournamentPage>(`${at}/entries/${entry.id}`), 'Đã rút suất.'))); return b; };
      return h('li', '', (locking || entry.seed !== null) && h('small', '', `#${entry.seed ?? n + 1}`), h('strong', '', who), entry.id === me.entry && h('b', 'jb-tour-mine', 'Suất của bạn'),
        entry.left && h('small', 'jb-tour-warn', 'Có người đã rời câu lạc bộ'),
        locking && arrow(entry, n, -1), locking && arrow(entry, n, 1),
        can.change && screen.button('change:' + entry.id, 'Đổi người', () => void pick(entry, entry.club !== null)),
        can.withdraw && drop('Rút', `Rút suất ${who} khỏi giải?`), can.remove && drop('Loại', `Loại suất ${who} khỏi giải? Người trong suất sẽ nhận thư báo.`));
    };
    const lock: HTMLButtonElement = screen.button('lock', 'Chốt danh sách', () => screen.ask(lock, `Chốt ${entries.length} suất theo thứ tự hạt giống đang hiện? Sau đó không đăng ký, đổi hay rút được nữa.`, 'Chốt hẳn',
      () => void screen.act(() => api.put<TournamentPage>(at + '/lock', { seeds: order }), 'Đã chốt danh sách.')), 'jb-club-small');
    return [
      h('h2', '', `Danh sách ${entries.length}/${page.places}`),
      entries.length ? h('ul', 'jb-club-list', ...shown.map(row)) : note('Chưa có suất nào.'),
      ...locking ? entries.length >= tournamentConfig.places.min ? [note('Xếp hạt giống bằng ▲ ▼ (mạnh nhất trên cùng) rồi chốt.'), h('div', 'jb-online-row', lock)] : [note(`Cần ít nhất ${tournamentConfig.places.min} suất mới chốt được.`)] : [],
    ];
  }

  function matchRow(page: TournamentPage, match: TournamentMatch): HTMLElement {
    const { entries } = page, { no, sides, state, deadline, held, dispute, own, winner } = match, can = matchChoices(page, match, user.id, screen.now()), put = `${at}/matches/${no}`;
    const side = (place: TournamentMatch['sides'][number]) => h('span', 'seed' in place && place.seed === winner ? 'is-won' : '',
      'seed' in place ? seedName(entries, place.seed) : 'winnerOf' in place ? `Thắng trận ${place.winnerOf}` : 'Không có ai');
    const item = h('li', can.side === null ? 'jb-tour-match' : 'jb-tour-match is-mine', h('small', '', `Trận ${no}${can.side === null ? '' : ' · trận của bạn'}`), h('p', 'jb-tour-sides', side(sides[0]), h('i', '', 'gặp'), side(sides[1])));
    const line = (...children: Parameters<typeof h>[2][]) => item.append(h('p', '', ...children));
    if (state === 'done') line(outcomeText(entries, match));
    else if (held) line('Tạm giữ: trận trước đang bị khiếu nại. Ban tổ chức quyết định xong thì trận này mới đấu.');
    else if (state === 'playing') line('Đủ người, phòng đang mở.');
    else if (state === 'check-in') deadline === null ? line('Chờ hết thời gian khiếu nại của trận trước. Bạn có thể điểm danh sớm.') : line('Điểm danh còn ', screen.until(deadline));
    if (dispute) line(dispute === 'open' ? 'Đang xét khiếu nại.' : 'Khiếu nại đã được quyết định.');
    if (own?.complaint) line(`Khiếu nại của ${own.complaint.by}: ${own.complaint.reason}`);
    if (can.side !== null && state === 'check-in' && own?.present.includes(user.id)) line('Bạn đã điểm danh.');
    const actions = h('div', 'jb-online-row');
    if (can.checkIn) actions.append(screen.button('in:' + no, 'Điểm danh', () => void screen.act(() => api.put<TournamentPage>(put + '/presence'), 'Đã điểm danh.'), 'jb-online-accent'));
    if (can.late) actions.append(screen.button('in:' + no, 'Điểm danh (đã trễ)', () => void screen.act(() => api.put<TournamentPage>(put + '/presence'), 'Đã ghi nhận.')));
    if (can.room) actions.append(screen.button('room:' + no, 'Vào phòng', () => join(can.room!), 'jb-online-accent'));
    if (can.room === null) line('Máy chủ đang hết phòng trống. Màn hình tự thử lại.');
    if (actions.childElementCount) item.append(actions);
    if (can.dispute) {
      const reason = screen.field(`dispute:${no}`, Object.assign(h('input'), { type: 'text', autocomplete: 'off', maxLength: tournamentConfig.reason }), `Lý do khiếu nại trận ${no}`);
      item.append(form(() => void screen.act(() => api.put<TournamentPage>(put + '/dispute', { reason: reason.value }), 'Đã gửi khiếu nại.'),
        h('p', '', 'Khiếu nại được trong ', screen.until(own!.disputeUntil!)), reason, h('div', 'jb-online-row', send('Gửi khiếu nại', `dispute:${no}:send`))));
    }
    if (can.judge) {
      const who = screen.select(`judge:${no}:who`, `Người thắng trận ${no}`, can.judge.map(seed => [seed, seedName(entries, seed)] as const), winner ?? undefined);
      const reason = screen.field(`judge:${no}:why`, Object.assign(h('input'), { type: 'text', autocomplete: 'off', maxLength: tournamentConfig.reason }), `Lý do quyết định trận ${no}`);
      const decide = send('Quyết định', `judge:${no}:send`);
      item.append(form(() => {
        if (!reason.value.trim()) { say(TOURNAMENT_ERRORS['bad-reason'], true); reason.focus(); return; }
        screen.ask(decide, `Quyết định ${seedName(entries, Number(who.value))} thắng trận ${no}?`, 'Quyết định', () => void screen.act(() => api.put<TournamentPage>(put + '/result', { winner: Number(who.value), reason: reason.value }), 'Đã quyết định.'));
      }, h('p', '', 'Quyết định của ban tổ chức'), labelled('Người thắng', who), labelled('Lý do', reason), h('div', 'jb-online-row', decide)));
    }
    return item;
  }

  function cancelForm(page: TournamentPage): Node[] {
    if (!page.me.organiser || page.state === 'finished' || page.state === 'cancelled') return [];
    const reason = screen.field('cancel:why', Object.assign(h('input'), { type: 'text', autocomplete: 'off', maxLength: tournamentConfig.reason }), 'Lý do hủy giải'), submit = send('Hủy giải', 'cancel:send');
    return [h('h2', '', 'Hủy giải'), form(() => {
      if (!reason.value.trim()) { say(TOURNAMENT_ERRORS['bad-reason'], true); reason.focus(); return; }
      screen.ask(submit, `Hủy ${page.name}? Không mở lại được.`, 'Hủy giải', () => void screen.act(() => api.delete<TournamentPage>(at, { reason: reason.value }), 'Đã hủy giải.'));
    }, labelled('Lý do', reason), h('div', 'jb-online-row', submit))];
  }

  const screen: Live<TournamentPage> = live(box, await load(), { load, say, errors: TOURNAMENT_ERRORS, view: page => {
    const { name, format, points, state, club, closes, prize, champion, entries, matches, log, checkInMinutes } = page, byes = byeSeeds(matches, entries.length);
    return [
      screen.button('back', '❮ Danh sách giải', () => open('tournaments', params.page ? { page: params.page } : {}), 'jb-club-small'),
      h('h2', '', name),
      note(`${STATE_NAMES[state]} · ${formatName(format)} · ${points} điểm · ${club ? `của ${club}` : 'của máy chủ'}`),
      note(`${state === 'registration' ? `Đóng đăng ký ${dateText(closes)}` : state === 'locked' ? `Vòng đầu mở lúc ${dateText(closes)}` : `Đăng ký đã đóng`} · điểm danh ${minutes(checkInMinutes)} · ${prizeText(prize)}`),
      ...state === 'finished' ? [h('p', 'jb-tour-champion', champion === null ? 'Giải kết thúc mà không có nhà vô địch.' : `Vô địch: ${seedName(entries, champion)}`)] : [],
      ...register(page),
      ...matches.length ? [
        ...byes.length ? [note(`Miễn vòng đầu: ${byes.map(seed => `#${seed} ${seedName(entries, seed)}`).join(', ')}.`)] : [],
        ...rounds(matches).flatMap(round => [h('h2', '', round.name), h('ul', 'jb-club-list', ...round.matches.map(m => matchRow(page, m)))]),
      ] : [],
      ...entryList(page),
      ...log ? [h('h2', '', 'Nhật ký'), h('ul', 'jb-tour-log', ...[...log].reverse().map(row => h('li', '', logText(entries, row))))] : [],
      ...cancelForm(page),
    ];
  } });
  screen.paint();
  host.append(box);
  return { dispose: () => { editing = null; screen.dispose(); } };
}

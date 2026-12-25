import { friendlyConfig, type Friendly, type FriendlyPage, type FriendlyPerson, type FriendlyResult } from '../clubs/FriendlyApi';
import { CLUB_NAME, type ClubList, type ClubRow } from '../clubs/ClubApi';
import { gameErrorText } from '../online/gameApi';
import { button, h } from '../social/dom';
import { live, type Live } from '../tournaments/live';
import { dateText, formatName, FRIENDLY_ERRORS } from '../tournaments/view';
import type { HubContext } from './hubSections';

const note = (text: string) => h('p', 'jb-channel-note', text);
const names = (team: readonly FriendlyPerson[]) => team.map(p => p.name).join(' + ');
const labelled = (control: HTMLElement) => h('label', 'jb-tour-label', control.ariaLabel!, control);
const form = (submit: () => void, ...children: Parameters<typeof h>[2][]) => { const node = h('form', 'jb-tour-form', ...children); node.onsubmit = event => { event.preventDefault(); submit(); }; return node; };

/** Friendly matches of the reader's club, inside its page. `members` gives the club as it is known now. */
export function friendlyView({ api, say, join }: HubContext, members: () => readonly FriendlyPerson[]) {
  const el = h('div', 'jb-hub-section jb-club'), load = () => api.get<FriendlyPage>('/friendlies');
  let screen: Live<FriendlyPage> | null = null, gone = false;
  /** The invitation being written, or the one being answered. */
  let inviting = false, answering: number | null = null, found: ClubRow[] | null = null, rival: ClubRow | null = null, known = '';

  const team = (key: string, size: number) => {
    const options = [['', 'Chọn người…'] as const, ...members().map(p => [p.id, p.name] as const)];
    return Array.from({ length: size }, (_, n) => screen!.select(`${key}:${n}`, size > 1 ? `Người thứ ${n + 1}` : 'Người thi đấu', options));
  };
  const picked = (selects: HTMLSelectElement[]): number[] | null => {
    if (selects.every(s => s.value) && new Set(selects.map(s => s.value)).size === selects.length) return selects.map(s => Number(s.value));
    say('Hãy chọn đủ người, không chọn trùng.', true);
    return null;
  };
  const find = async (search: string) => {
    try {
      const answer = await api.get<ClubList>('/clubs', { search: search || undefined });
      if (gone) return;
      found = answer.clubs.filter(club => club.id !== screen!.data.club); say(''); screen!.paint();
    } catch (error) { if (!gone) say(gameErrorText(error, FRIENDLY_ERRORS), true); }
  };

  function inviteForm(): Node {
    if (!inviting) return screen!.button('invite', 'Mời giao hữu', () => { inviting = true; screen!.paint(); el.querySelector<HTMLElement>('[data-k="f:search"]')?.focus(); void find(''); }, 'jb-club-small');
    const search = screen!.field('f:search', Object.assign(h('input'), { type: 'text', autocomplete: 'off', maxLength: CLUB_NAME.max, placeholder: 'Tên câu lạc bộ' }), 'Tìm câu lạc bộ để mời');
    const format = screen!.select('f:format', 'Nội dung', [['singles', 'Đánh đơn'], ['doubles', 'Đánh đôi']]), points = screen!.select('f:points', 'Điểm', [[21, '21 điểm'], [11, '11 điểm']]);
    format.onchange = () => screen!.paint();
    const selects = team('f:team', format.value === 'doubles' ? 2 : 1), send = screen!.keyed(h('button', '', 'Gửi lời mời'), 'f:send');
    return h('div', 'jb-hub-section',
      form(() => void find(search.value.trim()), h('div', 'jb-channel-form', search, screen!.keyed(h('button', '', 'Tìm'), 'f:find'))),
      ...found ? [found.length ? h('ul', 'jb-club-list', ...found.map(club => { const choose = screen!.button('club:' + club.id, rival?.id === club.id ? 'Đang chọn' : 'Chọn', () => { rival = club; screen!.paint(); }); choose.ariaPressed = String(rival?.id === club.id); return h('li', '', h('strong', '', club.name), h('small', '', `${club.members} người`), choose); })) : note('Không có câu lạc bộ nào khác như vậy.')] : [note('Đang tìm…')],
      form(() => {
        if (!rival) { say('Hãy chọn câu lạc bộ muốn mời.', true); return; }
        const people = picked(selects), to = rival;
        if (people) void screen!.act(async () => {
          const answer = await api.post<FriendlyPage>('/friendlies', { club: to.id, format: format.value, points: Number(points.value), people });
          inviting = false; rival = null; found = null; screen!.forget('f:');
          return answer;
        }, `Đã mời ${to.name}. Lời mời chờ ${friendlyConfig.inviteHours} giờ.`);
      }, h('p', '', rival ? `Mời ${rival.name}` : 'Chưa chọn câu lạc bộ'), labelled(format), labelled(points), ...selects.map(labelled),
      h('div', 'jb-online-row', send, screen!.button('f:cancel', 'Bỏ', () => { inviting = false; rival = null; found = null; screen!.forget('f:'); screen!.paint(); }))));
  }

  function openRow(game: Friendly, manage: boolean): HTMLElement {
    const { id, format, points, state, host, rival: other, team: own, others, until, room } = game;
    const item = h('li', 'jb-tour-match', h('p', 'jb-tour-sides', h('span', '', `Với ${other}`)),
      h('small', '', `${formatName(format)} · ${points} điểm · ${state === 'agreed' ? 'đã hẹn' : host ? 'chờ họ trả lời' : 'họ mời câu lạc bộ bạn'}`));
    const line = (...children: Parameters<typeof h>[2][]) => item.append(h('p', '', ...children));
    if (own.length) line(`Đội mình: ${names(own)}`);
    if (others.length) line(`Đội bạn: ${names(others)}`);
    if (until !== null) line('Lời mời còn ', screen!.until(until));
    if (room === null) line('Máy chủ đang hết phòng trống. Màn hình tự thử lại.');
    const actions = h('div', 'jb-online-row');
    if (room) actions.append(screen!.button('room:' + id, 'Vào phòng', () => join(room), 'jb-online-accent'));
    if (manage) {
      const invited = state === 'invited' && !host;
      if (invited && answering !== id) actions.append(screen!.button('accept:' + id, 'Nhận lời', () => { answering = id; screen!.forget('a:'); screen!.paint(); el.querySelector<HTMLElement>('[data-k="a:team:0"]')?.focus(); }));
      const label = invited ? 'Từ chối' : state === 'invited' ? 'Hủy lời mời' : 'Hủy trận';
      const off: HTMLButtonElement = screen!.button('off:' + id, label, () => screen!.ask(off, `${label} với ${other}?`, label, () => void screen!.act(() => api.delete<FriendlyPage>('/friendlies/' + id), invited ? 'Đã từ chối.' : 'Đã hủy.')));
      actions.append(off);
      if (invited && answering === id) {
        const selects = team('a:team', format === 'doubles' ? 2 : 1);
        item.append(form(() => {
          const people = picked(selects);
          if (people) void screen!.act(async () => { const answer = await api.put<FriendlyPage>(`/friendlies/${id}/team`, { people }); answering = null; return answer; }, 'Đã nhận lời.');
        }, h('p', '', 'Chọn đội của mình'), ...selects.map(labelled), h('div', 'jb-online-row', screen!.keyed(h('button', '', 'Nhận lời'), 'a:send'), screen!.button('a:cancel', 'Bỏ', () => { answering = null; screen!.paint(); }))));
      }
    }
    if (actions.childElementCount) item.append(actions);
    return item;
  }
  const playedRow = ({ rival: other, format, team: own, others, won, score, at }: FriendlyResult) => h('li', '',
    h('strong', '', `${won ? 'Thắng' : 'Thua'} ${score[0]} – ${score[1]} · ${other}`), h('small', '', `${formatName(format)} · ${names(own)} gặp ${names(others)} · ${dateText(at)}`));

  const view = ({ manage, open, record, played }: FriendlyPage): Node[] => [
    h('h2', '', 'Giao hữu với câu lạc bộ khác'), note('Trận giao hữu chỉ tính vào bảng của hai câu lạc bộ, không làm thay đổi hạng của ai.'),
    open.length ? h('ul', 'jb-club-list', ...open.map(game => openRow(game, manage))) : note('Chưa có lời mời hay trận nào đang chờ.'),
    ...manage ? [inviteForm()] : [],
    h('p', '', record.season === null ? 'Đang giữa hai mùa: trận đấu lúc này không vào bảng nào.' : `${record.season}: thắng ${record.won} · thua ${record.lost}`),
    played.length ? h('ul', 'jb-club-list', ...played.map(playedRow)) : note('Mùa này chưa có trận giao hữu nào xong.'),
  ];
  const start = async () => {
    el.replaceChildren(note('Đang tải trận giao hữu…'));
    try {
      const first = await load();
      if (gone) return;
      screen = live(el, first, { load, view, say, errors: FRIENDLY_ERRORS });
      screen.paint();
    } catch (error) {
      if (!gone) el.replaceChildren(h('h2', '', 'Giao hữu với câu lạc bộ khác'), note(gameErrorText(error, FRIENDLY_ERRORS)), button('Tải lại trận giao hữu', () => void start(), 'jb-club-small'));
    }
  };
  void start();
  return {
    el,
    /** The members changed: the choices of a team do too. */
    paint(): void { const now = JSON.stringify(members().map(p => [p.id, p.name])); if (now !== known) { known = now; screen?.paint(); } },
    dispose(): void { gone = true; screen?.dispose(); },
  };
}

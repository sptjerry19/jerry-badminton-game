import './club.css';
import { CLUB_NAME, type ChannelPage, type ClubList, type ClubMember, type ClubRole, type ClubRow, type MyClub, type OwnClub } from '../clubs/ClubApi';
import { gameErrorText } from '../online/gameApi';
import { avatar, button, h, isComposing } from '../social/dom';
import { channelView, keepWord } from './ChannelPanel';
import { friendlyView } from './FriendlyPanel';
import './tournament.css';
import type { HubContext, Mounted } from './hubSections';

const ROLES: Record<ClubRole, string> = { owner: 'Chủ câu lạc bộ', manager: 'Quản lý', member: 'Thành viên' };
const NAME_RULE = `Từ ${CLUB_NAME.min} đến ${CLUB_NAME.max} ký tự: chữ cái tiếng Việt hoặc tiếng Anh, số, dấu cách và . & ' -`;
const ERRORS = {
  'bad-name': 'Tên chưa hợp lệ. ' + NAME_RULE, 'name-taken': 'Tên này đã có câu lạc bộ khác dùng.', 'in-club': 'Bạn đang ở trong một câu lạc bộ rồi.',
  'club-full': 'Câu lạc bộ đã đủ người.', 'too-many-requests': 'Bạn đang xin vào nhiều nơi. Hãy rút bớt một yêu cầu.', 'requests-full': 'Câu lạc bộ này đang có quá nhiều người chờ. Hãy thử lại sau.',
  'not-allowed': 'Bạn không có quyền làm việc này.', 'owner-stays': 'Bạn là chủ. Hãy chuyển quyền cho người khác hoặc giải tán trước.', 'name-differs': 'Câu lạc bộ này đã đổi. Hãy xem lại rồi thử lại.',
  'not-found': 'Người hoặc câu lạc bộ này không còn ở đây.', 'club-in-tournament': 'Câu lạc bộ đang dự giải nên chưa giải tán được.',
};

/** "Câu lạc bộ": find or found one, or the caller's own with its members, requests and channel. */
export async function mount(host: HTMLElement, context: HubContext): Promise<Mounted> {
  const { api, user, say } = context;
  /** `part` is painted anew after every change; the channel stays as it is, with what is being typed. */
  const part = h('div', 'jb-hub-section jb-club'), channel = h('div', 'jb-hub-section jb-club'), friendly = h('div', 'jb-hub-section'), members = h('div', 'jb-hub-section jb-club');
  let my = await api.get<MyClub>('/clubs/mine'), found: ClubList | null = null, search = '', turn = 0, changes = 0, busy = false, gone = false;
  /** What is typed in the two fields outside a club, because they are painted anew too. */
  const typed = { search: '', name: '' };
  let view: (ReturnType<typeof channelView> & { club: number }) | null = null;
  let games: ReturnType<typeof friendlyView> | null = null;
  /** True when nothing was looked for after it, so its answer is the one to show. */
  const find = async (page = 1): Promise<boolean> => {
    const mine = ++turn, answer = await api.get<ClubList>('/clubs', { search: search || undefined, page });
    if (mine === turn) found = answer;
    return mine === turn;
  };

  /** Send a change and show what became of it. Whatever was refused was decided on an old picture, so that one goes too. */
  const act = async (work: () => Promise<MyClub>, text: string, errors: Record<string, string> = {}) => {
    if (busy) return;
    busy = true; changes++;
    try { my = await work(); if (gone) return; say(text); } catch (error) {
      if (gone) return;
      say(gameErrorText(error, { ...ERRORS, ...errors }), true);
      try { my = await api.get<MyClub>('/clubs/mine'); } catch { busy = false; return; }
    }
    await refresh();
    busy = false;
  };
  const refresh = async () => {
    if (!my.club) try { await find(found?.page); } catch { /* The list stays as it was. */ }
    if (!gone) paint();
  };
  const reload = () => act(() => api.get<MyClub>('/clubs/mine'), '');
  const paint = () => {
    const { club } = my, other = view?.club !== club?.id, held = document.activeElement, moved = part.contains(held) || members.contains(held) || other && (channel.contains(held) || friendly.contains(held));
    // Stays where it is on the screen: the control in use, or else the channel.
    const scroller = host.closest('.jb-hub-main'), top = (moved ? held! : channel).getBoundingClientRect().top;
    if (other) {
      view?.dispose(); view = null; channel.replaceChildren();
      games?.dispose(); games = null; friendly.replaceChildren();
      if (club) { games = friendlyView(context, () => my.club?.members ?? []); friendly.append(games.el); }
      if (club) { view = { ...channelView(context, club.id, () => lost(club), heard), club: club.id }; channel.append(h('h2', '', 'Trò chuyện'), view.el); }
    }
    part.replaceChildren(...club ? own(club) : outside()); members.replaceChildren(...club ? people(club) : []);
    games?.paint();
    const twin = moved ? same(held as HTMLElement) : null;
    if (moved && !twin) headline(); else twin?.focus({ preventScroll: true });
    if (!other && scroller && (twin || !moved)) scroller.scrollTop += (twin ?? channel).getBoundingClientRect().top - top;
  };
  const headline = () => { const heading = part.querySelector<HTMLElement>('h2')!; heading.tabIndex = -1; heading.focus({ preventScroll: true }); };
  /** The control that took the place of an old one: same kind, same words, same person. */
  const same = (old: HTMLElement): HTMLElement | null => {
    const about = (node: Element) => [node.tagName, node.textContent, node.ariaLabel, node.closest('li')?.dataset.id].join('|'), wanted = about(old);
    return [...host.querySelectorAll<HTMLElement>('button,input')].find(node => about(node) === wanted) ?? null;
  };
  /** Told by the channel, which asks every few seconds anyway: a new role, or others waiting. An open question is left alone until the next answer. */
  const heard = async ({ club: now }: ChannelPage) => {
    if (!now || !my.club || busy || host.querySelector('.jb-club-ask') || now.role === my.club.role && now.waiting?.join() === my.club.requests?.map(r => r.id).join()) return;
    const mine = ++changes;
    try {
      const news = await api.get<MyClub>('/clubs/mine');
      // Not over a question opened meanwhile, nor over what a pressed button brought.
      if (!gone && mine === changes && news.club && news.club.id === my.club?.id && !host.querySelector('.jb-club-ask')) { my = news; paint(); }
    } catch { /* The next answer of the channel leads here again. */ }
  };
  const lost = ({ id, name }: OwnClub) => {
    if (gone) return;
    // Its field goes away with it.
    if (channel.contains(document.activeElement)) headline();
    if (my.club?.id !== id) return;
    my = { club: null, requests: [] }; paint();
    say(`Bạn không còn ở trong ${name}: bạn đã được đưa ra hoặc câu lạc bộ đã giải tán.`, true);
    void refresh();
  };

  /** Ask first, right above the button that was pressed. "Hủy" changes nothing. */
  const ask = (opener: HTMLElement, question: string, yes: string, run: () => void) => {
    host.querySelector('.jb-club-ask')?.remove();
    const cancel = button('Hủy', () => { box.remove(); opener.focus({ preventScroll: true }); }), box = h('div', 'jb-club-ask', h('p', '', question), h('div', 'jb-online-row', cancel, button(yes, () => { box.remove(); opener.focus({ preventScroll: true }); run(); }, 'jb-online-quiet is-sure')));
    box.setAttribute('role', 'alertdialog'); box.ariaLabel = question;
    box.onkeydown = event => { if (event.key === 'Escape' && !isComposing(event)) { event.preventDefault(); cancel.click(); } };
    (opener.closest('li') ?? opener.parentElement!).before(box);
    cancel.focus(); box.scrollIntoView({ block: 'nearest' });
  };
  const asking = (label: string, question: string, yes: string, run: () => void) => { const b: HTMLButtonElement = button(label, () => ask(b, question, yes, run)); return b; };
  const form = (label: string, value: string, submit: string, max: number, run: (value: string) => void, keep: (value: string) => void) => {
    const field = h('input'), node = h('form', 'jb-channel-form', field, h('button', '', submit));
    Object.assign(field, { type: 'text', autocomplete: 'off', maxLength: max, value, placeholder: label, ariaLabel: label });
    field.onkeydown = keepWord; field.oninput = () => keep(field.value);
    node.onsubmit = event => { event.preventDefault(); run(field.value.trim()); };
    return node;
  };

  function outside(): HTMLElement[] {
    if (!found) return [h('h2', '', 'Tìm câu lạc bộ'), h('p', 'jb-channel-note', 'Đang tải danh sách…'), button('Làm mới', () => void reload(), 'jb-club-small')];
    const { clubs, page, pages, max } = found;
    const waiting = my.requests.map(({ id, name }) => h('li', '', h('strong', '', name), h('small', '', 'Đang chờ duyệt'), button('Rút yêu cầu', () => void act(() => api.delete(`/clubs/${id}/request`), `Đã rút yêu cầu vào ${name}.`))));
    const row = ({ id, name, members: n, requested }: ClubRow) => h('li', '', h('strong', '', name), h('small', '', `${n}/${max} người`),
      requested ? h('small', '', 'Đang chờ duyệt') : n >= max ? h('small', '', 'Đã đủ người') : button('Xin vào', () => void act(() => api.put(`/clubs/${id}/request`), `Đã gửi yêu cầu vào ${name}.`)));
    const go = (to: number) => { if (to >= 1 && to <= pages) find(to).then(latest => { if (latest && !gone) paint(); }, error => { if (!gone) say(gameErrorText(error), true); }); };
    return [
      ...waiting.length ? [h('h2', '', 'Yêu cầu của bạn'), h('ul', 'jb-club-list', ...waiting), button('Làm mới', () => void reload(), 'jb-club-small')] : [],
      h('h2', '', 'Tìm câu lạc bộ'), form('Tên câu lạc bộ', typed.search, 'Tìm', CLUB_NAME.max, value => { search = value; go(1); }, value => { typed.search = value; }),
      clubs.length ? h('ul', 'jb-club-list', ...clubs.map(row)) : h('p', 'jb-channel-note', search ? 'Không có câu lạc bộ nào tên như vậy.' : 'Chưa có câu lạc bộ nào. Hãy lập cái đầu tiên.'),
      ...pages > 1 ? [h('div', 'jb-online-row', button('Trang trước', () => go(page - 1)), h('span', '', `Trang ${page}/${pages}`), button('Trang sau', () => go(page + 1)))] : [],
      h('h2', '', 'Lập câu lạc bộ'), form('Tên mới', typed.name, 'Lập', CLUB_NAME.max, name => void act(async () => { const made = await api.post<MyClub>('/clubs', { name }); typed.name = ''; return made; }, `Đã lập ${name}.`), value => { typed.name = value; }), h('p', 'jb-channel-note', NAME_RULE),
    ];
  }
  /** A line about one person; `same` finds it again by the id. */
  function person(account: number, ...children: Parameters<typeof h>[2][]): HTMLElement { const item = h('li', '', ...children); item.dataset.id = String(account); return item; }
  function own({ id, name, role, members: { length }, max, requests }: OwnClub): HTMLElement[] {
    const row = ({ id: account, name: who, avatar: picture }: { id: number; name: string; avatar: string | null }) => person(account, avatar(who, picture), h('strong', '', who),
      button('Duyệt', () => void act(() => api.put(`/clubs/${id}/members/${account}`), `${who} đã vào câu lạc bộ.`)), button('Từ chối', () => void act(() => api.delete(`/clubs/${id}/requests/${account}`), `Đã từ chối ${who}.`)));
    return [
      h('h2', '', name), h('p', 'jb-channel-note', `${ROLES[role]} · ${length}/${max} người`),
      ...requests ? [h('h2', '', `Yêu cầu vào (${requests.length})`), requests.length ? h('ul', 'jb-club-list', ...requests.map(row)) : h('p', 'jb-channel-note', 'Không có ai đang chờ.')] : [],
      button('Làm mới', () => void reload(), 'jb-club-small'),
    ];
  }
  function people({ id, name, role, members: all }: OwnClub): HTMLElement[] {
    const at = `/clubs/${id}`;
    const row = ({ id: account, name: who, avatar: picture, role: rank }: ClubMember) => {
      const others = account !== user.id && rank !== 'owner', out = others && (role === 'owner' || role === 'manager' && rank === 'member');
      return person(account, avatar(who, picture), h('strong', '', who), h('small', '', ROLES[rank]),
        others && role === 'owner' && button(rank === 'manager' ? 'Thôi quản lý' : 'Đặt quản lý', () => void act(() => api.put(`${at}/members/${account}/role`, { role: rank === 'manager' ? 'member' : 'manager' }), rank === 'manager' ? `${who} trở lại là thành viên.` : `${who} đã là quản lý.`)),
        others && role === 'owner' && asking('Chuyển quyền chủ', `Chuyển quyền chủ cho ${who}? Bạn sẽ thành thành viên thường.`, 'Chuyển quyền', () => void act(() => api.put(at + '/owner', { account }), `${who} đã là chủ câu lạc bộ.`)),
        out && asking('Đưa ra', `Đưa ${who} ra khỏi câu lạc bộ?`, 'Đưa ra', () => void act(() => api.delete(`${at}/members/${account}`), `${who} không còn trong câu lạc bộ.`)));
    };
    return [
      h('h2', '', 'Thành viên'), h('ul', 'jb-club-list', ...all.map(row)),
      h('div', 'jb-online-row', role === 'owner'
        ? asking('Giải tán câu lạc bộ', `Giải tán ${name}? Mọi thành viên, yêu cầu và tin nhắn sẽ mất, không lấy lại được.`, 'Giải tán hẳn', () => void act(() => api.delete(at, { name }), `Đã giải tán ${name}.`, { 'not-found': `${name} không còn là câu lạc bộ của bạn.` }))
        : asking('Rời câu lạc bộ', `Rời ${name}? Muốn vào lại, bạn phải xin duyệt lần nữa.`, 'Rời', () => void act(() => api.delete(`${at}/members/${user.id}`), `Bạn đã rời ${name}.`, { 'not-found': `Bạn không còn ở trong ${name}.` }))),
      ...role === 'owner' ? [h('p', 'jb-channel-note', 'Chủ muốn rời thì phải chuyển quyền cho người khác trước.')] : [],
    ];
  }

  if (!my.club) await find();
  paint();
  host.append(part, channel, friendly, members);
  return { dispose() { gone = true; view?.dispose(); games?.dispose(); } };
}

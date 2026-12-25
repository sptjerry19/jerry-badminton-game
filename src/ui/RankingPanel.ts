import './ranking.css';
import { gameErrorCode, gameErrorText } from '../online/gameApi';
import type { RankingBy, RankingPage, RankingRow } from '../ranking/RankingApi';
import { emptyText, noPlaceText, TABLE_NAMES, valueText } from '../ranking/texts';
import { avatar, button, h } from '../social/dom';
import { LESSONS, lessonName } from '../training/Lessons';
import type { HubContext, Mounted } from './hubSections';

const ERRORS = { 'friends-unavailable': 'Jbam chưa trả lời nên chưa xem được bảng bạn bè. Hãy thử lại sau ít phút.' };

/** The lesson is played in the browser, so the server's record says no more than this. */
const LESSON_PROOF = 'Được máy chủ ghi nhận nghĩa là kết quả thuộc một lượt mở trên máy chủ này và ghi một lần cho đúng tài khoản, còn máy chủ không xem được từng cú đánh.';

/** "Xếp hạng": the tables of this server. `params` are the filters, as `GET /ranking` takes them. */
export async function mount(host: HTMLElement, { api, user, params, open }: HubContext): Promise<Mounted> {
  const { by = 'rating', format = 'singles', who = 'all', lesson = '1', season, page = '1' } = params;
  const filter = { by: by as RankingBy, format, who, lesson, season, page };
  const load = () => api.get<RankingPage>('/ranking', { ...filter, lesson: filter.by === 'lesson' ? filter.lesson : undefined });
  const server = h('p', 'jb-rank-server'), closed = h('p', 'jb-online-info'), filters = h('div', 'jb-rank-filters'), own = h('div', 'jb-rank-own'), list = h('ol', 'jb-rank-list'), note = h('div'), position = h('span');
  position.setAttribute('role', 'status'); own.ariaLabel = 'Vị trí của bạn'; own.setAttribute('role', 'group'); own.tabIndex = -1; list.ariaLabel = 'Bảng xếp hạng';
  /** The newest request; the answers of older ones are dropped. */
  let turn = 0, pages = 1;

  /** Another filter begins at its first page. */
  const go = async (change: Partial<typeof filter>) => {
    Object.assign(filter, { page: '1' }, change);
    const mine = ++turn;
    list.ariaBusy = 'true'; paintFilters();
    try { const answer = await load(); if (mine === turn) swap(() => paint(answer), () => own); } catch (error) { if (mine === turn) swap(() => fail(error), () => note.querySelector('button')!); }
  };
  const choice = (label: string, value: string, options: [value: string, text: string][], change: (value: string) => void) => {
    const field = h('select');
    field.ariaLabel = label; field.append(...options.map(([id, text]) => new Option(text, id))); field.value = value;
    field.onchange = () => change(field.value);
    return field;
  };
  const segment = (label: string, options: [value: string, text: string][], key: 'format' | 'who') => {
    const group = h('div', 'jb-online-segment', ...options.map(([id, text]) => { const b = button(text, () => void go({ [key]: id })); b.dataset.value = id; return b; }));
    group.setAttribute('role', 'group'); group.ariaLabel = label; group.dataset.key = key;
    return group;
  };
  const formats = segment('Thể thức', [['singles', 'Đơn'], ['doubles', 'Đôi']], 'format'), people = segment('Người chơi', [['all', 'Mọi người'], ['friends', 'Bạn bè']], 'who');
  const lessons = choice('Bài học', filter.lesson, LESSONS.map(({ id, title }) => [String(id), `${lessonName(id)} · ${title}`]), value => void go({ lesson: value }));
  let seasons: HTMLSelectElement | null = null;
  const buildFilters = (answer: RankingPage) => {
    const tables = (Object.keys(TABLE_NAMES) as RankingBy[]).filter(id => id !== 'lesson' || answer.lessons);
    seasons = choice('Mùa', String(answer.season), answer.seasons.map(s => [String(s.id), s.label + (s.open ? '' : ' (đã xong)')]), value => void go({ season: value }));
    filters.append(choice('Bảng', filter.by, tables.map(id => [id, TABLE_NAMES[id]]), value => void go({ by: value as RankingBy })), seasons, lessons, formats, people);
  };
  const paintFilters = () => {
    for (const group of [formats, people]) for (const b of group.children) b.ariaPressed = String((b as HTMLElement).dataset.value === filter[group.dataset.key as 'format' | 'who']);
    lessons.hidden = filter.by !== 'lesson'; formats.hidden = seasons!.hidden = filter.by === 'lesson';
  };
  const row = (tag: 'li' | 'div', { place, id, name, avatar: picture, value, tier }: RankingRow) => {
    const { season: chosen, ...rest } = filter, link = button(name, () => open('me', { ...rest, ...(chosen && { season: chosen }), id: String(id) }), 'jb-rank-name');
    link.title = name;
    return h(tag, id === user.id ? 'is-me' : '', h('b', '', String(place)), avatar(name, picture), link, tier && h('small', '', tier), h('span', 'jb-rank-value', valueText(filter.by, value)));
  };
  const turnTo = (label: string, step: number) => button(label, () => { const next = Number(filter.page) + step; if (next >= 1 && next <= pages) void go({ page: String(next) }); });
  const previous = turnTo('Trang trước', -1), next = turnTo('Trang sau', 1), pager = h('div', 'jb-online-row', previous, position, next);
  /** Change what is shown. Focus on something that goes away would leave the hub, and Escape with it. */
  const swap = (change: () => void, target: () => HTMLElement) => {
    const held = document.activeElement as HTMLElement | null, inside = host.contains(held);
    change();
    if (inside && !held!.offsetParent) target().focus();
  };
  const paint = (answer: RankingPage) => {
    ({ pages } = answer); filter.page = String(answer.page);
    list.ariaBusy = null;
    server.textContent = 'Máy chủ ' + answer.server;
    closed.textContent = filter.by === 'lesson' ? LESSON_PROOF : answer.open || filter.by !== 'rating' ? '' : 'Đấu xếp hạng hiện chưa mở. Bảng vẫn giữ kết quả đã có.';
    own.replaceChildren(h('strong', '', 'Vị trí của bạn'), answer.me ? row('div', answer.me) : h('p', '', noPlaceText(answer, filter.by)));
    own.hidden = false;
    // Without friends the only row would be the reader, who is shown above.
    const rows = answer.friends?.count === 0 ? [] : answer.rows;
    list.replaceChildren(...rows.map(r => row('li', r)));
    position.textContent = `Trang ${answer.page}/${answer.pages}`;
    // Not disabled: the pressed one keeps its focus.
    previous.ariaDisabled = answer.page <= 1 ? 'true' : null; next.ariaDisabled = answer.page >= answer.pages ? 'true' : null;
    pager.hidden = answer.pages < 2;
    const text = !rows.length ? emptyText(answer, filter.by) : answer.friends?.more ? `Chỉ tính ${answer.friends.count} bạn đầu tiên.` : '';
    note.replaceChildren(...text ? [h('p', 'jb-online-info', text)] : []);
  };
  const fail = (error: unknown) => {
    list.ariaBusy = null; list.replaceChildren(); own.hidden = pager.hidden = true;
    const text = h('p', '', gameErrorText(error, ERRORS));
    text.setAttribute('role', 'alert');
    note.replaceChildren(h('div', 'jb-online-message', text, button('Thử lại', () => void go({ page: filter.page }))));
  };

  // The filters need one answer. Everybody's table can give it when only Jbam is silent.
  let failed: unknown = null;
  const first = await load().catch(error => {
    if (gameErrorCode(error) !== 'friends-unavailable') throw error;
    failed = error;
    return api.get<RankingPage>('/ranking', { season });
  });
  buildFilters(first); paintFilters(); paint(first);
  if (failed) fail(failed);
  host.append(h('div', 'jb-rank-top', server, closed), filters, own, list, h('div', 'jb-rank-below', note, pager));
  return { dispose() { turn++; } };
}

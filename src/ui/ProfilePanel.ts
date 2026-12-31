import './ranking.css';
import { gameErrorText } from '../online/gameApi';
import type { HistoryMatch } from '../online/history';
import { historyText, opponentText } from '../online/texts';
import { PROFILE_PARTS, type OnlineProfilePage, type Privacy, type ProfileMatch, type ProfileMatches, type ProfilePart } from '../ranking/RankingApi';
import { ACHIEVEMENT_NAMES, howText, PART_NAMES, placementText, titleText, winRate } from '../ranking/texts';
import { avatar, button, h } from '../social/dom';
import type { HubContext } from './hubSections';

/** "Hồ sơ online": the reader's own profile, or with `params.id` somebody else's. The other `params` are the table to go back to. */
export async function mount(host: HTMLElement, { api, user, params: { id = String(user.id), ...board }, say, open }: HubContext): Promise<void> {
  const page = await api.get<OnlineProfilePage>('/profiles/' + encodeURIComponent(id)), { name, own, statistics, achievements, titles = [], history } = page;
  const total = (label: string, value: string) => h('div', '', h('dt', '', label), h('dd', '', value));
  const rank = (format: 'singles' | 'doubles') => { const r = page.ranks[format], placement = own?.placement[format]; return r ? `${r.tier} · ${r.rating}` : placement ? placementText(placement) : 'Chưa có hạng'; };
  if (board.by) host.append(button('❮ Bảng xếp hạng', () => open('ranking', board), 'jb-rank-back'));
  host.append(h('div', 'jb-hub-member', avatar(name, page.avatar), h('strong', '', name)));
  if (page.season) host.append(h('h2', '', 'Xếp hạng · ' + page.season), h('dl', 'jb-hub-totals', total('Đơn', rank('singles')), total('Đôi', rank('doubles'))));
  if (statistics) {
    const { played, won, streak, bestStreak, smashKmh } = statistics;
    host.append(h('h2', '', PART_NAMES.statistics), h('dl', 'jb-hub-totals', total('Thắng', `${won}/${played}`), total('Tỷ lệ thắng', winRate(played, won)), total('Chuỗi hiện tại', String(streak)),
      total('Chuỗi tốt nhất', String(bestStreak)), total('Đập nhanh nhất', smashKmh ? smashKmh + ' km/h' : '–')), h('p', 'jb-rank-note', 'Chỉ tính trận online đã xong. Phòng riêng có Máy không tính.'));
  }
  if (achievements) host.append(h('h2', '', PART_NAMES.achievements), achievements.length || titles.length ? h('ul', 'jb-rank-badges', ...titles.map(title => h('li', '', titleText(title))), ...achievements.map(key => h('li', '', ACHIEVEMENT_NAMES[key]))) : h('p', 'jb-rank-note', own ? 'Chưa có thành tích nào.' : 'Không có thành tích nào được hiện.'));
  if (history) host.append(h('h2', '', PART_NAMES.history), matches(history));
  if (page.hidden.length) host.append(h('p', 'jb-online-info', `Người chơi này ẩn: ${page.hidden.map(part => PART_NAMES[part].toLowerCase()).join(', ')}.`));
  if (own) host.append(h('h2', '', 'Ai xem được hồ sơ của bạn?'), privacy(own.privacy), h('p', 'jb-rank-note', 'Tên, ảnh và hạng luôn công khai. Trong lịch sử đấu của bạn, người khác chỉ thấy tên những ai cũng để lịch sử công khai.'));

  function matches(first: ProfileMatches): HTMLElement {
    const list = h('ul', 'jb-online-history'), empty = h('p', 'jb-rank-note', first.matches.length ? '' : 'Chưa có trận online nào.');
    const row = (shown: ProfileMatch) => {
      // The texts use names only, and a hidden person has one.
      const match = shown as HistoryMatch;
      const { outcome, details } = historyText(match), how = howText(match, own ? null : name), date = h('time', '', new Date(match.endedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }));
      date.dateTime = match.endedAt;
      const item = h('li', 'is-' + match.outcome, h('b', '', outcome), h('strong', '', opponentText(match)), h('span', 'jb-online-history-score', match.score.join(' – ')),
        h('small', '', match.partner && `Cùng ${match.partner.name} · `, how && how + ' · ', details + ' · ', date));
      item.tabIndex = -1;
      return item;
    };
    list.tabIndex = -1;
    let last = first.matches.at(-1)?.match, loading = false;
    list.append(...first.matches.map(row));
    const next = button('Xem thêm', async () => {
      if (loading) return;
      loading = true; next.ariaDisabled = 'true';
      try {
        const answer = await api.get<ProfileMatches>(`/profiles/${page.id}/matches`, { before: last }), rows = answer.matches.map(row), focused = document.activeElement === next;
        list.append(...rows); last = answer.matches.at(-1)?.match ?? last; next.hidden = !answer.more; say('');
        // The pressed button is below the new rows, or gone.
        if (focused) (rows[0] ?? list).focus();
      } catch (error) { say(gameErrorText(error), true); }
      loading = false; next.ariaDisabled = null;
    });
    next.hidden = !first.more;
    return h('div', 'jb-rank-matches', list, empty, next);
  }
  function privacy(saved: Privacy): HTMLElement {
    let saving = false;
    const label = (part: ProfilePart) => `${PART_NAMES[part]}: ${saved[part] === 'public' ? 'mọi người' : 'chỉ mình bạn'}`;
    const switches = PROFILE_PARTS.map(part => button(label(part), async () => {
      if (saving) return;
      saving = true;
      try {
        saved = await api.put<Privacy>('/profile/privacy', { [part]: saved[part] === 'public' ? 'private' : 'public' });
        PROFILE_PARTS.forEach((p, n) => { switches[n].textContent = label(p); });
        say('Đã lưu. ' + label(part) + '.');
      } catch (error) { say(gameErrorText(error), true); }
      saving = false;
    }));
    return h('div', 'jb-online-segment jb-rank-privacy', ...switches);
  }
}

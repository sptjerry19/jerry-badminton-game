import type { OnlineProfile } from '../online/history';
import { avatar, h } from '../social/dom';
import type { HubContext } from './hubSections';

/** "Hồ sơ online": the member and the totals of their match history. */
export async function mount(host: HTMLElement, { api }: HubContext): Promise<void> {
  const { name, avatar: picture, summary: { played, won, streak, smashKmh } } = await api.get<OnlineProfile>('/me');
  const total = (label: string, value: string) => h('div', '', h('dt', '', label), h('dd', '', value));
  host.append(h('div', 'jb-hub-member', avatar(name, picture), h('strong', '', name)),
    h('dl', 'jb-hub-totals', total('Trận đã đấu', String(played)), total('Trận thắng', String(won)), total('Chuỗi thắng', String(streak)),
      total('Đập nhanh nhất', smashKmh ? Math.round(smashKmh) + ' km/h' : '–')));
  if (!played) host.append(h('p', 'jb-online-info', 'Bạn chưa có trận online nào.'));
}

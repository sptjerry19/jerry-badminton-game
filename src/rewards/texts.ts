import { wardrobeItems } from '../wardrobe/WardrobeCatalog';
import type { GameEvent, QuestEntry } from './RewardApi';

/** Refusals of the reward routes. */
export const REWARD_ERRORS = {
  claimed: 'Phần thưởng này đã được nhận rồi.', 'not-finished': 'Nhiệm vụ này chưa xong.', 'quest-over': 'Đã qua hạn nhận thưởng của nhiệm vụ này.',
  'mail-over': 'Thư này đã hết hạn.', 'nothing-to-claim': 'Thư này không có quà.', 'event-not-open': 'Sự kiện chưa mở.', 'event-over': 'Sự kiện đã kết thúc.',
};
/** The server's time between two answers. It never looks at this device's date, which may be wrong or changed. */
export class ServerClock {
  private at = 0;
  private read = 0;
  constructor(private readonly running: () => number = () => performance.now()) {}
  /** `now`: as the server just said. */
  set(now: number): void { this.at = now; this.read = this.running(); }
  now(): number { return this.at + this.running() - this.read; }
}
/** A moment in the player's own time, such as "07:00 Thứ Hai 28/12". */
export function timeText(at: number, timeZone?: string): string {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('vi-VN', { ...options, timeZone }).format(at);
  return [part({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), part({ weekday: 'long' }), part({ day: 'numeric', month: 'numeric' })].join(' ');
}
/** Time that is left, such as "1 giờ 5 phút"; less than a minute counts as one. */
export function leftText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000)), days = Math.floor(minutes / 1440), hours = Math.floor(minutes / 60) % 24;
  return [days && days + ' ngày', hours && hours + ' giờ', !days && minutes % 60 && minutes % 60 + ' phút'].filter(Boolean).join(' ');
}
export const eventState = ({ starts, ends }: GameEvent, now: number): 'soon' | 'open' | 'over' => now < starts ? 'soon' : now < ends ? 'open' : 'over';
/** When what the server said stops being true: a period ends, a claim lapses, an event opens or closes. */
export const nextChange = (quests: readonly QuestEntry[], events: readonly GameEvent[], now: number): number =>
  Math.min(...[...quests.flatMap(q => [q.ends, q.claimUntil]), ...events.flatMap(e => [e.starts, e.ends])].filter(at => at > now));
/** What to say of an item the member had before the mail came. */
export const hadText = (item: string | null): string => `Bạn đã có ${rewardText({ coins: 0, xp: 0, item })} từ trước nên không nhận thêm món này.`;
/** What claiming a mail brought. */
export function claimedText({ had, ...gift }: { coins: number; xp: number; item: string | null; had: boolean }): string {
  const got = rewardText({ ...gift, item: had ? null : gift.item });
  return [got && `Đã nhận ${got}.`, had && hadText(gift.item)].filter(Boolean).join(' ');
}
/** What a reward brings, such as "100 xu · 20 XP"; empty when nothing. */
export function rewardText({ coins, xp, item }: { coins: number; xp: number; item?: string | null }): string {
  return [coins && coins.toLocaleString('vi-VN') + ' xu', xp && xp.toLocaleString('vi-VN') + ' XP', item && (wardrobeItems.find(i => i.id === item)?.name ?? 'một món đồ mới')].filter(Boolean).join(' · ');
}

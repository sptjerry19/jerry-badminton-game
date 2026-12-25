import type { HistoryMatch } from '../online/history';
import { historyText } from '../online/texts';
import type { AchievementId, Placement, ProfilePart, RankingBy, RankingPage, Title } from './RankingApi';

export const TABLE_NAMES: Record<RankingBy, string> = { rating: 'Điểm xếp hạng', smash: 'Đập nhanh nhất', lesson: 'Bài học viện' };
export const PART_NAMES: Record<ProfilePart, string> = { history: 'Lịch sử đấu', achievements: 'Thành tích', statistics: 'Thống kê' };
export const ACHIEVEMENT_NAMES: Record<AchievementId, string> = {
  'first-win': 'Thắng trận online đầu tiên', 'ten-matches': 'Đấu đủ 10 trận online', 'streak-5': 'Thắng 5 trận liền', 'smash-200': 'Đập cầu từ 200 km/h',
};
export const titleText = ({ name, format, club }: Title): string => `Vô địch ${name} (${format === 'singles' ? 'đơn' : 'đôi'}${club ? `, ${club}` : ''})`;
/** How a table shows its numbers. */
export const valueText = (by: RankingBy, value: number): string => by === 'smash' ? value + ' km/h' : by === 'lesson' ? value + '/10' : String(value);
export const placementText = ({ played, of }: Placement): string => `Phân hạng ${played}/${of}`;

/** Why the caller has no place in the table. */
export function noPlaceText({ hidden, placement, seasons, season }: RankingPage, by: RankingBy): string {
  if (hidden) return `Bạn đang ẩn mục ${PART_NAMES[by === 'lesson' ? 'achievements' : 'statistics'].toLowerCase()} nên không có tên trên bảng này. Đổi trong Hồ sơ online.`;
  if (by === 'lesson') return 'Bạn chưa có kết quả bài này.';
  if (by === 'smash') return 'Bạn chưa có cú đập nào được tính ở mục này.';
  if (!placement || !seasons.find(s => s.id === season)?.open) return 'Bạn không có hạng trong mùa này.';
  return `${placementText(placement)}. Đấu đủ ${placement.of} trận xếp hạng thì bạn có tên trên bảng.`;
}
/** Why there are no rows. */
export function emptyText({ friends }: RankingPage, by: RankingBy): string {
  if (friends?.count === 0) return 'Bạn chưa có bạn bè trên Jbam. Hãy kết bạn ở sảnh rồi xem lại.';
  return friends ? 'Bạn bè của bạn chưa có ai trên bảng này.' : by === 'rating' ? 'Chưa ai đấu đủ trận phân hạng.' : 'Bảng này chưa có ai.';
}
/** How a match ended when it was not by points. `name`: whose history it is, null for the reader's own. */
export function howText(match: HistoryMatch, name: string | null): string {
  const { how } = historyText(match);
  return name === null ? how : how.replace(/^Bạn/, () => name);
}
/** Share of matches won. */
export const winRate = (played: number, won: number): string => played ? Math.round(won / played * 100) + '%' : '–';

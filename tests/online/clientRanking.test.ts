import { describe, expect, it } from 'vitest';
import type { HistoryMatch } from '../../src/online/history';
import type { RankingPage } from '../../src/ranking/RankingApi';
import { emptyText, howText, noPlaceText, titleText, valueText, winRate } from '../../src/ranking/texts';

const page = (change: Partial<RankingPage> = {}): RankingPage => ({ server: 'X', open: true, lessons: false, seasons: [{ id: 2, label: 'Mùa 2', open: true }, { id: 1, label: 'Mùa 1', open: false }], season: 2, page: 1, pages: 1, rows: [], me: null, ...change });
const match = (change: Partial<HistoryMatch>): HistoryMatch => ({ match: 'm', outcome: 'lost', end: 'left', opponent: { id: 2, name: 'Bình' }, score: [3, 5], longestRally: 4, smashKmh: 0, seconds: 60, endedAt: '2026-12-24T12:00:00.000Z', ...change });

describe('chữ của bảng xếp hạng và hồ sơ', () => {
  it('đang phân hạng thì nói 3/5, không nói điểm; mùa cũ thì không hứa phân hạng', () => {
    expect(noPlaceText(page({ placement: { played: 3, of: 5 } }), 'rating')).toBe('Phân hạng 3/5. Đấu đủ 5 trận xếp hạng thì bạn có tên trên bảng.');
    expect(noPlaceText(page({ season: 1, placement: { played: 3, of: 5 } }), 'rating')).toBe('Bạn không có hạng trong mùa này.');
    expect(noPlaceText(page({ hidden: true }), 'smash')).toMatch(/^Bạn đang ẩn mục thống kê/);
  });
  it('chưa có bạn khác với bạn chưa có hạng', () => {
    expect(emptyText(page({ friends: { count: 0, more: false } }), 'rating')).toMatch(/^Bạn chưa có bạn bè/);
    expect(emptyText(page({ friends: { count: 2, more: false } }), 'rating')).toMatch(/^Bạn bè của bạn chưa có ai/);
    expect(emptyText(page(), 'rating')).toBe('Chưa ai đấu đủ trận phân hạng.');
  });
  it('lịch sử của người khác gọi tên họ thay cho "Bạn"', () => {
    expect([howText(match({}), null), howText(match({}), '$& Ánh'), howText(match({ outcome: 'won' }), 'Ánh'), howText(match({ end: 'score' }), 'Ánh')]).toEqual(['Bạn đã rời trận', '$& Ánh đã rời trận', 'Đối thủ rời trận', '']);
  });
  it('danh hiệu nói tên giải, nội dung và câu lạc bộ tổ chức', () => {
    const title = { tournament: 1, name: 'Cúp Xuân', format: 'doubles', club: null } as const;
    expect([titleText(title), titleText({ ...title, format: 'singles', club: 'Đội A' })]).toEqual(['Vô địch Cúp Xuân (đôi)', 'Vô địch Cúp Xuân (đơn, Đội A)']);
  });
  it('số và tỷ lệ', () => {
    expect([valueText('rating', 1516), valueText('smash', 215), valueText('lesson', 8), winRate(4, 3), winRate(0, 0)]).toEqual(['1516', '215 km/h', '8/10', '75%', '–']);
  });
});

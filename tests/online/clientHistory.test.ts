import { expect, it } from 'vitest';
import type { HistoryMatch } from '../../src/online/history';
import { historyText, opponentText, summaryText } from '../../src/online/texts';

const match = (change: Partial<HistoryMatch> = {}): HistoryMatch => ({ match: 'm', outcome: 'won', end: 'score', opponent: { id: 2, name: 'B' }, score: [11, 7],
  longestRally: 9, smashKmh: 155, seconds: 180, endedAt: '2026-12-24T10:03:00.000Z', ...change });

it('D06-06: ghi đúng pha dài, cú đập và thời lượng', () => {
  expect(historyText(match())).toEqual({ outcome: 'Thắng', how: '', details: 'Loạt cầu dài nhất 9 chạm · Đập nhanh nhất 155 km/h · Thời gian 3:00' });
  expect(historyText(match({ smashKmh: 0 })).details).toContain('Đập nhanh nhất – ·');
  expect(summaryText({ played: 1, won: 1, streak: 1, smashKmh: 155 })).toBe('Đã đấu 1 trận · Thắng 1 · Chuỗi thắng 1 · Đập nhanh nhất 155 km/h');
});

it('nói đúng ai rời hay mất kết nối, và không gọi trận hủy là thua', () => {
  const how = (outcome: HistoryMatch['outcome'], end: HistoryMatch['end']) => { const t = historyText(match({ outcome, end })); return [t.outcome, t.how]; };
  expect(how('won', 'left')).toEqual(['Thắng', 'Đối thủ rời trận']); expect(how('lost', 'left')).toEqual(['Thua', 'Bạn đã rời trận']);
  expect(how('won', 'timeout')).toEqual(['Thắng', 'Đối thủ mất kết nối']); expect(how('lost', 'timeout')).toEqual(['Thua', 'Bạn mất kết nối quá lâu']);
  expect(how('cancelled', 'service')).toEqual(['Đã hủy', 'Máy chủ gặp sự cố, không tính thắng thua']);
});

it('trận đôi: tên cả hai đối thủ, và đồng đội rời thì không nói là bạn rời', () => {
  expect(opponentText(match())).toBe('B');
  expect(opponentText({ opponents: [{ id: 3, name: 'Chi' }, { id: 0, name: 'Máy' }] })).toBe('Chi và Máy');
  expect(historyText(match({ outcome: 'lost', end: 'left', partnerLeft: true })).how).toBe('Đồng đội rời trận');
  expect(historyText(match({ outcome: 'lost', end: 'timeout', partnerLeft: true })).how).toBe('Đồng đội mất kết nối quá lâu');
});

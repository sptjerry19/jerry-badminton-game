import { describe, expect, it } from 'vitest';
import type { GameEvent, QuestEntry } from '../../src/rewards/RewardApi';
import { claimedText, eventState, leftText, nextChange, rewardText, ServerClock, timeText } from '../../src/rewards/texts';

const SUNDAY = Date.UTC(2026, 11, 27), MONDAY = Date.UTC(2026, 11, 28), HANOI = 'Asia/Ho_Chi_Minh';
const quest = (ends: number): QuestEntry => ({ id: 'q', title: 'T', every: 'day', period: '2026-12-26', ends, claimUntil: ends + 1000, count: 0, target: 1, coins: 1, xp: 0, state: 'open' });
const cup: GameEvent = { id: 'cup', title: 'Cup', text: '', starts: Date.UTC(2026, 11, 30, 9), ends: Date.UTC(2026, 11, 30, 10), coins: 20 };

describe('F05 phần thưởng trên máy người chơi', () => {
  it('F05-02 giờ làm mới theo múi giờ người chơi: 00:00 UTC là 07:00 ở Hà Nội và là tối hôm trước ở New York', () => {
    expect(timeText(SUNDAY, HANOI)).toBe('07:00 Chủ Nhật 27/12');
    expect(timeText(MONDAY, HANOI)).toBe('07:00 Thứ Hai 28/12');
    expect(timeText(SUNDAY, 'America/New_York')).toBe('19:00 Thứ Bảy 26/12');
  });
  it('F05-02 đổi đồng hồ của máy 7 ngày không đổi thời gian còn lại', () => {
    let running = 500;
    const clock = new ServerClock(() => running);
    clock.set(SUNDAY - 60_000); running += 59_000;
    expect(clock.now()).toBe(SUNDAY - 1000);
  });
  it('thời gian còn lại làm tròn lên, không bao giờ âm', () => {
    expect([60_000, 60_001, 3_600_000, 3_660_000, 90_000_000, 7 * 86_400_000, 1, 0, -5].map(leftText)).toEqual(
      ['1 phút', '2 phút', '1 giờ', '1 giờ 1 phút', '1 ngày 1 giờ', '7 ngày', '1 phút', '1 phút', '1 phút']);
  });
  it('F05-04 nút tham gia chỉ có từ lúc mở, tới ngay trước lúc hết; giờ hiện là 16:00–17:00 ở UTC+7', () => {
    expect([cup.starts - 1000, cup.starts, cup.ends - 1000, cup.ends].map(now => eventState(cup, now))).toEqual(['soon', 'open', 'open', 'over']);
    expect([timeText(cup.starts, HANOI), timeText(cup.ends, HANOI)]).toEqual(['16:00 Thứ Tư 30/12', '17:00 Thứ Tư 30/12']);
  });
  it('màn hình tải lại đúng ở mốc gần nhất còn ở phía trước', () => {
    expect(nextChange([quest(MONDAY), quest(SUNDAY)], [cup], SUNDAY - 1)).toBe(SUNDAY);
    expect(nextChange([quest(MONDAY)], [cup], MONDAY)).toBe(MONDAY + 1000);
    expect(nextChange([], [cup], cup.starts)).toBe(cup.ends);
    expect(nextChange([], [cup], cup.ends)).toBe(Infinity);
  });
  it('phần thưởng gọi tên món, bỏ số 0', () => {
    expect(rewardText({ coins: 1500, xp: 20, item: 'headband-b' })).toBe('1.500 xu · 20 XP · Băng đầu Đỏ');
    expect([rewardText({ coins: 0, xp: 5 }), rewardText({ coins: 0, xp: 0, item: null })]).toEqual(['5 XP', '']);
    // Newer than this page.
    expect(rewardText({ coins: 0, xp: 0, item: 'later' })).toBe('một món đồ mới');
  });
  it('nhận thư có món đã có từ trước: không nói là đã nhận món đó', () => {
    const gift = { coins: 100, xp: 0, item: 'headband-b', had: false };
    expect(claimedText(gift)).toBe('Đã nhận 100 xu · Băng đầu Đỏ.');
    expect(claimedText({ ...gift, had: true })).toBe('Đã nhận 100 xu. Bạn đã có Băng đầu Đỏ từ trước nên không nhận thêm món này.');
    expect(claimedText({ ...gift, coins: 0, had: true })).toBe('Bạn đã có Băng đầu Đỏ từ trước nên không nhận thêm món này.');
  });
});

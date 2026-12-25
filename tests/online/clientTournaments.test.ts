import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bracket } from '../../server/game/Bracket';
import type { TournamentEntry, TournamentMatch, TournamentPage } from '../../src/tournaments/TournamentApi';
import { byeSeeds, entryChoices, FRIENDLY_ERRORS, matchChoices, outcomeText, rounds, timeLeft, TOURNAMENT_ERRORS } from '../../src/tournaments/view';

const entry = (seed: number, ...ids: number[]): TournamentEntry => ({ id: seed, seed, people: ids.map(id => ({ id, name: 'Người ' + id })), club: null });
const match = (change: Partial<TournamentMatch> = {}): TournamentMatch => ({ no: 1, round: 1, sides: [{ seed: 1 }, { seed: 2 }], state: 'check-in', deadline: 1000, held: false, winner: null, how: null, score: null, dispute: null, ...change });
const page = (change: Partial<TournamentPage> = {}): TournamentPage => ({
  now: 0, id: 1, name: 'Giải', format: 'singles', points: 21, places: 8, entrants: 'all', club: null, closes: 500, checkInMinutes: 10, prize: 0, state: 'running', champion: null,
  entries: [entry(1, 1), entry(2, 2)], matches: [], me: { organiser: false, entry: null, club: null }, ...change,
});
const own = (change: object = {}) => ({ present: [] as number[], disputeUntil: null, complaint: null, ...change });

describe('G04 màn giải đấu', () => {
  it('G04-02 6 suất: hai hạt giống đầu được miễn, vòng được gọi từ chung kết ngược lại', () => {
    const matches = bracket(6).map(m => match({ no: m.no, round: m.round, sides: [...m.sides] }));
    expect(rounds(matches).map(r => [r.name, r.matches.length])).toEqual([['Tứ kết', 2], ['Bán kết', 2], ['Chung kết', 1]]);
    expect(byeSeeds(matches, 6)).toEqual([1, 2]);
    expect(byeSeeds([], 6)).toEqual([]);
    expect(rounds(bracket(16).map(m => match({ round: m.round })))[0].name).toBe('Vòng 1');
  });
  it('G04-04 thắng do đối thủ vắng không có tỷ số; điểm danh đúng hạn, trễ thì chỉ được ghi', () => {
    expect(outcomeText(page().entries, match({ state: 'done', how: 'absent', winner: 1 }))).toBe('Người 1 thắng · thắng do đối thủ vắng');
    expect(outcomeText(page().entries, match({ state: 'done', how: 'score', winner: 2, score: [15, 21] }))).toBe('Người 2 thắng · 15 – 21');
    expect(matchChoices(page(), match(), 1, 999)).toMatchObject({ side: 0, checkIn: true, late: false });
    expect(matchChoices(page(), match(), 1, 1000).checkIn).toBe(false);
    expect(matchChoices(page(), match({ own: own({ present: [1] }) }), 1, 0).checkIn).toBe(false);
    expect(matchChoices(page(), match(), 9, 0)).toMatchObject({ side: null, checkIn: false });
    const gone = match({ state: 'done', how: 'absent', winner: 1, own: own({ present: [1] }) });
    expect([matchChoices(page(), gone, 2, 2000).late, matchChoices(page(), gone, 1, 2000).late]).toEqual([true, false]);
  });
  it('mã phòng chỉ cho người trong trận đang mở; khiếu nại trong hạn; người tổ chức không xử trận của mình', () => {
    const playing = match({ state: 'playing', own: own({ present: [1, 2], room: 'ABC234' }) }), organiser = page({ me: { organiser: true, entry: null, club: null } });
    expect(matchChoices(page(), playing, 2, 0).room).toBe('ABC234');
    expect(matchChoices(organiser, playing, 9, 0)).not.toHaveProperty('room');
    expect(matchChoices(organiser, playing, 9, 0).judge).toEqual([1, 2]);
    expect(matchChoices(organiser, playing, 1, 0).judge).toBeNull();
    const done = match({ state: 'done', how: 'score', winner: 1, own: own({ disputeUntil: 100 }) });
    expect([matchChoices(page(), done, 2, 99).dispute, matchChoices(page(), done, 2, 100).dispute, matchChoices(page(), done, 9, 99).dispute]).toEqual([true, false, false]);
    expect(matchChoices(organiser, done, 9, 0).judge).toBeNull();
    expect(matchChoices(organiser, { ...done, dispute: 'open' }, 9, 0).judge).toEqual([1, 2]);
  });
  it('G04-01 đã chốt thì không đổi hay rút; suất câu lạc bộ do người đại diện đổi', () => {
    const open = page({ state: 'registration' }), mine = entry(1, 1), pair = entry(3, 1, 2), club = { ...entry(4, 5), club: 'CLB' };
    expect(entryChoices(open, mine, 1, 0)).toEqual({ change: false, withdraw: true, remove: false });
    expect(entryChoices(open, pair, 2, 0)).toEqual({ change: true, withdraw: true, remove: false });
    expect(entryChoices(open, pair, 2, 500).change).toBe(false);
    const manager = page({ state: 'registration', me: { organiser: false, entry: null, club: { id: 1, name: 'CLB' } } });
    expect(entryChoices(manager, club, 9, 0)).toEqual({ change: true, withdraw: true, remove: false });
    expect(entryChoices(page({ state: 'registration', me: { organiser: true, entry: null, club: null } }), mine, 9, 0)).toEqual({ change: false, withdraw: false, remove: true });
    expect(entryChoices(page({ state: 'locked' }), mine, 1, 0)).toEqual({ change: false, withdraw: false, remove: false });
  });
  it('giờ còn lại', () => {
    expect([0, -5, 1, 61_000, 3_600_000, 5_400_000, 90_000_000].map(timeLeft)).toEqual(['hết giờ', 'hết giờ', '0:01', '1:01', '1 giờ 0 phút', '1 giờ 30 phút', '1 ngày 1 giờ']);
  });
  it('mọi mã lỗi của hai máy chủ đều có câu tiếng Việt', () => {
    for (const [file, texts] of [['Tournaments', TOURNAMENT_ERRORS], ['Friendlies', FRIENDLY_ERRORS]] as const) {
      const source = readFileSync(`server/game/${file}.ts`, 'utf8');
      const codes = [...source.matchAll(/(?:refuse\(|ApiError\(\d+, |bad\(|forbidden\(|throw refuse\([^)]*\? )'([a-z-]+)'/g), ...source.matchAll(/\? '([a-z-]+)' : '([a-z-]+)'\)/g)].flatMap(m => m.slice(1));
      expect(codes.length).toBeGreaterThan(5);
      expect(codes.filter(code => !Object.hasOwn(texts, code))).toEqual([]);
    }
  });
});

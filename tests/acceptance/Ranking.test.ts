import { afterEach, describe, expect, it } from 'vitest';
import { newRank, publicRank, rankingConfig, rateMatch, searchGap, startSeason, teamRating, winChance,
  type PlayerRank, type RankedEnding, type RankedFormat } from '../../src/ranking/Ranking';
import { orderQuality, simulateSeason } from '../../src/ranking/RankingSimulation';

const PLACED = rankingConfig.placementMatches;
/** A placed player whose other format holds a number that must never move. */
const rated = (format: RankedFormat, rating: number): PlayerRank => ({
  singles: { rating: 1111, played: 7 }, doubles: { rating: 1222, played: 8 }, [format]: { rating, played: PLACED } });
const NEAR_WINS: RankedEnding = { end: 'score', winner: 'near' }, FAR_WINS: RankedEnding = { end: 'score', winner: 'far' };

function play(format: RankedFormat, near: number[], far: number[], ending: RankedEnding) {
  const outcome = rateMatch(format, { near: near.map(r => rated(format, r)), far: far.map(r => rated(format, r)) }, ending);
  const after = (side: 'near' | 'far') => outcome.ranks[side].map(p => p[format].rating);
  return { ...outcome, near: after('near'), far: after('far') };
}

const original = structuredClone(rankingConfig);
afterEach(() => { Object.assign(rankingConfig, structuredClone(original)); });

describe('F01-01 · Phân hạng riêng theo thể thức', () => {
  it('đếm 4/5 trận đơn, bỏ qua trận hủy, rồi hiện bậc đơn sau trận thứ năm còn đôi vẫn 1/5', () => {
    let kai = newRank();
    const single = (ending: RankedEnding) => { kai = rateMatch('singles', { near: [kai], far: [newRank()] }, ending).ranks.near[0]; };
    for (let n = 0; n < 4; n++) single(NEAR_WINS);
    single({ end: 'service' });
    expect(kai.singles.played).toBe(4);
    expect(kai.doubles).toEqual({ rating: 1500, played: 0 });
    expect(publicRank(kai.singles)).toBeNull();

    single(NEAR_WINS);
    kai = rateMatch('doubles', { near: [kai, newRank()], far: [newRank(), newRank()] }, FAR_WINS).ranks.near[0];
    // 32 + 30 + 26 + 24 + 22: năm trận thắng liền trước người mới 1500 điểm.
    expect(publicRank(kai.singles)).toEqual({ rating: 1634, tier: 'Bạch Kim' });
    expect(kai.doubles).toEqual({ rating: 1468, played: 1 });
    expect(publicRank(kai.doubles)).toBeNull();
  });

  it('trận phân hạng đổi điểm gấp đôi cho riêng người đang phân hạng, từ trận thứ sáu thì như thường', () => {
    const at = (played: number): PlayerRank => ({ ...newRank(), singles: { rating: 1500, played } });
    const first = rateMatch('singles', { near: [at(0)], far: [at(PLACED)] }, NEAR_WINS);
    expect(first.change).toEqual({ near: [32], far: [-16] });
    expect([first.ranks.near[0].singles, first.ranks.far[0].singles]).toEqual([{ rating: 1532, played: 1 }, { rating: 1484, played: PLACED + 1 }]);
    expect(rateMatch('singles', { near: [at(PLACED - 1)], far: [at(0)] }, FAR_WINS).change).toEqual({ near: [-32], far: [32] });
    expect(rateMatch('singles', { near: [at(PLACED)], far: [at(0)] }, NEAR_WINS).change).toEqual({ near: [16], far: [-32] });
  });

  it('trong đội đôi, chỉ người còn phân hạng đôi đổi gấp đôi; phân hạng đơn không ảnh hưởng', () => {
    const veteran: PlayerRank = { singles: { rating: 1500, played: 0 }, doubles: { rating: 1500, played: PLACED } };
    const { change } = rateMatch('doubles', { near: [veteran, newRank()], far: [veteran, veteran] }, NEAR_WINS);
    expect(change).toEqual({ near: [16, 32], far: [-16, -16] });
  });
});

describe('F01-02 · F01-03 · F01-04 · F01-06 · Bảng kết quả mẫu', () => {
  it.each<[string, RankedFormat, number[], number[], RankedEnding, number[], number[]]>([
    ['F01-02 thắng khi ngang trình', 'singles', [1500], [1500], NEAR_WINS, [1516], [1484]],
    ['F01-02 thua khi ngang trình', 'singles', [1500], [1500], FAR_WINS, [1484], [1516]],
    ['F01-03 thắng người hơn 400 điểm', 'singles', [1400], [1800], NEAR_WINS, [1429], [1771]],
    ['F01-03 thua người hơn 400 điểm', 'singles', [1400], [1800], FAR_WINS, [1397], [1803]],
    ['F01-04 đội 1200 và 1600 thắng đội hơn 400 điểm', 'doubles', [1200, 1600], [1750, 1850], NEAR_WINS, [1229, 1629], [1721, 1821]],
    ['F01-04 đội 1200 và 1600 thua đội hơn 400 điểm', 'doubles', [1200, 1600], [1750, 1850], FAR_WINS, [1197, 1597], [1753, 1853]],
    ['F01-06 quá hạn giữ chỗ', 'singles', [1500], [1500], { end: 'timeout', gone: 'near' }, [1484], [1516]],
    ['F01-06 chủ động rời trận', 'singles', [1500], [1500], { end: 'left', gone: 'far' }, [1516], [1484]],
    ['F01-06 một người của đội rời trận', 'doubles', [1500, 1500], [1400, 1600], { end: 'left', gone: 'near' }, [1484, 1484], [1416, 1616]],
    ['F01-06 máy chủ lỗi, hủy trận', 'singles', [1500], [1500], { end: 'service' }, [1500], [1500]],
  ])('%s', (_, format, near, far, ending, nearAfter, farAfter) => {
    expect(play(format, near, far, ending)).toMatchObject({ near: nearAfter, far: farAfter });
  });

  it('F01-04 điểm đội là trung bình hai người, điểm đơn giữ nguyên', () => {
    expect(teamRating('doubles', [rated('doubles', 1200), rated('doubles', 1600)])).toBe(1400);
    expect(teamRating('doubles', [rated('doubles', 1750), rated('doubles', 1850)])).toBe(1800);
    const { ranks } = play('doubles', [1200, 1600], [1750, 1850], NEAR_WINS);
    for (const player of [...ranks.near, ...ranks.far]) expect(player.singles).toEqual({ rating: 1111, played: 7 });
  });

  it('F01-06 bỏ trận tính vào phân hạng của cả hai, trận hủy thì không đổi gì', () => {
    const teams = { near: [newRank()], far: [newRank()] };
    const forfeit = rateMatch('singles', teams, { end: 'timeout', gone: 'near' });
    expect(forfeit).toMatchObject({ winner: 'far', change: { near: [-32], far: [32] } });
    expect([forfeit.ranks.near[0].singles.played, forfeit.ranks.far[0].singles.played]).toEqual([1, 1]);
    expect(rateMatch('singles', teams, { end: 'service' })).toEqual({ winner: null, change: { near: [0], far: [0] }, ranks: teams });
    expect(teams).toEqual({ near: [newRank()], far: [newRank()] });
  });

  it('điểm lẻ nửa làm tròn đối xứng: bên thắng được bao nhiêu, bên thua mất bấy nhiêu', () => {
    rankingConfig.maxChange = 33;
    expect(play('singles', [1500], [1500], NEAR_WINS).change).toEqual({ near: [17], far: [-17] });
    expect(play('singles', [1500], [1500], FAR_WINS).change).toEqual({ near: [-17], far: [17] });
  });

  it('thắng người kém từ khoảng 720 điểm thì không ai đổi điểm', () => {
    expect(play('singles', [2230], [1500], NEAR_WINS)).toMatchObject({ change: { near: [0], far: [0] }, near: [2230], far: [1500] });
    expect(play('singles', [2210], [1500], NEAR_WINS).change).toEqual({ near: [1], far: [-1] });
  });

  it('từ chối đội thiếu hoặc thừa người', () => {
    expect(() => play('doubles', [1500], [1500, 1500], NEAR_WINS)).toThrow('doubles');
    expect(() => play('singles', [1500], [1500, 1500], NEAR_WINS)).toThrow('singles');
  });
});

describe('F01-05 · Biên của cả bảy bậc xếp hạng', () => {
  it.each([[1299, 'Đồng'], [1474, 'Bạc'], [1624, 'Vàng'], [1749, 'Bạch Kim'], [1874, 'Kim Cương'], [1999, 'Cao Thủ'],
    [1300, 'Bạc'], [1475, 'Vàng'], [1625, 'Bạch Kim'], [1750, 'Kim Cương'], [1875, 'Cao Thủ'], [2000, 'Huyền Thoại'],
  ])('%i điểm là bậc %s', (rating, tier) => {
    expect(publicRank({ rating, played: PLACED })).toEqual({ rating, tier });
  });
});

describe('F01 · Chuyển mùa, tìm đối thủ và luật hàng đợi', () => {
  it('mùa mới giữ nửa khoảng cách tới 1500, phân hạng lại từ 0/5 cho cả hai thể thức', () => {
    const next = startSeason({ singles: { rating: 1800, played: 40 }, doubles: { rating: 1200, played: 3 } });
    expect(next).toEqual({ singles: { rating: 1650, played: 0 }, doubles: { rating: 1350, played: 0 } });
    expect(publicRank(next.singles)).toBeNull();
    expect(startSeason(newRank())).toEqual(newRank());
  });

  it('chuyển mùa làm tròn đối xứng trên và dưới 1500', () => {
    const next = startSeason({ singles: { rating: 1799, played: 9 }, doubles: { rating: 1201, played: 9 } });
    expect([next.singles.rating, next.doubles.rating]).toEqual([1650, 1350]);
  });

  it.each([[0, 50], [19.9, 50], [20, 100], [40, 150], [139, 350], [140, 400], [3600, 400]])('chờ %f giây thì tìm người lệch tối đa %i điểm', (waited, gap) => {
    expect(searchGap(waited)).toBe(gap);
  });

  it('mỗi hàng đợi đánh 21 điểm, hỗ trợ ngắm mức chuẩn, chung một sân', () => {
    expect(rankingConfig.queues).toEqual({
      singles: { teamSize: 1, points: 21, aimAssist: 'normal', court: 'jerry-outdoor' },
      doubles: { teamSize: 2, points: 21, aimAssist: 'normal', court: 'jerry-outdoor' },
    });
  });
});

describe('F01 · Chạy thử một mùa trên dữ liệu giả', () => {
  const season = { seed: 20261224, players: 60, rounds: 300, weakest: 1000, strongest: 2000 };

  it.each(['singles', 'doubles'] as const)('%s: điểm xếp đúng thứ tự thực lực và tổng điểm không đổi', format => {
    const players = simulateSeason(format, season), other = format === 'singles' ? 'doubles' : 'singles';
    expect(orderQuality(format, players)).toBeGreaterThan(.95);
    expect(players.reduce((sum, p) => sum + p.rank[format].rating, 0)).toBe(season.players * rankingConfig.startRating);
    expect(players.every(p => p.rank[format].played === season.rounds && p.rank[other].played === 0)).toBe(true);
    expect(simulateSeason(format, season)).toEqual(players);
  });

  it('cơ hội thắng của hai bên luôn cộng lại bằng 1', () => {
    expect(winChance(0)).toBe(.5);
    expect(winChance(400)).toBeCloseTo(10 / 11);
    expect(winChance(137) + winChance(-137)).toBeCloseTo(1);
  });
});

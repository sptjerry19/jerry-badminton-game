// So các phương án ngưỡng bậc bằng đúng luật của game, chỉ đổi rankingConfig trong bộ nhớ. Từ 25/12/2026 game dùng phương án D.
// Chạy từ gốc repo: node production/qa/evidence/F01/2026-12-25/phuong-an.mjs
// 240 người, thực lực phân phối chuẩn (trung bình 1500, độ lệch 250), trung bình 5 hạt giống. Mỗi người gặp người gần điểm mình.
// Bảng cuối: phương án D khi người chơi vào mùa rải rác, nên người mới gặp người đã có hạng.
import { createServer } from 'vite';

const NAMES = ['Huyền Thoại', 'Cao Thủ', 'Kim Cương', 'Bạch Kim', 'Vàng', 'Bạc', 'Đồng'], SEEDS = [1, 2, 3, 4, 5], PLAYERS = 240;
const plans = {
  'A · ngưỡng cũ': { tiers: [3500, 3000, 2500, 2000, 1500, 1000], factor: 1 },
  'B · bậc cách 150': { tiers: [2100, 1950, 1800, 1650, 1500, 1350], factor: 1 },
  'C · như B, phân hạng K 64': { tiers: [2100, 1950, 1800, 1650, 1500, 1350], factor: 2 },
  'D · cách 125, Bạc rộng hơn': { tiers: [2000, 1875, 1750, 1625, 1475, 1300], factor: 2 },
};
const vite = await createServer({ logLevel: 'error', appType: 'custom', server: { middlewareMode: true, watch: null, ws: false } });
try {
  const { newRank, publicRank, rankingConfig, rateMatch, teamRating, winChance } = await vite.ssrLoadModule('/src/ranking/Ranking.ts');
  const { orderQuality } = await vite.ssrLoadModule('/src/ranking/RankingSimulation.ts');
  const { mulberry32 } = await vite.ssrLoadModule('/src/core/rng.ts');
  const season = (format, seed, rounds, spread = 0) => {
    const rng = mulberry32(seed), size = rankingConfig.queues[format].teamSize, normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
    const all = Array.from({ length: PLAYERS }, () => ({ strength: 1500 + 250 * normal(), rank: newRank(), joins: Math.floor(rng() * spread) })).sort((a, b) => a.strength - b.strength);
    const mean = team => team.reduce((sum, p) => sum + p.strength, 0) / team.length;
    for (let round = 0; round < rounds; round++) {
      const order = all.filter(p => p.joins <= round).map(p => ({ p, at: teamRating(format, [p.rank]) + rng() * 100 })).sort((a, b) => a.at - b.at).map(({ p }) => p);
      for (let n = 0; n + size * 2 <= order.length; n += size * 2) {
        const seats = order.slice(n, n + size * 2), near = size === 1 ? [seats[0]] : [seats[0], seats[3]], far = seats.filter(p => !near.includes(p));
        const { ranks } = rateMatch(format, { near: near.map(p => p.rank), far: far.map(p => p.rank) }, { end: 'score', winner: rng() < winChance(mean(near) - mean(far)) ? 'near' : 'far' });
        near.forEach((p, i) => { p.rank = ranks.near[i]; }); far.forEach((p, i) => { p.rank = ranks.far[i]; });
      }
    }
    return all;
  };
  for (const format of ['singles', 'doubles']) {
    const rows = [];
    for (const [plan, { tiers, factor }] of Object.entries(plans)) {
      rankingConfig.tiers = NAMES.map((name, i) => ({ name, from: tiers[i] ?? -Infinity })); rankingConfig.placementFactor = factor;
      for (const rounds of [5, 30, 100]) {
        const count = Object.fromEntries(NAMES.map(name => [name, 0])); let order = 0;
        for (const seed of SEEDS) { const all = season(format, seed, rounds); order += orderQuality(format, all) / SEEDS.length; for (const p of all) count[publicRank(p.rank[format]).tier]++; }
        rows.push({ 'phương án': plan, 'số trận': rounds, 'đúng thứ tự': order.toFixed(2), ...Object.fromEntries(NAMES.toReversed().map(name => [name, (100 * count[name] / PLAYERS / SEEDS.length).toFixed(1) + '%'])) });
      }
    }
    console.log(format === 'singles' ? 'ĐƠN' : 'ĐÔI'); console.table(rows);
  }
  // Vòng lặp trên kết thúc ở phương án D, nên cấu hình lúc này là D.
  const late = [];
  for (const format of ['singles', 'doubles']) for (const spread of [0, 60]) {
    const count = Object.fromEntries(NAMES.map(name => [name, 0])); let order = 0, mean = 0, ranked = 0;
    for (const seed of SEEDS) { const all = season(format, seed, 100, spread); order += orderQuality(format, all) / SEEDS.length;
      for (const p of all) { mean += p.rank[format].rating / PLAYERS / SEEDS.length; const shown = publicRank(p.rank[format]); if (shown) { ranked++; count[shown.tier]++; } } }
    late.push({ 'thể thức': format, 'vào mùa': spread ? `rải trong ${spread} vòng đầu` : 'cùng lúc', 'điểm trung bình': mean.toFixed(1), 'đúng thứ tự': order.toFixed(2), ...Object.fromEntries(NAMES.toReversed().map(name => [name, (100 * count[name] / ranked).toFixed(1) + '%'])) });
  }
  console.log('PHƯƠNG ÁN D, 100 VÒNG'); console.table(late);
} finally { await vite.close(); }

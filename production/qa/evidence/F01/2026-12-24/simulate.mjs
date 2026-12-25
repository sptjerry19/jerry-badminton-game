// In số liệu mô phỏng trong README này, dùng đúng mã luật của game. Chạy: node production/qa/evidence/F01/2026-12-24/simulate.mjs
import { createServer } from 'vite';

const vite = await createServer({ logLevel: 'error', appType: 'custom', server: { middlewareMode: true, watch: null, ws: false } });
try {
  const { newRank, publicRank, rateMatch } = await vite.ssrLoadModule('/src/ranking/Ranking.ts');
  const { orderQuality, simulateSeason } = await vite.ssrLoadModule('/src/ranking/RankingSimulation.ts');
  const rows = [];
  for (const format of ['singles', 'doubles']) for (const [weakest, strongest] of [[1000, 2000], [500, 2500]]) for (const rounds of [5, 30, 100, 300]) {
    const players = simulateSeason(format, { seed: 20261224, players: 60, rounds, weakest, strongest }), tiers = {};
    const ratings = players.map(p => p.rank[format].rating);
    for (const p of players) { const { tier } = publicRank(p.rank[format]); tiers[tier] = (tiers[tier] ?? 0) + 1; }
    rows.push({ format, strength: `${weakest}-${strongest}`, matches: rounds, order: orderQuality(format, players).toFixed(3),
      lowest: Math.min(...ratings), highest: Math.max(...ratings), sum: ratings.reduce((a, b) => a + b), tiers: JSON.stringify(tiers) });
  }
  console.table(rows);

  // Thắng mọi trận trước người 1500 điểm: số trận để lên từng bậc, và điểm dừng.
  let rank = newRank(), tier = '', matches = 0;
  for (;;) {
    const { change, ranks } = rateMatch('singles', { near: [rank], far: [newRank()] }, { end: 'score', winner: 'near' });
    if (!change.near[0]) break;
    [rank] = ranks.near; matches++;
    const now = publicRank(rank.singles)?.tier;
    if (now && now !== tier) console.log(`${matches} trận: ${rank.singles.rating} điểm, ${tier = now}`);
  }
  console.log(`Dừng ở ${rank.singles.rating} điểm sau ${matches} trận thắng liền`);
} finally { await vite.close(); }

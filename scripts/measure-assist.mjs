// Đo cân bằng của Hỗ trợ di chuyển (C09-05) với bot, không cần trình duyệt.
// Chạy: node scripts/measure-assist.mjs [easy|normal|hard] [giây chờ trước khi ra lệnh] [seed ...]
// Người chơi giả lập chọn ngẫu nhiên cú và bên. Mỗi seed là 100 giây trận. Khởi động mất khoảng 14 giây, mỗi seed chưa tới 1 giây:
// nên đưa nhiều seed vào một lần chạy.
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const [difficulty = 'normal', delay = '.35', ...rest] = process.argv.slice(2), seeds = rest.length ? rest.map(Number) : Array.from({ length: 24 }, (_, n) => 21 + n);
const vite = await createServer({ logLevel: 'error', appType: 'custom', server: { middlewareMode: true, watch: null, ws: false } });
try {
  const { playAssisted } = await vite.ssrLoadModule('/tests/assist/assistedMatch.ts');
  const { GLTFLoader } = await vite.ssrLoadModule('/src/core/GltfLoader.ts');
  const glb = await readFile(new URL('../public/models/athlete.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  const sum = { won: 0, lost: 0, faced: 0, returned: 0, shots: {}, calls: {} };
  const aimed = { drop: [], clear: [] };
  let hits = 0;
  for (const seed of seeds) {
    const run = await playAssisted(scene, { seed, difficulty, delay: Number(delay), seconds: 100 });
    for (const key of ['won', 'lost', 'faced', 'returned']) sum[key] += run[key];
    for (const key of ['shots', 'calls']) for (const [name, n] of Object.entries(run[key])) sum[key][name] = (sum[key][name] ?? 0) + n;
    for (const a of run.aimed) aimed[a.stroke].push(a);
    hits += run.hits.reduce((a, b) => a + b, 0);
  }
  const rallies = sum.won + sum.lost, percent = (part, all) => Math.round(1000 * part / Math.max(1, all)) / 10;
  // C09-02: bỏ nhỏ rơi cách lưới dưới 2,5 m, phông hơn 4,5 m, đúng bên đã chọn.
  const share = (list, ok) => percent(list.filter(ok).length, list.length);
  const landing = { dropShort: share(aimed.drop, a => a.depth < 2.5), clearDeep: share(aimed.clear, a => a.depth > 4.5), rightSide: share([...aimed.drop, ...aimed.clear], a => a.sideways > 0) };
  console.log(JSON.stringify({ difficulty, delay: Number(delay), seeds, rallies, winPercent: percent(sum.won, rallies), returnPercent: percent(sum.returned, sum.faced), hitsPerRally: Math.round(10 * hits / Math.max(1, rallies)) / 10, landing, ...sum }));
} finally { await vite.close(); }

// Đo nhanh độ dài pha cầu của bot Vừa, không cần trình duyệt (khoảng 1 giây mỗi seed).
// Chạy: node scripts/measure-rallies.mjs [seed ...]
// Bằng chứng nghiệm thu A02 vẫn là scripts/benchmark-normal-rally.mjs.
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const args = process.argv.slice(2).map(Number), seeds = args.length ? args : [314159, 271828, 8675309];
const vite = await createServer({ logLevel: 'error', appType: 'custom', server: { middlewareMode: true, watch: null, ws: false } });
try {
  const { HeadlessSingles } = await vite.ssrLoadModule('/src/simulation/HeadlessSingles.ts');
  const { config } = await vite.ssrLoadModule('/src/game/GameConfig.ts');
  const { GLTFLoader } = await vite.ssrLoadModule('/src/core/GltfLoader.ts');
  const glb = await readFile(new URL('../public/models/athlete.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  for (const seed of seeds) {
    const histogram = {}, calls = {};
    let hits = 0, completed = 0, long = 0;
    const begin = async () => {
      const match = await HeadlessSingles.create(scene, { seed, points: 21, difficulty: 'normal', autopilot: true });
      match.events.on('shuttleHit', () => { hits++; });
      match.events.on('rallyEnded', e => {
        histogram[hits] = (histogram[hits] ?? 0) + 1;
        calls[e.result.call] = (calls[e.result.call] ?? 0) + 1;
        completed++; if (hits >= 4) long++; hits = 0;
      });
      match.start();
      return match;
    };
    let match = await begin();
    for (let tick = 0; tick < 180 / config.physics.fixedDt; tick++) {
      if (match.stage === 'result') match = await begin();
      match.step(config.physics.fixedDt);
    }
    console.log(JSON.stringify({ seed, long, completed, histogram, calls }));
  }
} finally { await vite.close(); }

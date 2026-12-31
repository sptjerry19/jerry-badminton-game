// Đo nhanh trận đôi bot Vừa (E03), không cần trình duyệt.
// Chạy: node scripts/measure-doubles.mjs [11|21] [seed ...]. Ghế s1 đi qua đường nhập liệu của người chơi khi đặt HUMAN=1.
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const [points = 11, ...rest] = process.argv.slice(2).map(Number), seeds = rest.length ? rest : [314159, 271828, 8675309];
const vite = await createServer({ logLevel: 'error', appType: 'custom', server: { middlewareMode: true, watch: null, ws: false } });
try {
  const { HeadlessDoubles } = await vite.ssrLoadModule('/src/simulation/HeadlessDoubles.ts');
  const { MatchRoster } = await vite.ssrLoadModule('/src/game/MatchRoster.ts');
  const { GLTFLoader } = await vite.ssrLoadModule('/src/core/GltfLoader.ts');
  const glb = await readFile(new URL('../public/models/athlete.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  const roster = new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: ['s1', 's2', 's3', 's4'].map((id, n) => ({
    id, teamId: n < 2 ? 'A' : 'B', side: n < 2 ? 'near' : 'far', characterId: 'kai', displayName: id,
    inputSource: process.env.HUMAN && n === 0 ? 'remote' : 'bot' })) });
  const count = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
  for (const seed of seeds) {
    const match = await HeadlessDoubles.create(scene, { seed, points, difficulty: 'normal', roster, firstServer: 's1', firstReceiver: 's3' });
    const lengths = {}, calls = {}, hitsBy = {}, whiffs = {}, outcomes = {}, reasons = {}, shots = {};
    let hits = 0, last = '', rally = 0, close = 0;
    match.events.on('shuttleHit', e => { hits++; count(hitsBy, e.seatId); count(shots, e.shot); last = `${e.shot}`; });
    match.events.on('swingMissed', e => count(whiffs, e.seatId));
    match.events.on('rallyEnded', e => {
      count(lengths, hits); count(calls, e.result.fault ?? (e.result.call === 'body' ? `body after ${last}` : e.result.call)); hits = 0;
    });
    const seen = new Set();
    match.start();
    const t0 = performance.now();
    while (match.stage === 'play' && match.time < 3600) {
      match.step();
      if (match.flow.state === 'rally') {
        for (const [a, b] of [['s1', 's2'], ['s3', 's4']]) { rally++; if (match.seat(a).player.pos.distanceTo(match.seat(b).player.pos) < 0.5) close++; }
      }
      for (const r of match.tactics.log) if (r.outcome !== 'pending' && !seen.has(r)) { seen.add(r); count(outcomes, r.outcome); count(reasons, r.reason); }
    }
    console.log(JSON.stringify({ seed, stage: match.stage, score: match.rules.score, simulated: Math.round(match.time),
      wallMs: Math.round(performance.now() - t0), lengths, calls, shots, hitsBy, whiffs, outcomes, reasons, partnersWithinHalfMetre: +(close / rally).toFixed(4) }));
  }
} finally { await vite.close(); }

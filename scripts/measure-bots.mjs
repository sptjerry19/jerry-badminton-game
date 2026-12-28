// Đo sức của các mức bot online (D09-06) bằng cách cho chúng đấu với nhau, không cần trình duyệt.
// Chạy: node scripts/measure-bots.mjs [singles|doubles] [số trận mỗi cặp]. Mỗi thể thức mất khoảng một phút.
// Thêm `follow` ở cuối thì đo D09-07: những người chơi có sức cố định đánh liên tiếp với bot do máy chủ chọn, số trận là nhiều nhất cho mỗi người sau 20 trận làm quen;
// thêm một mức sau `follow` thì đo mười người chơi mới cùng mức đó, để có đủ trận. Đo quá hai phút thì dừng với số trận đã có; mức 2 và 3 đánh đôi cần `MINUTES=6`. Trận đôi giữa các mức yếu rất dài: sau 900 giây trong trận, bên đang dẫn được tính là thắng.
// Thêm `hard` ở cuối thì chỉ đo mức 10 với bot Khó.
// In tỷ lệ thắng của mỗi mức trước mức ngay dưới, và của mức 10 trước bot Khó. Mỗi trận 11 điểm, hai bên đổi sân luân phiên.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

if (isMainThread) await main(); else await work();

async function main() {
  const format = process.argv[2] === 'doubles' ? 'doubles' : 'singles', each = Number(process.argv[3] ?? (format === 'doubles' ? 24 : 60));
  const { build } = await import('vite'), dir = await mkdtemp(join(tmpdir(), 'measure-bots-')), entry = '\0measure';
  try {
    const from = path => JSON.stringify(fileURLToPath(new URL('../' + path, import.meta.url)).replaceAll('\\', '/'));
    await build({ configFile: false, publicDir: false, logLevel: 'error', ssr: { noExternal: true }, build: { ssr: true, outDir: dir, minify: false, rolldownOptions: { input: entry, output: { entryFileNames: 'game.mjs' } } },
      plugins: [{ name: 'entry', resolveId: id => id === entry ? id : null, load: id => id === entry ? `export { botLevels } from ${from('server/botLevels.ts')}; export { Bots, startOfBots } from ${from('server/Bots.ts')}; export { MatchHistory } from ${from('server/MatchHistory.ts')}; export { newRank, rateMatch } from ${from('src/ranking/Ranking.ts')}; export { HeadlessSingles } from ${from('src/simulation/HeadlessSingles.ts')};
        export { HeadlessDoubles } from ${from('src/simulation/HeadlessDoubles.ts')}; export { MatchRoster } from ${from('src/game/MatchRoster.ts')}; export { parseSimulationTemplate } from ${from('src/simulation/SimulationFigure.ts')};` : null }] });
    const { botLevels } = await import(pathToFileURL(join(dir, 'game.mjs')));
    const pairs = [...botLevels.slice(1).map((_, n) => [n + 1, n]), [9, 'hard'], [5, 'normal'], [1, 'easy']].filter(([, b]) => process.argv[4] !== 'hard' || b === 'hard');
    const follow = process.argv[4] === 'follow';
    const jobs = follow ? followers(botLevels.length, format, Number(process.argv[3]), Number(process.argv[5] ?? 0)) : pairs.flatMap(([a, b]) => Array.from({ length: each }, (_, n) => ({ near: n % 2 ? b : a, far: n % 2 ? a : b, seed: 1000 + n * 7, format })));
    const results = [], started = performance.now();
    await Promise.all(Array.from({ length: Math.max(1, Math.min(12, availableParallelism() - 3)) }, () => new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { dir } }), next = () => { const job = jobs.pop(); if (job) worker.postMessage(job); else { void worker.terminate(); done(); } };
      worker.on('message', result => { if (result !== 'ready') results.push(result); next(); }).on('error', fail);
    })));
    if (follow) { report(results, format); console.log(Math.round((performance.now() - started) / 1000), 'giây'); return; }
    const name = n => typeof n === 'number' ? 'mức ' + (n + 1) : { easy: 'Dễ', normal: 'Vừa', hard: 'Khó' }[n];
    for (const [a, b] of pairs) {
      const own = results.filter(r => r.near === a && r.far === b || r.near === b && r.far === a), won = who => own.filter(r => r.won === who).length;
      console.log(`${format} · ${name(a)} thắng ${name(b)}: ${Math.round(100 * won(a) / (won(a) + won(b)))}% của ${won(a) + won(b)} trận` + (won(null) ? `, ${won(null)} trận quá dài` : ''));
    }
    const mean = key => results.reduce((sum, r) => sum + r[key], 0);
    console.log(`trung bình ${Math.round(mean('seconds') / results.length)} giây một trận, ${(mean('hits') / mean('rallies')).toFixed(1)} lần chạm một pha`);
    console.log(Math.round((performance.now() - started) / 1000), 'giây');
  } finally { await rm(dir, { recursive: true, force: true }); }
}

/** People as strong as levels 2 to 9; every other one is measured in ranked play as well. One worker for each, for their matches follow each other. */
function followers(levels, format, matches, only) {
  if (only) return Array.from({ length: 10 }, (_, person) => ({ player: only - 1, ranked: person % 2 === 1, person, format, matches }));
  return Array.from({ length: levels - 2 }, (_, n) => n + 1).flatMap(player => (player % 2 ? [false, true] : [false]).map(ranked => ({ player, ranked, format, matches })));
}
function report(results, format) {
  results.sort((a, b) => a.player - b.player || a.ranked - b.ranked);
  const rate = won => Math.round(100 * won.filter(Boolean).length / won.length) + '%';
  for (const r of results) console.log(`${format} · người sức mức ${r.player + 1}, ${r.ranked ? 'xếp hạng' : 'đấu thường'}: 20 trận đầu thắng ${rate(r.won.slice(0, 20))}, sau đó ${rate(r.won.slice(20))} của ${r.won.length - 20}; mức bot trung bình 5 trận đầu ${average(r.met.slice(0, 5))}, về sau ${average(r.met.slice(20))}${r.long ? `; ${r.long} trận quá dài` : ''}`);
  const later = results.flatMap(r => r.won.slice(20));
  console.log(`${format} · tất cả: thắng ${rate(later)} của ${later.length} trận sau khi làm quen`);
}
function average(list) { return (list.reduce((sum, n) => sum + n, 0) / list.length).toFixed(1); }

async function work() {
  const { botLevels, HeadlessSingles, HeadlessDoubles, MatchRoster, parseSimulationTemplate, Bots, startOfBots, MatchHistory, newRank, rateMatch } = await import(pathToFileURL(join(workerData.dir, 'game.mjs')));
  const glb = await readFile(new URL('../public/models/athlete.glb', import.meta.url)), template = await parseSimulationTemplate(new Uint8Array(glb).buffer);
  const strength = n => typeof n === 'number' ? botLevels[n] : n;
  /** One person with a new account, match after match against whoever the server would choose. */
  const followed = async ({ player, ranked, person = 0, format, matches }) => {
    let seed = player * 1000 + Number(ranked) * 500 + person * 7919;
    const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const accounts = Array.from({ length: 60 }, (_, n) => ({ id: 100 + n, name: 'b' + n, character: 'kai', level: n % 10 + 1 })), history = new MatchHistory(null, undefined, startOfBots(accounts)), bots = new Bots(accounts, { history, random });
    let rank = newRank(), long = 0; const won = [], met = [], stop = performance.now() + Number(process.env.MINUTES ?? 2) * 60_000;
    while (won.length < 20 + matches && performance.now() < stop) {
      const seats = bots.fill(format, [{ id: 1, skill: ranked ? rank[format].rating : history.skill(1) }], new Set()), level = seat => botLevels[seats.get(seat).level - 1], match = 'm' + won.length;
      const foes = format === 'singles' ? ['s2'] : ['s3', 's4'], { side, cut } = await play({ format, limit: 900, seed: 1 + won.length * 7 + player + person * 104729, near: botLevels[player], partner: format === 'doubles' ? level('s2') : null, far: level(foes[0]), second: foes[1] && level(foes[1]) });
      long += Number(cut);
      const people = [['s1', 1], ...[...seats].map(([seat, b]) => [seat, b.id])], at = new Date(Date.UTC(2026, 11, 27) + won.length * 600_000).toISOString(), strength = id => history.strength(id, format);
      const as = id => id === 1 ? rank : { ...newRank(), [format]: { rating: strength(id), played: 5 } }, team = own => people.filter(([seat]) => foes.includes(seat) !== own).map(([, id]) => as(id));
      rank = rateMatch(format, { near: team(true), far: team(false) }, { end: 'score', winner: side }).ranks.near[0];
      history.add({ v: 2, match, kind: ranked ? 'ranked' : 'quick', points: 11, court: 'jerry-outdoor', end: 'score', won: side, winner: null, gone: null, longestRally: 0, seconds: 0, startedAt: at, endedAt: at,
        players: people.map(([seat, id]) => ({ id, seat, side: foes.includes(seat) ? 'far' : 'near', character: 'kai', score: 0, smashKmh: 0 })) }, people.map(([, id]) => ({ id, name: 'x' })));
      won.push(side === 'near'); met.push(foes.reduce((sum, seat) => sum + seats.get(seat).level, 0) / foes.length);
    }
    return { player, ranked, won, met, long };
  };
  const play = async ({ format, near, far, seed, partner = null, second = null, limit = 1500 }) => {
    const seat = (id, side) => ({ id, teamId: side === 'near' ? 'A' : 'B', side, characterId: 'kai', displayName: id, inputSource: 'bot' });
    const match = format === 'singles' ? await HeadlessSingles.create(template, { seed, points: 11, difficulty: 'normal', autopilot: true, bots: { near: strength(near), far: strength(far) } })
      : await HeadlessDoubles.create(template, { seed, points: 11, difficulty: 'normal', firstServer: 's1', firstReceiver: 's3', characterMotion: true, difficulties: { s1: strength(near), s2: strength(partner ?? near), s3: strength(far), s4: strength(second ?? far) },
        roster: new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: [seat('s1', 'near'), seat('s2', 'near'), seat('s3', 'far'), seat('s4', 'far')] }) });
    let hits = 0, rallies = 0;
    match.events.on('shuttleHit', () => { hits++; }); match.events.on('rallyEnded', () => { rallies++; });
    match.start();
    let ticks = 0;
    while (match.stage === 'play' && ticks++ < 120 * limit) match.step(1 / 120);
    const { score } = match.flow.rules, cut = !match.flow.rules.winner(), side = match.flow.rules.winner() ?? (limit < 1500 ? score.near > score.far ? 'near' : 'far' : null);
    return { format, near, far, side, cut, won: side && { near, far }[side], hits, rallies, seconds: ticks / 120 };
  };
  parentPort.on('message', async job => parentPort.postMessage(await (job.matches ? followed(job) : play(job))));
  parentPort.postMessage('ready');
}

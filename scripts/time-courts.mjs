// Times the running game on this machine, court by court. Nothing else may draw meanwhile: close other games and videos first.
//   node scripts/time-courts.mjs presets [court…]                  every graphics preset on this tree: what a frame costs, and the pace of the real loop
//   node scripts/time-courts.mjs play [court…]                     the real loop during SECONDS (10) of rallies that play themselves, High preset; ROOT times another checkout
//   node scripts/time-courts.mjs compare <old tree> [court…]       this tree against another checkout, interleaved A B B A so that both meet the same clock speeds
// `frame` waits for the graphics card after each frame; `stream` sends 30 frames and waits once, which keeps the card at full clock. Milliseconds.
// PLAYWRIGHT_MODULE and CHROME work as in check-common.mjs. ROUNDS sets how often each court is measured.
import os from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const COURTS = ['jerry-outdoor', 'school-court', 'sunset-park', 'rooftop-court', 'training-center', 'professional-arena', 'night-stadium', 'championship-arena'];
const PRESETS = ['low', 'medium', 'high'], here = fileURLToPath(new URL('..', import.meta.url)).replace(/^[a-z]:/, d => d.toUpperCase()), args = process.argv.slice(2), mode = args.shift(), other = mode === 'compare' ? args.shift() : null;
if (!['presets', 'play', 'compare'].includes(mode) || mode === 'compare' && !other) throw new Error('Use: presets [court…] | play [court…] | compare <old tree> [court…]');
const rounds = +(process.env.ROUNDS ?? (other ? 8 : 3)), courts = args.length ? args : COURTS;
// The presets differ in sharpness only where the screen has pixels to spare, so they are timed on a doubled one.
const view = other ? { viewport: { width: 1600, height: 900 } } : { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 };
const mod = process.env.PLAYWRIGHT_MODULE ?? 'playwright-core', { chromium } = await import(isAbsolute(mod) ? pathToFileURL(mod).href : mod), { createServer } = await import('vite');
const servers = [], browser = await chromium.launch({ channel: process.env.CHROME, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] }), problems = [];

async function open(root) {
  const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'error', cacheDir: join(os.tmpdir(), 'time-courts-' + servers.length + '-' + process.pid), server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen(); servers.push(server);
  const page = await (await browser.newContext({ ...view, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(90_000); page.on('pageerror', e => problems.push(String(e)));
  await page.route('**/src/main.ts*', async route => { const answer = await route.fetch(), body = (await answer.text()).replace('new Game(canvas, renderer).start()', '(globalThis.__game = new Game(canvas, renderer)).start()'); await route.fulfill({ response: answer, body }); });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/badminton/`); await page.waitForFunction(() => globalThis.__game && globalThis.__dev); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
  return page;
}
const enter = async (page, court) => {
  await page.evaluate(court => {
    const seat = (n, side, characterId, inputSource) => ({ id: 's' + n, teamId: side === 'near' ? 'A' : 'B', side, characterId, displayName: characterId, inputSource });
    __dev.forceRun(true); __dev.setRoster({ seats: [seat(1, 'near', 'kai', 'keyboard'), seat(2, 'far', 'mai', 'bot')], localControllerSeatId: 's1', viewerSeatId: 's1' }); __dev.startRoster();
    if (!__game.openCourt(court)) throw new Error('No court ' + court); __game.courtScene.switchTo(court); __game.applyGraphics();
  }, court);
  await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500); await cost(page, false);
};
/** What one frame costs. The game's own loop stands still meanwhile. */
const cost = (page, stream) => page.evaluate(stream => {
  const g = __game, gl = g.renderer.getContext(), px = new Uint8Array(4), t = [], wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let i = 0; i < 10; i++) { g.render(1, 1 / 60); wait(); }
  if (stream) for (let k = 0; k < 4; k++) { const a = performance.now(); for (let i = 0; i < 30; i++) g.render(1, 1 / 60); wait(); t.push((performance.now() - a) / 30); }
  else for (let i = 0; i < 40; i++) { const a = performance.now(); g.render(1, 1 / 60); wait(); t.push(performance.now() - a); }
  return t;
}, stream);
/** Gaps between the frames the game draws by itself, at its own limit of 60 a second. */
const pace = (page, ms = 2000) => page.evaluate(ms => new Promise(done => {
  const g = __game, was = g.render, gaps = []; let last = 0; g.render = (...a) => { const now = performance.now(); if (last) gaps.push(now - last); last = now; return was.apply(g, a); };
  setTimeout(() => { delete g.render; if (g.render !== was) g.render = was; done(gaps); }, ms);
}), ms);
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)], f = (a, ...ps) => ps.map(p => q(a, p).toFixed(2)).join('/');

const pages = other ? [await open(other), await open(here)] : [await open(process.env.ROOT ?? here)];
const card = await pages[0].evaluate(() => { const gl = __game.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; });
console.log(`${card} | ${os.cpus()[0].model.trim()} | ${os.version()} | Chrome ${browser.version()} | ${view.viewport.width}x${view.viewport.height}, pixel ratio ${view.deviceScaleFactor ?? 1}`);
if (other) {
  console.log('court, mode | old q1/median/q3 | new q1/median/q3 | new - old, median of rounds (q1, q3)');
  for (const court of courts) {
    for (const page of pages) await enter(page, court);
    for (const stream of [false, true]) {
      const t = [[], []], d = [];
      for (let r = 0; r < rounds; r++) { const m = []; for (const k of r % 2 ? [1, 0] : [0, 1]) { const b = await cost(pages[k], stream); t[k].push(...b); m[k] = q(b, .5); } d.push(m[1] - m[0]); }
      console.log(`${court} ${stream ? 'stream' : 'frame'}`.padEnd(27), '|', f(t[0], .25, .5, .75), '|', f(t[1], .25, .5, .75), '|', `${q(d, .5).toFixed(2)} (${q(d, .25).toFixed(2)}, ${q(d, .75).toFixed(2)})`);
    }
  }
} else if (mode === 'play') {
  console.log('court | frames a second | gap median/p95/p99 | gaps over 25 ms | longest gaps and when, seconds from the start');
  for (const court of courts) {
    await enter(pages[0], court); await pages[0].evaluate(() => __dev.autoplayer(true));
    const gaps = await pace(pages[0], +(process.env.SECONDS ?? 10) * 1000), total = gaps.reduce((a, b) => a + b, 0); let at = 0;
    const long = gaps.map(g => [g, (at += g) / 1000]).filter(([g]) => g > 25).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([g, t]) => `${g.toFixed(0)} ms at ${t.toFixed(1)}`);
    console.log(court.padEnd(19), '|', (1000 * gaps.length / total).toFixed(1), '|', f(gaps, .5, .95, .99), '|', `${gaps.filter(x => x > 25).length}/${gaps.length}`, '|', long.join(', '));
    await pages[0].evaluate(() => __dev.autoplayer(false));
  }
} else {
  console.log('court | preset | size drawn | draw calls, triangles | frame median/p95 | stream median | real loop: frames a second, p95 gap, gaps over 25 ms');
  for (const court of courts) {
    await enter(pages[0], court);
    for (const preset of PRESETS) {
      // The page's own copy of the settings, as the profile's choice would set it.
      const about = await pages[0].evaluate(async preset => { const { config } = await import('/badminton/src/game/GameConfig.ts'); config.graphics.preset = preset; __game.applyGraphics(); await new Promise(r => setTimeout(r, 300)); const c = __game.renderer.domElement, i = __dev.renderInfo(); return [`${c.width}x${c.height}`, `${i.calls}, ${i.triangles}`]; }, preset);
      const frame = [], stream = []; for (let r = 0; r < rounds; r++) { frame.push(...await cost(pages[0], false)); stream.push(...await cost(pages[0], true)); }
      const gaps = await pace(pages[0]), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      console.log(court.padEnd(19), '|', preset.padEnd(6), '|', about.join(' | '), '|', f(frame, .5, .95), '|', f(stream, .5), '|', `${(1000 / mean).toFixed(1)}, ${q(gaps, .95).toFixed(1)}, ${gaps.filter(x => x > 25).length}/${gaps.length}`);
    }
  }
}
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
await browser.close(); await Promise.all(servers.map(s => s.close()));

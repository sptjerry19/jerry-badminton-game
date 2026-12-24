// Máy chủ tĩnh tự viết (tắt, làm đứt, treo từng tệp được) và Chrome có hồ sơ riêng để đóng rồi mở lại thật.
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
export const builds = path.resolve(process.env.BUILDS);
export const out = name => fileURLToPath(new URL(name, import.meta.url));
export const sha = data => createHash('sha256').update(data).digest('base64');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webp: 'image/webp',
  svg: 'image/svg+xml', glb: 'model/gltf-binary', json: 'application/json', webmanifest: 'application/manifest+json' };

export async function serve() {
  const s = { release: 'A', fault: () => null, log: [], port: 0 };
  let server;
  s.start = () => new Promise(resolve => {
    server = http.createServer(async (req, res) => {
      const name = new URL(req.url, 'http://x').pathname.replace(/^\/badminton(?=\/)/, ''), fault = s.fault(name);
      s.log.push(`${s.release} ${fault ?? 'ok'} ${name}`);
      if (fault === 'stall') return;
      if (fault === 'slow') await new Promise(f => setTimeout(f, 1500));
      try {
        const data = await readFile(path.join(builds, s.release, name === '/' ? 'index.html' : name));
        res.writeHead(200, { 'content-type': types[name === '/' ? 'html' : name.split('.').pop()], 'content-length': data.length, 'cache-control': 'max-age=0' });
        // "drop": gửi nửa tệp rồi cắt kết nối.
        if (fault === 'drop') { res.write(data.subarray(0, data.length >> 1)); setTimeout(() => res.destroy(), 100); } else res.end(data);
      } catch { res.writeHead(404); res.end(); }
    }).listen(s.port, '127.0.0.1', () => { s.port = server.address().port; resolve(); });
  });
  s.stop = () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  await s.start();
  s.url = `http://127.0.0.1:${s.port}/badminton/`;
  return s;
}

export async function run(name, body) {
  const s = await serve(), dir = await mkdtemp(path.join(tmpdir(), 'c03-')), checks = [], errors = [];
  let context;
  const t = {
    s, checks,
    check(label, pass, observed) { checks.push({ label, pass: Boolean(pass), observed }); console.log(pass ? 'ĐẠT ' : 'HỎNG', label, JSON.stringify(observed)?.slice(0, 300) ?? ''); },
    async launch() {
      context = await chromium.launchPersistentContext(dir, { channel: 'chrome', args: (process.env.CHROME_ARGS ?? '--use-angle=d3d11 --enable-gpu').split(' '), viewport: { width: 1280, height: 720 } });
      t.version = context.browser()?.version();
      return context;
    },
    async open(url = s.url) {
      const p = await context.newPage();
      p.on('pageerror', e => errors.push(e.message));
      await p.goto(url); await p.waitForFunction(() => window.__qa, null, { timeout: 20000 });
      return p;
    },
    close: () => context.close(),
    shot: (p, file) => p.screenshot({ path: out(file) }),
  };
  try { await t.launch(); await body(t); }
  catch (e) { t.check('kịch bản chạy hết', false, e.stack); }
  finally { await context?.close().catch(() => {}); await s.stop().catch(() => {}); await rm(dir, { recursive: true, force: true }); }
  const { writeFile } = await import('node:fs/promises');
  await writeFile(out(`${name}.json`), JSON.stringify({ chrome: t.version, checks, pageErrors: errors }, null, 1) + '\n');
  process.exitCode = checks.every(c => c.pass) ? 0 : 1;
}
export const says = (p, text, timeout = 30000) => p.waitForFunction(x => [...document.querySelectorAll('body>[role=status]')].some(e => !e.hidden && e.textContent.includes(x)), text, { timeout });
export const ready = p => p.waitForFunction(() => window.__qa.game.roster.stage === 'ready', null, { timeout: 30000 });
export const state = p => p.evaluate(() => { const g = window.__qa.game; return { release: window.__qa.release, view: g.view, stage: g.roster.stage, court: g.courtScene.id, picks: g.roster.picks, score: { ...g.flow.rules.score }, flow: g.flow.state }; });
export async function pickCourt(p, id) {
  if ((await p.textContent('.jb-court')).replace('Chọn map', '').toLowerCase().replaceAll(' ', '-') === id) return;
  await p.click('.jb-court'); await p.click(`.jb-home dialog .jb-court-picker input[value="${id}"]`, { force: true });
}
export async function play(p, bot) {
  if (!await p.isVisible('.jb-match')) await p.click('.jb-play-entry');
  if (bot) await p.selectOption('select[aria-label="Đối thủ máy"]', bot);
  await p.click('.jb-match .jb-primary');
  await p.waitForFunction(() => window.__qa.game.view !== 'main');
  // Nhân vật phải tải thêm thì game chờ người chơi bấm "Vào sân".
  await p.waitForFunction(() => window.__qa.game.view !== 'modelLoad' || window.__qa.game.roster.stage !== 'loading', null, { timeout: 30000 });
  const s = await state(p);
  if (s.view === 'modelLoad' && s.stage === 'ready') await p.click('.jb-character-load button:has-text("Vào sân")');
}
/** Nhả khóa chuột rồi về sảnh. */
export async function menu(p) { await p.evaluate(() => { document.exitPointerLock(); window.__qa.game.show('main'); }); await p.waitForFunction(() => !document.pointerLockElement); }
/** Bước mô phỏng nhanh bằng chính Game.step, hai bên do máy đánh, tới khi điều kiện đúng. */
export const simulate = (p, points) => p.evaluate(points => {
  const g = window.__qa.game; g.autopilot = true; g.show('play');
  const total = () => g.flow.rules.score.near + g.flow.rules.score.far;
  const goal = total() + points;
  for (let i = 0; i < 400000 && total() < goal && g.view === 'play'; i++) g.step(1 / 120);
  return { ...g.flow.rules.score };
}, points);
export const hashes = (p, paths) => p.evaluate(async paths => Object.fromEntries(await Promise.all(paths.map(async path => {
  const d = await crypto.subtle.digest('SHA-256', await (await fetch(path)).arrayBuffer());
  return [path, btoa(String.fromCharCode(...new Uint8Array(d)))];
}))), paths);
export async function released(release) {
  const text = await readFile(path.join(builds, release, 'sw.js'), 'utf8');
  return { version: /VERSION = "(.+)"/.exec(text)[1], assets: Object.fromEntries(Object.entries(JSON.parse(/ASSETS = ({[^}]+})/.exec(text)[1])).map(([k, v]) => [k, v.slice(7)])) };
}
export const caches_ = p => p.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async k => [k, (await (await caches.open(k)).keys()).length]))));

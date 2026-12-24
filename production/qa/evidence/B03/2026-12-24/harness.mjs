// Chạy từ gốc repo. PLAYWRIGHT_CORE: index.mjs của playwright-core; ROOT: cây mã cần đo (mặc định repo này).
// CHANNEL, CHROME_ARGS: đổi trình duyệt và bộ vẽ; trên Linux dùng CHROME_ARGS='--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist'.
// Dựa trên harness của A06, thêm cảm ứng giả lập, chặn mạng và bộ đếm phiên trận.
import { fileURLToPath } from 'node:url';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const { createServer } = await import(pathToFileURL(path.resolve('node_modules/vite/dist/node/index.js')).href);
export const out = name => fileURLToPath(new URL(name, import.meta.url));
export const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 12);
// Chỉ quan sát: phơi Game ra window và đếm trận tạo ra, không đổi hành vi.
const probe = { name: 'b03-observer', enforce: 'pre', transform(source, id) {
  const code = source.replaceAll('\r\n', '\n');
  if (!id.split('?')[0].endsWith('/src/game/Game.ts')) return;
  const start = ' start():void{', flow = '  this.show(\'play\');\n  if(mode.kind===\'match\'){';
  if (!code.includes(start) || !code.includes(flow)) throw new Error('Game.ts: không tìm thấy điểm gắn');
  return code.replace(start, start + '(window as any).__qa={game:this,sessions:[],THREE};')
    .replace(flow, '  (window as any).__qa?.sessions.push({kind:mode.kind,court:this.courtScene.id,picks:this.roster.picks,t:performance.now()});\n' + flow);
} };
export async function withGame(run) {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'b03-vite-'));
  const v = await createServer({ root: path.resolve(process.env.ROOT ?? '.'), cacheDir, logLevel: 'error', plugins: [probe],
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
  await v.listen();
  let b;
  try {
    b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome', args: (process.env.CHROME_ARGS ?? '--use-angle=d3d11 --enable-gpu').split(' ') });
    const url = `http://127.0.0.1:${v.httpServer.address().port}/badminton/`;
    const open = async (options, before) => {
      const p = await (await b.newContext(options)).newPage();
      p.errors = []; p.requests = [];
      p.on('pageerror', e => p.errors.push(e.message));
      p.on('console', m => { if (m.type() === 'error') p.errors.push('console: ' + m.text()); });
      p.on('request', r => p.requests.push(new URL(r.url()).pathname));
      if (before) await before(p);
      await p.goto(url);
      await p.waitForFunction(() => window.__dev?.state().ready && window.__qa);
      return p;
    };
    return await run(open, b.version());
  } finally { await b?.close(); await v.close(); await rm(cacheDir, { recursive: true }); }
}
// Trạng thái dùng chung cho mọi ca: phiên, sân, HUD, người chơi, màn đang hiện.
export const world = p => p.evaluate(() => { const g = window.__qa.game, shown = e => !!e && e.getClientRects().length > 0;
  const nodes = []; g.scene.traverse(o => { if (o.userData.characterId) nodes.push(o.userData.characterId); });
  return { view: g.view, sessions: window.__qa.sessions.length, court: g.courtScene.id, courtRoots: g.courtScene.root.children.map(c => c.name),
    mode: { ...g.mode }, score: { ...g.flow.rules.score }, flow: g.flow.state, picks: g.roster.picks, characters: nodes,
    hudInDom: document.querySelectorAll('.jb-hud').length, hudVisible: [...document.querySelectorAll('.jb-hud')].filter(shown).length,
    canvases: document.querySelectorAll('canvas').length, audio: g.audio.ctx?.state ?? null,
    menusVisible: [...document.querySelectorAll('.jb-menu')].filter(shown).map(e => e.className), dialogs: document.querySelectorAll('dialog[open]').length,
    pointerLock: !!document.pointerLockElement, action: g.kai.lungeDive.state, serve: g.figure.near?.serve.state, stamina: g.kai.stamina.value,
    lobby: Object.fromEntries([...document.querySelectorAll('.jb-match select')].map(s => [s.ariaLabel, s.value])),
    name: document.querySelector('.jb-switch button:nth-child(2)').textContent, courtLabel: document.querySelector('.jb-court').textContent.replace('Chọn map', ''), summary: document.querySelector('.jb-match-summary')?.textContent ?? '' }; });
// Sảnh từ 2026-12-23: bảng cấu hình nằm trong hộp thoại Chơi ngay.
export const openPlay = async (p, press = l => l.click()) => { if (!await p.locator('.jb-match').isVisible()) { await press(p.locator('.jb-play-entry')); await p.waitForTimeout(200); } };

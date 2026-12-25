// Chạy từ gốc repo sau `npm run build:server`; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README của G02.
// Khu online với máy chủ trận thật (dist-server) và API Jbam giả. Cảm ứng là giả lập của Chrome, không phải điện thoại thật.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const out = name => ({ path: path.join('production/qa/evidence/T0-hub/2026-12-24', name), type: 'jpeg', quality: 82 });
const API = 5881, MATCH = 5882, dir = await mkdtemp(path.join(tmpdir(), 'hub-')), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;

const now = Date.now() / 1000 | 0, token = ['e30', Buffer.from(JSON.stringify({ sub: 1, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.');
const user = { id: 1, name: 'Nguyễn Ánh', email: 'a@test' };
const api = http((q, r) => {
  const login = q.url === '/api/login', ok = login || q.headers.authorization === 'Bearer ' + token;
  r.writeHead(ok ? 200 : 401, { 'content-type': 'application/json' });
  r.end(JSON.stringify({ success: ok, message: '', data: login ? { access_token: token, user } : q.url.startsWith('/api/me') ? user : [] }));
}).listen(API, '127.0.0.1');
await writeFile(path.join(dir, 'matches.jsonl'), [['near', 1, 11, 7], ['near', 1, 11, 9]].map(([, winner, a, b], n) => JSON.stringify({ result: { v: 1, match: 'cu-' + n, kind: 'quick', points: 11, court: 'sunset-park', end: 'score', winner, gone: null,
  players: [{ id: 1, side: 'near', character: 'kai', score: a, smashKmh: 187 }, { id: 2, side: 'far', character: 'mai', score: b, smashKmh: 140 }], longestRally: 9, seconds: 200,
  startedAt: '2026-12-20T10:00:00.000Z', endedAt: '2026-12-20T10:04:00.000Z' }, players: [{ id: 1, name: 'Ánh' }, { id: 2, name: 'Bình' }] })).concat(JSON.stringify({ result: { v: 2, match: 'doi', kind: 'private', points: 11, court: 'sunset-park', end: 'left', won: 'far', winner: null, gone: 2,
  players: [[1, 's1', 'near', 4], [2, 's2', 'near', 4], [3, 's3', 'far', 6], [0, 's4', 'far', 6]].map(([id, seat, side, score]) => ({ id, seat, side, character: 'kai', score, smashKmh: 100, ...(!id && { bot: true }) })), longestRally: 9, seconds: 100,
  startedAt: '2026-12-21T10:00:00.000Z', endedAt: '2026-12-21T10:04:00.000Z' }, players: [{ id: 1, name: 'Ánh' }, { id: 2, name: 'Bình' }, { id: 3, name: 'Chi' }] })).join('\n'));
const env = { ...process.env, PORT: MATCH, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${API}/api`, MATCH_HISTORY_FILE: path.join(dir, 'matches.jsonl'), GAME_DB_FILE: path.join(dir, 'game.db') };
const bad = spawnSync(process.execPath, ['dist-server/main.js'], { env: { ...env, OPERATOR_IDS: '7, x' }, encoding: 'utf8', timeout: 20000 });
check('OPERATOR_IDS sai thì không khởi động, nói rõ biến nào', bad.status === 1 && bad.stderr.includes('OPERATOR_IDS must be whole numbers'), [bad.status, bad.stderr.slice(-300)]);
let server, logs = '', warnings = '';
const boot = async () => {
  logs = ''; server = spawn(process.execPath, ['dist-server/main.js'], { env: { ...env, OPERATOR_IDS: '7, 9' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', d => { logs += d; }); server.stderr.on('data', d => { warnings += d; });
  for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs + warnings); await new Promise(r => setTimeout(r, 100)); }
};
const halt = () => new Promise(done => { server.once('exit', done); server.kill('SIGTERM'); });
await boot();
check('máy chủ mở tệp game và đếm người vận hành', logs.includes('game.db') && logs.includes('"operators":2'), logs);
check('cảnh báo SQLite chỉ một lần', warnings.split('SQLite is an experimental').length === 2 && warnings.trim().split('\n').length === 2, warnings);

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const focused = p => p.evaluate(() => document.activeElement?.textContent.slice(0, 60));
const inside = p => p.evaluate(() => [...document.querySelectorAll('.jb-hub nav button, .jb-hub .jb-online-head button')].filter(b => {
  const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || r.height < 44 || b.scrollWidth > b.clientWidth || top !== b;
}).map(b => b.textContent));
const eight = ['Hồ sơ online', 'Xếp hạng', 'Nhiệm vụ', 'Cửa hàng', 'Câu lạc bộ', 'Kênh chung', 'Giải đấu', 'Vận hành'];
try {
  await withGame(async open => {
    for (const [size, options] of [['1280x720', desktop], ['844x390', phone]]) {
      const p = await open(options), touch = size === '844x390', press = l => touch ? l.tap() : l.click();
      const lobby = p.locator('.jb-hub-open');
      if (process.env.SCRATCH) await p.screenshot({ path: path.join(process.env.SCRATCH, `sanh-${size}.jpg`), type: 'jpeg', quality: 82 });
      // Chưa đăng nhập
      await press(lobby); await p.getByText('Đăng nhập Jbam để xem hồ sơ').waitFor();
      check(`${size}: chưa đăng nhập thì mời đăng nhập, không hiện các mục`, await p.locator('.jb-hub nav').isHidden());
      check(`${size}: mở ra thì tiêu điểm ở tên khu`, await focused(p) === 'Khu online', await focused(p));
      const frames = await p.evaluate(async () => { const { render } = window.__game.renderer.info, from = render.frame; await new Promise(done => setTimeout(done, 500)); return render.frame - from; });
      check(`${size}: sân phía sau khu không được vẽ`, frames === 0, frames);
      const signIn = p.locator('.jb-hub-body').getByRole('button', { name: 'Đăng nhập' });
      // Rời khu qua hồ sơ khách: các ngăn tài khoản và bạn bè phải về lại sảnh.
      await press(signIn); await press(p.getByRole('button', { name: 'Hồ sơ khách trên máy này' })); await p.waitForFunction(() => window.__game.view === 'profiles');
      await press(p.getByRole('button', { name: 'Quay lại' }).filter({ visible: true }).first()); await p.waitForFunction(() => window.__game.view === 'main');
      await press(p.locator('.jb-friends'));
      check(`${size}: rời khu qua hồ sơ khách thì ngăn ở sảnh vẫn mở được`, await p.locator('.jb-home .jb-community-drawer:not([hidden])').waitFor({ timeout: 3000 }).then(() => true, () => false));
      await p.keyboard.press('Escape');
      await press(lobby); await signIn.waitFor();
      await press(signIn);
      const drawer = p.locator('.jb-hub .jb-community-drawer:not([hidden])');
      await drawer.locator('input[type=email]').fill('a@test'); await drawer.locator('input[type=password]').fill('secret-1');
      if (process.env.SCRATCH) await p.screenshot({ path: path.join(process.env.SCRATCH, `dang-nhap-${size}.jpg`), type: 'jpeg', quality: 82 });
      await p.keyboard.press('Enter');
      // Hồ sơ
      await p.getByText('Trận đã đấu').waitFor();
      const text = await p.locator('.jb-hub-section').innerText();
      check(`${size}: đăng nhập xong tự vào hồ sơ, đúng tên và thành tích`, ['Nguyễn Ánh', 'Trận đã đấu\n3', 'Trận thắng\n2', 'Chuỗi thắng\n0', '187 km/h'].every(t => text.includes(t)) && !await drawer.count(), text);
      if (!touch) await p.screenshot(out('ho-so-1280x720.jpg'));
      // Tám mục như khi mọi tính năng đã có; nội dung của bảy mục là giả.
      await p.evaluate(titles => {
        const { hub } = window.__game;
        window.__left = 0;
        hub.sections = [hub.sections[0], ...titles.slice(1).map((title, n) => ({ id: 's' + n, title, load: async () => ({ mount(host, { params, say }) {
          host.textContent = title + JSON.stringify(params); say('Đã mở ' + title); return { dispose() { window.__left++; } }; } }) }))];
        hub.open('me');
      }, eight);
      check(`${size}: tám mục vừa màn hình, đủ lớn để chạm, không cắt chữ`, !(await inside(p)).length, await inside(p));
      if (touch) await p.screenshot(out('tam-muc-844x390.jpg'));
      await p.locator('.jb-hub h1').focus();
      const reached = [];
      for (const title of eight) { await p.keyboard.press('Tab'); reached.push(await focused(p)); await p.keyboard.press('Enter'); await p.waitForFunction(t => document.querySelector('.jb-hub-section')?.ariaLabel === t, title); }
      check(`${size}: Tab và Enter tới được mọi mục, tiêu điểm ở lại nút`, JSON.stringify(reached) === JSON.stringify(eight) && await focused(p) === 'Vận hành', reached);
      check(`${size}: lời báo của mục hiện ở dòng thông báo; mục cũ được dọn`, await p.locator('.jb-hub .jb-online-notice').textContent() === 'Đã mở Vận hành' && await p.evaluate(() => window.__left) === 6);
      // Nút nằm trong nội dung của mục mở mục khác: nút biến mất, tiêu điểm không được rơi ra ngoài khu.
      await p.evaluate(() => { const { hub } = window.__game; hub.sections[2].load = async () => ({ mount(host, { open }) { const go = document.createElement('button'); go.textContent = 'Tới câu lạc bộ'; go.onclick = () => open('s3'); host.append(go); } }); hub.open('s1'); });
      const go = p.getByRole('button', { name: 'Tới câu lạc bộ' }); await go.waitFor(); await go.focus(); await p.keyboard.press('Enter');
      await p.waitForFunction(() => document.querySelector('.jb-hub-section')?.ariaLabel === 'Câu lạc bộ');
      check(`${size}: mục tự mở mục khác thì tiêu điểm về tên khu`, await focused(p) === 'Khu online', await focused(p));
      // Trả lời đến muộn của mục đã rời không được chen vào.
      await p.route('**/badminton/api/me', async r => { await new Promise(done => setTimeout(done, 700)); await r.continue(); });
      await press(p.locator('.jb-hub nav button').first()); await press(p.locator('.jb-hub nav button').nth(1)); await p.waitForTimeout(1100);
      check(`${size}: đổi mục khi mục trước còn tải thì mục sau được giữ`, (await p.locator('.jb-hub-section').innerText()).startsWith('Xếp hạng'));
      await p.unroute('**/badminton/api/me');
      // Máy chủ ngừng rồi chạy lại
      await halt(); await press(p.locator('.jb-hub nav button').first());
      const again = p.locator('.jb-hub-body').getByRole('button', { name: 'Thử lại' }); await again.waitFor();
      check(`${size}: máy chủ ngừng thì nói rõ`, (await p.locator('.jb-hub-body').innerText()).includes('Không kết nối được máy chủ'));
      await p.screenshot(out(`mat-may-chu-${size}.jpg`));
      await press(again); await again.waitFor();
      await boot(); await press(again); await p.getByText('Trận đã đấu').waitFor();
      check(`${size}: chạy lại thì Thử lại vào được`, true);
      await p.keyboard.press('Escape');
      check(`${size}: Escape về sảnh, tiêu điểm ở nút đã mở`, await p.evaluate(() => window.__game.view === 'main' && document.activeElement?.classList.contains('jb-hub-open') && !document.querySelector('.jb-hub')));
      // Lịch sử đấu có cả dòng đơn cũ và dòng đôi
      await p.evaluate(() => window.__game.online.open()); await press(p.getByRole('button', { name: 'Lịch sử đấu' }));
      await p.locator('.jb-online-history li').nth(2).waitFor(); const rows = await p.locator('.jb-online-history li').allInnerTexts();
      check(`${size}: lịch sử đơn và đôi đúng tên và lý do`, ['Chi và Máy', 'Cùng Bình', 'Đồng đội rời trận', '4 – 6'].every(t => rows[0].includes(t)) && rows[1].includes('Bình') && !rows[1].includes('Cùng'), rows);
      if (process.env.SCRATCH) await p.screenshot({ path: path.join(process.env.SCRATCH, `lich-su-${size}.jpg`), type: 'jpeg', quality: 82 });
      await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForFunction(() => window.__game.view === 'main');
      // Chặng ở sảnh vẫn mở được ngăn bạn bè như trước.
      await press(p.locator('.jb-friends')); await p.locator('.jb-home .jb-community-drawer:not([hidden])').waitFor();
      // Đăng xuất khi đang ở trong khu
      await p.keyboard.press('Escape'); await press(lobby); await p.getByText('Trận đã đấu').waitFor();
      // 1280: tiêu điểm ở nút mục (thanh mục bị ẩn). 844: ở trong nội dung (nội dung bị thay).
      if (touch) await p.evaluate(() => { const own = document.querySelector('.jb-hub-section'); own.tabIndex = -1; own.focus(); }); else await p.locator('.jb-hub nav button').first().focus();
      await p.evaluate(() => window.__game.social.session.logout()); await p.getByText('Đăng nhập Jbam để xem hồ sơ').waitFor();
      check(`${size}: đăng xuất thì hồ sơ biến mất`, !await p.locator('.jb-hub-section').count());
      check(`${size}: đăng xuất khi tiêu điểm ở trong khu thì tiêu điểm về tên khu`, await focused(p) === 'Khu online', await focused(p));
      await p.keyboard.press('Escape');
      check(`${size}: sau đó Escape vẫn về sảnh`, await p.evaluate(() => window.__game.view) === 'main');
      const noise = p.errors.filter(e => !e.startsWith('500 /badminton/api/me') && !e.includes('/api/')); check(`${size}: không lỗi trang`, !noise.length, noise);
      await p.context().close();
    }
  });
} finally { await halt(); api.close(); await rm(dir, { recursive: true }); }
console.log(JSON.stringify(report, null, 1));
if (wrong.length) { console.log('HỎNG:', wrong); process.exitCode = 1; }

// Chạy từ gốc repo; PLAYWRIGHT_CORE, CHROME_ARGS, PORT và SERVER_DIR như README.
// Hai, ba trang Chrome, máy chủ trận thật (bản build) với cơ sở dữ liệu thật trong thư mục tạm, API Jbam giả.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const HERE = 'production/qa/evidence/F06/2026-12-25', SERVER = path.resolve(process.env.SERVER_DIR || 'dist-server', 'main.js');
const API = Number(process.env.PORT) + 100, MATCH = API + 1, dir = await mkdtemp(path.join(tmpdir(), 'f06-')), db = path.join(dir, 'game.db'), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); console.log(ok ? 'đạt ' : 'HỎNG', name, ok ? '' : JSON.stringify(seen)); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;
// 1 Ánh, 2 Bình: người chơi; 3 Chi: vận hành.
const NAMES = ['Ánh', 'Bình', 'Chi'], now = Date.now() / 1000 | 0;
const token = sub => ['e30', Buffer.from(JSON.stringify({ sub, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.');
const users = Object.fromEntries(NAMES.map((name, n) => [token(n + 1), { id: n + 1, name, email: `u${n + 1}@test` }]));
const api = http((q, r) => {
  const user = users[q.headers.authorization?.slice(7)], me = q.url.startsWith('/api/me');
  r.writeHead(user ? 200 : 401, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: Boolean(user), message: '', data: me ? user : [] }));
}).listen(API, '127.0.0.1');
let server, logs = '';
const start = async () => {
  logs = '';
  const child = server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SERVER], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', RANKED: 'on', OPERATOR_IDS: '3', JBAM_API_URL: `http://127.0.0.1:${API}/api`, GAME_DB_FILE: db, MATCH_HISTORY_FILE: path.join(dir, 'matches.jsonl') }, stdio: ['ignore', 'pipe', 'inherit'] });
  child.stdout.on('data', d => { logs += d; });
  for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
};
const stop = () => new Promise(done => { if (!server || server.exitCode !== null) return done(); server.once('exit', done); server.kill('SIGTERM'); });
/** Đọc hoặc ghi thẳng vào cơ sở dữ liệu. */
const sql = (text, ...values) => { const d = new DatabaseSync(db); try { return d.prepare(text).all(...values).map(row => ({ ...row })); } finally { d.close(); } };
// Lập bảng rồi đặt sẵn dữ liệu thử: hai người đã phân hạng, một trận xếp hạng, vài mẫu số liệu.
await start(); await stop();
const at = Date.now() - 60_000;
NAMES.forEach((name, n) => sql('INSERT INTO members (id, name) VALUES (?, ?)', n + 1, name));
sql('INSERT INTO matches (id, ended_at) VALUES (?, ?)', 'tran-thu', at);
for (const [id, rating, change] of [[1, 1516, 16], [2, 1484, -16]]) {
  sql("INSERT INTO ratings (season, format, account, rating, played, reached) VALUES (1, 'singles', ?, ?, 6, ?)", id, rating, at);
  sql("INSERT INTO rating_changes (match, account, season, format, before, change, after, won, reason, at) VALUES ('tran-thu', ?, 1, 'singles', 1500, ?, ?, ?, 'score', ?)", id, change, rating, Number(change > 0), at);
}
for (const [kind, id, value, detail] of [['abandoned', 'bo-1', null, 'quick'], ['abandoned', 'bo-2', null, 'ranked'], ['suspicious', 'tran-thu', null, '5 trận thắng liền trước cùng đối thủ'], ['wait', 'c1', 10, null], ['wait', 'c2', 20, null], ['wait', 'c3', 30, null]])
  sql('INSERT INTO metrics (kind, id, season, at, value, detail) VALUES (?, ?, 1, ?, ?, ?)', kind, id, at, value, detail);
await start();

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const shot = (p, name) => p.screenshot({ path: path.join(HERE, name + '.jpg'), type: 'jpeg', quality: 82 });
const until = (p, fn, arg, timeout = 45000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const press = (p, target) => p.touch ? target.tap() : target.click();
const nav = (p, name) => p.locator('.jb-hub nav').getByRole('button', { name });
const main = p => p.locator('.jb-hub-body').innerText();
const said = (p, text) => p.locator('.jb-hub .jb-online-notice').getByText(text).waitFor();
// Nút, ô chọn: không tràn ngang, cao từ 43 px, chữ không bị cắt.
const small = p => p.evaluate(() => [...document.querySelectorAll('.jb-hub button, .jb-hub select, .jb-hub input, .jb-hub summary')].filter(b => b.offsetParent).filter(b => { const r = b.getBoundingClientRect(); return r.height < 43 || r.left < 0 || r.right > innerWidth || b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 2; }).map(b => b.textContent || b.ariaLabel));
const wide = p => p.evaluate(() => { const m = document.querySelector('.jb-hub-main'); return m.scrollWidth > m.clientWidth + 1; });

try {
  await withGame(async (open, version) => {
    report.chrome = version;
    const member = async (options, who) => {
      const p = await open(options); p.setDefaultTimeout(45000); p.touch = Boolean(options.hasTouch);
      await p.evaluate(([t, u]) => { localStorage.setItem('bm_token', t); localStorage.setItem('bm_user', JSON.stringify(u)); }, [token(who), users[token(who)]]);
      await p.reload(); await until(p, () => window.__dev?.state().ready && window.__game?.social.session.user, null, 60000);
      p.errors.length = 0;
      return p;
    };
    const a = await member(desktop, 1), b = await member(phone, 2);

    // --- một trận online thật, tìm bằng đấu nhanh: mỗi người chờ vài giây thành một mẫu chờ, thêm vào 10, 20, 30 đặt sẵn ---
    // --- cũng trận đó: mỗi máy gửi một mẫu khung hình khi trận xong ---
    for (const p of [a, b]) await p.evaluate(() => window.__game.online.quick({ format: 'singles', ranked: false }));
    for (const p of [a, b]) await until(p, () => window.__game.online.session.state.status === 'offered');
    for (const p of [a, b]) await p.evaluate(() => window.__game.online.session.accept());
    for (const p of [a, b]) await until(p, () => window.__game.online.match && window.__game.online.session.client?.latest, null, 60000);
    await a.waitForTimeout(14000);
    await b.evaluate(() => window.__game.online.leave());
    await a.waitForTimeout(1500);
    const frames = sql("SELECT id, value, detail FROM metrics WHERE kind = 'fps'");
    check('trận online xong: máy còn lại gửi đúng một mẫu khung hình; người tự rời không gửi', frames.length === 1 && frames[0].id.endsWith(':1') && frames[0].value > 1 && frames[0].detail === 'desktop', frames);
    report['mẫu khung hình'] = frames;
    for (const p of [a, b]) { await p.evaluate(() => { window.__game.online.leave(); window.__game.online.menu.el.querySelector('.jb-online-back')?.click(); }); await p.reload(); await until(p, () => window.__dev?.state().ready && window.__game?.social.session.user, null, 60000); p.errors.length = 0; }

    // --- người chơi thường không có mục Vận hành ---
    await press(a, a.locator('.jb-hub-open')); await nav(a, 'Hồ sơ online').waitFor(); await a.waitForTimeout(800);
    check('người chơi thường: không có mục "Vận hành"', !await nav(a, 'Vận hành').isVisible());

    for (const [options, size] of [[desktop, '1280x720'], [phone, '844x390']]) {
      const p = await member(options, 3);
      await press(p, p.locator('.jb-hub-open')); await press(p, nav(p, 'Vận hành'));
      await p.locator('.jb-hub-body>.jb-hub-section[aria-label="Vận hành"]').waitFor();
      await p.getByRole('heading', { name: 'Đấu xếp hạng' }).waitFor();
      await shot(p, 'van-hanh-' + size);
      check(size + ': nút đủ lớn, không tràn ngang', !(await small(p)).length && !await wide(p), await small(p));

      if (!p.touch) {
        // Đóng và mở xếp hạng bằng phím; Escape chỉ đóng câu hỏi.
        const close = p.getByRole('button', { name: 'Tạm đóng', exact: true });
        await close.focus(); await p.keyboard.press('Enter'); await p.getByRole('alertdialog').waitFor();
        check('hỏi lại: tiêu điểm ở "Hủy"', await p.evaluate(() => document.activeElement.textContent) === 'Hủy');
        await p.keyboard.press('Escape');
        check('Escape: đóng câu hỏi, tiêu điểm về nút, khu online còn mở', !await p.getByRole('alertdialog').count() && await p.locator('.jb-hub').isVisible() && await p.evaluate(() => document.activeElement.textContent) === 'Tạm đóng');
        await p.keyboard.press('Enter'); await p.getByRole('alertdialog').getByRole('button', { name: 'Tạm đóng' }).click(); await said(p, 'Đã tạm đóng');
        await p.getByRole('button', { name: 'Mở lại' }).click(); await p.getByRole('alertdialog').getByRole('button', { name: 'Mở', exact: true }).click(); await said(p, 'Đã mở');
        // Chốt mùa.
        await p.getByLabel('Tên mùa mới').fill('Mùa 2'); await p.keyboard.press('Enter'); await p.getByRole('alertdialog').waitFor();
        const ask = await p.getByRole('alertdialog').innerText();
        check('câu hỏi chốt mùa: ghi lại và chuyển cho Jbam, không nói đã vào ví', ask.includes('chuyển cho Jbam') && !ask.includes('vào ví'), ask);
        await shot(p, 'chot-mua-hoi-' + size);
        await p.getByRole('alertdialog').getByRole('button', { name: 'Chốt mùa' }).click(); await said(p, 'Đã chốt');
      } else {
        await p.getByLabel('Tên mùa mới').fill('Mùa 3'); await p.getByRole('button', { name: 'Chốt mùa…' }).tap(); await p.getByRole('alertdialog').waitFor();
        await shot(p, 'chot-mua-hoi-' + size);
        check(size + ' câu hỏi: nút đủ lớn, không tràn ngang', !(await small(p)).length && !await wide(p), await small(p));
        await p.getByRole('alertdialog').getByRole('button', { name: 'Hủy' }).tap();
        check('Hủy: không chốt', sql("SELECT count(*) AS n FROM seasons")[0].n === 2);
      }
      const text = await main(p);
      check(size + ': thấy số quà đang chờ vì đang tắt gửi', /2 phần quà và thư đang chờ, chưa chuyển cho Jbam/.test(text), text);
      await p.getByText('đang chờ, chưa chuyển').scrollIntoViewIfNeeded(); await shot(p, 'mua-giai-' + size);
      await p.getByLabel('Khoảng thời gian').selectOption(''); const waits = sql("SELECT value FROM metrics WHERE kind = 'wait' ORDER BY value").map(r => r.value);
      check(size + ': hai mẫu chờ thật được ghi, trung vị trên màn đúng với cơ sở dữ liệu', waits.length === 5 && waits[1] < 10, waits);
      await p.getByText(`Trung vị ${waits[2]} giây`).waitFor();
      await p.getByRole('heading', { name: 'Số liệu' }).evaluate(h => h.scrollIntoView());
      if (!p.touch) await shot(p, 'so-lieu-' + size);
      await press(p, p.getByRole('button', { name: 'Mở danh sách báo cáo' }));
      await p.locator('.jb-hub-body>.jb-hub-section[aria-label="Báo cáo"]').waitFor();
      check(size + ': mở được danh sách báo cáo', true);
      check(size + ': không lỗi trang', !p.errors.length, p.errors);
    }
  });
} catch (error) { wrong.push(String(error)); report['dừng giữa chừng'] = String(error.stack).slice(0, 900); }
finally { await stop(); api.close(); await rm(dir, { recursive: true }); }
await writeFile(path.join(HERE, 'f06.json'), JSON.stringify(report, null, 1) + '\n');
if (wrong.length) { console.log('HỎNG:', wrong); process.exitCode = 1; }

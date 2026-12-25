// Chạy từ gốc repo sau `npm run build:server`; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README.
// Máy chủ trận thật (SERVER_DIR, mặc định dist-server), API Jbam giả, dữ liệu gieo sẵn. Cảm ứng là giả lập của Chrome.
import { spawn } from 'node:child_process';
import { appendFile, mkdtemp, rm } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const HERE = 'production/qa/evidence/F03/2026-12-24', out = name => ({ path: path.join(HERE, name), type: 'jpeg', quality: 82 });
const API = 5901, MATCH = 5902, dir = await mkdtemp(path.join(tmpdir(), 'f03-')), file = path.join(dir, 'game.db'), lines = path.join(dir, 'matches.jsonl'), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;

// Jbam giả: Kai là 1, A là 2. Bạn bè đổi được trong lúc chạy.
const now = Date.now() / 1000 | 0, sign = id => ['e30', Buffer.from(JSON.stringify({ sub: id, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.');
const NAMES = { 1: 'Kai', 2: 'Nguyễn Hoàng Ánh', 3: 'Bình', 4: 'Chi' }, nameOf = id => NAMES[id] ?? 'Người chơi thử ' + id;
const people = Object.fromEntries([1, 2].map(id => [sign(id), { id, name: nameOf(id), email: id + '@test', member: { avatar: `/api/anh/${id}.svg` } }]));
const jbam = { friends: [], down: false };
const api = http(async (q, r) => {
  let text = ''; for await (const part of q) text += part;
  const picture = /^\/api\/anh\/(\d+)/.exec(q.url);
  if (picture) { r.writeHead(200, { 'content-type': 'image/svg+xml' }); return r.end(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="hsl(${picture[1] * 77} 70% 45%)"/><circle cx="40" cy="32" r="15" fill="#fff"/><path d="M12 80a28 26 0 0 1 56 0" fill="#fff"/></svg>`); }
  const login = q.url === '/api/login', token = login ? sign(parseInt(JSON.parse(text).email)) : (q.headers.authorization ?? '').slice(7), user = people[token], friends = q.url.includes('/people/friends');
  const send = (status, data) => { r.writeHead(status, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: status < 400, message: '', data })); };
  if (!user) return send(401, null);
  if (friends && jbam.down) return send(500, null);
  send(200, login ? { access_token: token, user } : friends ? { data: jbam.friends.map(id => ({ id, name: nameOf(id), avatar: null })), has_more: false } : q.url === '/api/me/game-progress' ? { version: 0, data: null } : q.url.startsWith('/api/me') ? user : []);
}).listen(API, '127.0.0.1');
let server;
const boot = async (extra = {}) => {
  let logs = '';
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(process.env.SERVER_DIR ?? 'dist-server', 'main.js')], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${API}/api`, GAME_DB_FILE: file, MATCH_HISTORY_FILE: lines, SERVER_NAME: 'X', ...extra }, stdio: ['ignore', 'pipe', 'inherit'] });
  server.stdout.on('data', d => { logs += d; });
  for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
};
const halt = () => new Promise(done => { server.once('exit', done); server.kill('SIGTERM'); });
const sql = (text, ...values) => { const db = new DatabaseSync(file); try { return db.prepare(text).all(...values).map(row => ({ ...row })); } finally { db.close(); } };

// Gieo: 25 người có điểm đơn mùa 2, vị trí 10 và 11 bằng điểm, Kai cuối; mùa 1 đã xong; rồi bốn trận đôi và ba trận rank thật đi qua sổ của máy chủ.
await boot(); await halt();
const T = Date.now();
for (let id = 1; id <= 25; id++) sql('INSERT INTO members (id, name) VALUES (?, ?) ON CONFLICT DO NOTHING', id, nameOf(id));
sql("UPDATE seasons SET state = 'closed', ends = ?", T); sql("INSERT INTO seasons (label, starts, state) VALUES ('Mùa 2', ?, 'open')", T);
const rating = (season, format, id, value, reached, played = 6) => sql('INSERT INTO ratings (season, format, account, rating, played, reached) VALUES (?, ?, ?, ?, ?, ?)', season, format, id, value, played, reached);
for (let place = 1; place <= 25; place++) rating(2, 'singles', place === 25 ? 1 : place < 3 ? 4 - place : place + 1, 2110 - (place === 11 ? 10 : place) * 25, T - 1000 + place);
rating(1, 'singles', 2, 1700, 1); rating(1, 'singles', 3, 1650, 2); rating(2, 'doubles', 4, 1800, 3); rating(2, 'doubles', 3, 1700, 4);
sql("INSERT INTO ledger (account, source, coins, xp, at) VALUES (2, 'test:xp', 0, 3600, 0)");
const seat = (id, n, side, score, smashKmh) => ({ id, seat: 's' + n, side, character: 'kai', score, smashKmh });
const play = (id, minute, change) => { const at = new Date(T + minute * 1000).toISOString(); return JSON.stringify({ result: { v: 2, match: id, points: 21, court: 'jerry-outdoor', end: 'score', gone: null, winner: null, longestRally: 14, seconds: 420, startedAt: at, endedAt: at, ...change }, players: change.players.map(p => ({ id: p.id, name: nameOf(p.id) })) }) + '\n'; };
const four = won => [seat(2, 1, 'near', won === 'near' ? 21 : 15, 170), seat(3, 2, 'near', won === 'near' ? 21 : 15, 215), seat(4, 3, 'far', won === 'far' ? 21 : 15, 230), seat(5, 4, 'far', won === 'far' ? 21 : 15, 0)];
await appendFile(lines, ['near', 'near', 'far', 'near'].map((won, n) => play('doi-' + n, n + 1, { kind: 'quick', won, players: four(won) })).join('')
  + [1, 2, 3].map(n => play('rank-doi-' + n, n + 10, { kind: 'ranked', won: 'near', players: [seat(1, 1, 'near', 21, 150), seat(6, 2, 'near', 21, 0), seat(7, 3, 'far', 9, 0), seat(8, 4, 'far', 9, 0)] })).join(''));
await boot();
check('ba trận rank đi qua sổ: mỗi người một dòng mỗi trận', sql('SELECT count(*) AS n FROM rating_changes')[0].n === 12);
const secret = sql("SELECT rating FROM ratings WHERE season = 2 AND format = 'doubles' AND account = 1")[0];

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const signIn = async (p, press, id) => {
  await press(p.locator('.jb-hub-open')); await press(p.locator('.jb-hub-body').getByRole('button', { name: 'Đăng nhập' }));
  const drawer = p.locator('.jb-hub .jb-community-drawer:not([hidden])');
  await drawer.locator('input[type=email]').fill(id + '@test'); await drawer.locator('input[type=password]').fill('secret-1');
  await p.keyboard.press('Enter'); await p.getByText('Ai xem được hồ sơ của bạn?').waitFor();
};
const rows = p => p.locator('.jb-rank-list li').evaluateAll(list => list.map(li => [li.querySelector('b').textContent, li.querySelector('button').textContent, li.querySelector('.jb-rank-value').textContent].join('|')));
const own = p => p.locator('.jb-rank-own').innerText(), settled = p => p.waitForFunction(() => { const l = document.querySelector('.jb-rank-list'); return l && !l.ariaBusy; });
const section = p => p.locator('.jb-hub-section').innerText();
const ranking = async (p, press) => { await press(p.locator('.jb-hub nav').getByRole('button', { name: 'Xếp hạng' })); await p.locator('.jb-rank-filters').waitFor(); await settled(p); };
const small = p => p.evaluate(() => [...document.querySelectorAll('.jb-hub button, .jb-hub select')].filter(b => b.offsetParent).filter(b => { const r = b.getBoundingClientRect(); return r.height < 43.5 || r.left < 0 || r.right > innerWidth || b.tagName === 'BUTTON' && !b.classList.contains('jb-rank-name') && b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent));
const focused = p => p.evaluate(() => { const a = document.activeElement; return a.closest('.jb-hub') ? a.closest('.jb-rank-own') ? 'Vị trí của bạn' : a.textContent : 'ngoài khu online'; });
const wide = p => p.evaluate(() => { const m = document.querySelector('.jb-hub-main'); return m.scrollWidth > m.clientWidth + 1; });
try {
  await withGame(async open => {
    const pc = await open(desktop), ph = await open(phone), click = l => l.click(), tap = l => l.tap();
    // A trên máy tính.
    await signIn(pc, click, 2);
    let text = await section(pc);
    check('F03-05 A thấy cấp 9, hạng, thống kê, thành tích và đủ lịch sử', ['Nguyễn Hoàng Ánh', 'Cấp 9', '3/4', '75%', '170 km/h', 'Thắng trận online đầu tiên'].every(t => text.includes(t)) && await pc.locator('.jb-online-history li').count() === 4, text);
    check('F03-05 A có ảnh đại diện', await pc.locator('.jb-hub-member img').evaluate(i => i.complete && i.naturalWidth > 0));
    check('F03-03 chuỗi hiện tại 1, tốt nhất 2', text.includes('Chuỗi hiện tại\n1') && text.includes('Chuỗi tốt nhất\n2'), text);
    await pc.screenshot(out('ho-so-minh-1280x720.jpg'));
    const hide = pc.getByRole('button', { name: /^Thành tích: / });
    const bodies = []; pc.on('request', r => { if (r.url().endsWith('/profile/privacy')) bodies.push(r.postData()); });
    await hide.focus(); await pc.keyboard.press('Enter'); await pc.getByRole('button', { name: 'Thành tích: chỉ mình bạn' }).waitFor();
    check('F03-05 chỉ gửi mục vừa bấm', bodies.join() === '{"achievements":"private"}', bodies);
    check('F03-05 lưu quyền xem bằng phím, giữ tiêu điểm, báo đã lưu', await pc.evaluate(() => document.activeElement.textContent) === 'Thành tích: chỉ mình bạn' && (await pc.locator('.jb-hub .jb-online-notice').innerText()).startsWith('Đã lưu'));
    await pc.screenshot(out('quyen-xem-1280x720.jpg'));

    // Kai trên điện thoại.
    await signIn(ph, tap, 1); text = await section(ph);
    check('đang phân hạng đôi: thấy 3/5, không thấy điểm', text.includes('Phân hạng 3/5') && !text.includes(String(secret.rating)), text);
    await ranking(ph, tap);
    const one = await rows(ph), me = await own(ph);
    await ph.screenshot(out('bang-trang-1-844x390.jpg'));
    check('F03-02 tên máy chủ', (await section(ph)).startsWith('Máy chủ X'));
    check('rank tắt: bảng vẫn có, kèm lời nhắn', (await section(ph)).includes('Đấu xếp hạng hiện chưa mở'));
    check('F03-01 Kai hạng 25 ở dòng riêng', /^Vị trí của bạn\n25\n/.test(me) && me.includes('Kai') && me.includes('1485'), me);
    await tap(ph.getByRole('button', { name: 'Trang sau' })); await ph.getByText('Trang 2/2').waitFor();
    const two = await rows(ph); await ph.locator('.jb-rank-below').scrollIntoViewIfNeeded(); await ph.screenshot(out('bang-trang-2-844x390.jpg'));
    check('F03-01 hai trang có 20 người khác nhau, người đạt trước ở hạng 10', one.length === 10 && two.length === 10 && new Set([...one, ...two].map(r => r.split('|')[1])).size === 20 && one[9] === '10|Người chơi thử 11|1860' && two[0] === '11|Người chơi thử 12|1860', [one, two]);
    check('F03-01 người thứ 20 còn đó, Kai không thay ai', two[9].startsWith('20|') && ![...one, ...two].some(r => r.includes('|Kai|')), two);
    await tap(ph.getByRole('button', { name: 'Trang trước' })); await ph.getByText('Trang 1/2').waitFor();
    const again = await rows(ph); await tap(ph.getByRole('button', { name: 'Trang sau' })); await ph.getByText('Trang 2/2').waitFor();
    check('F03-01 tải lại hai trang giữ nguyên thứ tự', JSON.stringify([again, await rows(ph)]) === JSON.stringify([one, two]));
    await ph.getByRole('button', { name: 'Trang trước' }).focus(); await ph.keyboard.press('Enter'); await ph.getByText('Trang 1/2').waitFor();
    check('lật trang bằng phím: nút vừa bấm giữ tiêu điểm', await focused(ph) === 'Trang trước', await focused(ph));
    check('844x390: nút đủ lớn, không tràn ngang', !(await small(ph)).length && !await wide(ph), await small(ph));

    // Mở hồ sơ A từ bảng, xem thẳng phản hồi.
    const answer = ph.waitForResponse(r => r.url().includes('/profiles/2'));
    await tap(ph.locator('.jb-rank-list').getByRole('button', { name: 'Nguyễn Hoàng Ánh' })); const raw = await (await answer).text();
    await ph.getByText('Người chơi này ẩn').waitFor(); text = await section(ph);
    check('F03-05 B mở hồ sơ A: phản hồi không có lịch sử, thành tích', JSON.parse(raw).hidden.join() === 'history,achievements' && !/doi-0|first-win|"history":|"achievements":|own|privacy/.test(raw), raw);
    check('F03-05 màn hình chỉ có phần công khai', text.includes('Cấp 9') && text.includes('75%') && !text.includes('Thắng trận online đầu tiên') && !await ph.locator('.jb-online-history').count(), text);
    await ph.screenshot(out('ho-so-nguoi-khac-844x390.jpg'));
    await tap(ph.getByRole('button', { name: 'Bảng xếp hạng' })); await settled(ph);

    // Bình để lịch sử công khai, những người còn lại thì không.
    sql("INSERT INTO profiles (account, history) VALUES (3, 'public')");
    await tap(ph.locator('.jb-rank-list').getByRole('button', { name: 'Bình' })); await ph.locator('.jb-online-history li').first().waitFor(); text = await section(ph);
    check('lịch sử của Bình không lộ người đang ẩn lịch sử', text.includes('Người chơi ẩn tên và Người chơi ẩn tên') && text.includes('Cùng Người chơi ẩn tên') && !/Hoàng Ánh|Chi|thử 5/.test(text), text);
    await ph.locator('.jb-online-history').scrollIntoViewIfNeeded(); await ph.screenshot(out('nguoi-an-ten-844x390.jpg'));
    await tap(ph.getByRole('button', { name: 'Bảng xếp hạng' })); await settled(ph);

    // Bộ lọc trên máy tính, bằng phím.
    await ranking(pc, click);
    const pickOption = async (name, value) => { await pc.locator('.jb-hub-section').getByLabel(name, { exact: true }).selectOption(value); await settled(pc); await pc.waitForTimeout(150); };
    const first = async () => (await rows(pc))[0].split('|')[1], tops = [];
    await pickOption('Mùa', { label: 'Mùa 1 (đã xong)' }); tops.push(await first());
    await pc.screenshot(out('mua-1-1280x720.jpg'));
    await pickOption('Mùa', { label: 'Mùa 2' }); tops.push(await first());
    await pc.getByRole('button', { name: 'Đôi', exact: true }).focus(); await pc.keyboard.press('Enter'); await settled(pc); await pc.waitForTimeout(150); tops.push(await first());
    check('F03-02 đổi mùa và thể thức: người đứng đầu đổi theo', JSON.stringify(tops) === JSON.stringify(['Nguyễn Hoàng Ánh', 'Bình', 'Chi']), tops);
    await pickOption('Bảng', 'smash');
    check('F03-03 bảng đập: đúng tốc độ từng người', JSON.stringify(await rows(pc)) === JSON.stringify(['1|Chi|230 km/h', '2|Bình|215 km/h', '3|Nguyễn Hoàng Ánh|170 km/h', '4|Kai|150 km/h']), await rows(pc));
    await pc.screenshot(out('toc-do-dap-1280x720.jpg'));

    // Bạn bè trên điện thoại.
    await tap(ph.getByRole('button', { name: 'Bạn bè', exact: true })); await ph.getByText('Bạn chưa có bạn bè trên Jbam').waitFor();
    check('F03-02 chưa có bạn: có lời riêng, bảng trống, vẫn thấy vị trí của mình', !(await rows(ph)).length && (await own(ph)).includes('Kai'));
    await ph.screenshot(out('chua-co-ban-844x390.jpg'));
    jbam.friends = [4];
    await tap(ph.getByRole('button', { name: 'Mọi người' })); await settled(ph); await tap(ph.getByRole('button', { name: 'Bạn bè', exact: true })); await ph.waitForFunction(() => document.querySelectorAll('.jb-rank-list li').length === 2);
    check('F03-02 kết bạn C: chỉ C và mình', JSON.stringify((await rows(ph)).map(r => r.split('|')[1])) === '["Chi","Kai"]', await rows(ph));
    jbam.down = true; await ph.waitForTimeout(10_500);
    await tap(ph.getByRole('button', { name: 'Đôi', exact: true })); await ph.getByText('Jbam chưa trả lời').waitFor();
    check('Jbam không trả lời: nói rõ, không hiện bảng trống như chưa có bạn', !(await section(ph)).includes('chưa có bạn bè') && !(await rows(ph)).length);
    await ph.screenshot(out('jbam-khong-tra-loi-844x390.jpg'));
    const retry = ph.getByRole('button', { name: 'Thử lại' });
    await retry.focus(); await ph.keyboard.press('Enter'); await settled(ph); await ph.waitForTimeout(300);
    check('thử lại mà vẫn hỏng: tiêu điểm ở nút Thử lại', await focused(ph) === 'Thử lại', await focused(ph));
    jbam.down = false; await retry.focus(); await ph.keyboard.press('Enter'); await ph.waitForFunction(() => document.querySelectorAll('.jb-rank-list li').length === 1);
    check('thử lại thì có bảng, và lời phân hạng cho đôi', (await own(ph)).includes('Phân hạng 3/5'), await own(ph));
    check('thử lại được: tiêu điểm ở vị trí của bạn', await focused(ph) === 'Vị trí của bạn', await focused(ph));
    await ph.keyboard.press('Escape'); await ph.waitForTimeout(300);
    check('sau đó Escape vẫn về sảnh', !await ph.locator('.jb-hub').count());

    // Mở rank và bảng bài học.
    check('F03-04 tắt sẵn: không có bảng bài học', !await pc.getByLabel('Bảng', { exact: true }).locator('option[value=lesson]').count());
    await halt(); await boot({ RANKED: 'on', ACADEMY_BOARD: 'on' });
    // Kỷ lục 10/10 của Kai chỉ có trong hồ sơ trên máy; sau đó một phiên thật qua HTTP. Giờ bắt đầu được lùi 5 phút thay cho thời gian tập.
    await ph.evaluate(() => { const g = window.__game; g.profiles.recordLesson(g.profiles.current().profile.id, 6, { snapshot: () => ({ stars: 3, correct: 10, topSmashKmh: 0 }) }); });
    const kai = (method, route, body) => fetch(`http://127.0.0.1:${MATCH}/badminton/api${route}`, { method, headers: { authorization: 'Bearer ' + sign(1), 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async r => [r.status, await r.json()]);
    await click(pc.locator('.jb-hub nav').getByRole('button', { name: 'Hồ sơ online' })); await pc.getByText('Ai xem được').waitFor(); await ranking(pc, click);
    check('rank mở: không còn lời nhắn', !(await section(pc)).includes('hiện chưa mở'));
    await pickOption('Bảng', 'lesson'); await pickOption('Bài học', '6');
    check('F03-04 kỷ lục 10/10 trên máy không lên bảng', !(await rows(pc)).length && (await section(pc)).includes('Bảng này chưa có ai'), await rows(pc));
    const [, { id: lessonRun }] = await kai('POST', '/academy/sessions', { lesson: 6 }); sql('UPDATE lesson_sessions SET started = started - 300000');
    const sent = [await kai('PUT', '/academy/sessions/' + lessonRun, { correct: 8 }), await kai('PUT', '/academy/sessions/' + lessonRun, { correct: 8 })];
    check('F03-04 gửi cùng mã phiên hai lần: cùng một câu trả lời', JSON.stringify(sent[0]) === JSON.stringify(sent[1]) && sent[0][0] === 200, sent);
    await pickOption('Bài học', '1'); await pickOption('Bài học', '6');
    check('F03-04 bảng bài 6: một kết quả 8/10 của Kai', JSON.stringify(await rows(pc)) === '["1|Kai|8/10"]', await rows(pc));
    await pc.screenshot(out('bai-hoc-1280x720.jpg'));
    await ph.evaluate(() => window.__game.show('academy')); await ph.locator('.jb-academy select').selectOption('6');
    check('F03-04 kỷ lục riêng 10/10 của Kai vẫn còn trong Học viện', (await ph.locator('.jb-academy').innerText()).includes('Kỷ lục: 10/10'), await ph.locator('.jb-academy').innerText());
    check('1280x720: nút đủ lớn, không tràn ngang', !(await small(pc)).length && !await wide(pc), await small(pc));
    for (const [name, p] of [['1280x720', pc], ['844x390', ph]]) { const noise = p.errors.filter(e => e !== '503 /badminton/api/ranking'); check(`${name}: không lỗi trang`, !noise.length, noise); }
  });
} catch (error) { wrong.push(String(error)); report['dừng giữa chừng'] = String(error.stack).slice(0, 900); }
finally { if (server.exitCode === null) await halt(); api.close(); await rm(dir, { recursive: true }); }
console.log(JSON.stringify(report, null, 1));
if (wrong.length) { console.log('HỎNG:', wrong); process.exitCode = 1; }

// Chạy từ gốc repo sau `npm run build:server`; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README.
// Máy chủ trận thật (SERVER_DIR, mặc định dist-server), API Jbam giả. Cảm ứng là giả lập của Chrome.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const HERE = 'production/qa/evidence/G03/2026-12-24', out = name => ({ path: path.join(HERE, name), type: 'jpeg', quality: 82 });
const API = 5911, MATCH = 5912, dir = await mkdtemp(path.join(tmpdir(), 'g03-')), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;

// Jbam giả: Ánh 1, Bình 2, Chi 3 (vận hành), Dũng 4 (ngoài nhóm thử).
const now = Date.now() / 1000 | 0, sign = id => ['e30', Buffer.from(JSON.stringify({ sub: id, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.');
const NAMES = { 1: 'Nguyễn Hoàng Ánh', 2: 'Bình', 3: 'Chi', 4: 'Dũng' }, people = Object.fromEntries(Object.keys(NAMES).map(Number).map(id => [sign(id), { id, name: NAMES[id], email: id + '@test', member: { avatar: null } }]));
const api = http(async (q, r) => {
  let text = ''; for await (const part of q) text += part;
  const login = q.url === '/api/login', token = login ? sign(parseInt(JSON.parse(text).email)) : (q.headers.authorization ?? '').slice(7), user = people[token];
  const send = (status, data) => { r.writeHead(status, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: status < 400, message: '', data })); };
  if (!user) return send(401, null);
  send(200, login ? { access_token: token, user } : q.url.includes('/people/') ? { data: [], has_more: false } : q.url === '/api/me/game-progress' ? { version: 0, data: null } : q.url.startsWith('/api/me') ? user : []);
}).listen(API, '127.0.0.1');
let server;
/** Khởi động; trả về false nếu máy chủ tự dừng. */
const boot = async common => {
  let logs = '';
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(process.env.SERVER_DIR ?? 'dist-server', 'main.js')], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${API}/api`, GAME_DB_FILE: path.join(dir, 'game.db'), OPERATOR_IDS: '3', COMMON_CHAT: common }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', d => { logs += d; }); server.stderr.on('data', d => { logs += d; });
  for (let n = 0; !logs.includes('listening'); n++) { if (server.exitCode !== null) return logs; if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
  return true;
};
const halt = () => new Promise(done => { server.once('exit', done); server.kill('SIGTERM'); });
for (const bad of ['co', '1,x', ',']) { const seen = await boot(bad); check(`COMMON_CHAT=${bad}: máy chủ không khởi động, nói rõ`, seen !== true && seen.includes('COMMON_CHAT must be'), seen); if (seen === true) await halt(); }
await boot('1,2');
/** Gọi thẳng máy chủ như một tài khoản. */
const raw = (id, method, route, body = {}) => fetch(`http://127.0.0.1:${MATCH}/badminton/api${route}`, { method, headers: { authorization: 'Bearer ' + sign(id), 'content-type': 'application/json' }, ...(method !== 'GET' && { body: JSON.stringify(body) }) }).then(async r => [r.status, await r.json()]);

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const signIn = async (p, press, id) => {
  await press(p.locator('.jb-hub-open')); await press(p.locator('.jb-hub-body').getByRole('button', { name: 'Đăng nhập' }));
  const drawer = p.locator('.jb-hub .jb-community-drawer:not([hidden])');
  await drawer.locator('input[type=email]').fill(id + '@test'); await drawer.locator('input[type=password]').fill('secret-1');
  await p.keyboard.press('Enter'); await p.getByText('Ai xem được hồ sơ của bạn?').waitFor();
};
const go = async (p, press, name) => { await press(p.locator('.jb-hub nav').getByRole('button', { name })); await p.locator(`.jb-hub-body>.jb-hub-section[aria-label="${name}"]`).waitFor(); };
const main = p => p.locator('.jb-hub-body').innerText(), notice = p => p.locator('.jb-hub .jb-online-notice').innerText();
const said = (p, text) => p.locator('.jb-hub .jb-online-notice').getByText(text).waitFor();
const small = p => p.evaluate(() => [...document.querySelectorAll('.jb-hub button, .jb-hub select, .jb-hub input')].filter(b => b.offsetParent).filter(b => { const r = b.getBoundingClientRect(); return r.height < 43.5 || r.left < 0 || r.right > innerWidth || b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent || b.ariaLabel));
const wide = p => p.evaluate(() => { const m = document.querySelector('.jb-hub-main'); return m.scrollWidth > m.clientWidth + 1; });
const polls = p => { const seen = { n: 0 }; p.on('request', r => { if (/\/channels\/[^/]+\/messages/.test(r.url()) && r.method() === 'GET') seen.n++; }); return seen; };
/** Bấm một chữ: phím không tới cửa sổ của trò chơi, tiêu điểm còn trong khu online và nhìn thấy được. */
const inHub = async p => {
  await p.evaluate(() => { window.__keys = 0; if (!window.__counting) { window.__counting = true; window.addEventListener('keydown', () => { window.__keys++; }); } });
  await p.keyboard.press('w');
  return p.evaluate(() => window.__keys === 0 && !!document.activeElement.closest('.jb-hub') && !!document.activeElement.offsetParent);
};
/** Enter chốt chữ của bộ gõ, như Safari gửi: phím thường mang mã 229. */
const imeEnter = async p => { const cdp = await p.context().newCDPSession(p); await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229, text: '\r' }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 }); await p.waitForTimeout(400); };
const CLUB = 'Cầu Lông Đà Nẵng', HTML = '<img src=x onerror="window.__hit=1"> <b>chào</b> cả nhà';
try {
  await withGame(async open => {
    const a = await open(desktop), b = await open(phone), click = l => l.click(), tap = l => l.tap();
    await signIn(a, click, 1); await signIn(b, tap, 2);
    // Lập bằng phím, tìm, xin vào, duyệt.
    await go(a, click, 'Câu lạc bộ');
    await a.getByLabel('Tên mới').fill('ab'); await a.keyboard.press('Enter'); await said(a, 'Tên chưa hợp lệ');
    check('tên bị từ chối: chữ còn trong ô, tiêu điểm còn ở ô', await a.getByLabel('Tên mới').inputValue() === 'ab' && await a.evaluate(() => document.activeElement.ariaLabel) === 'Tên mới');
    await a.getByLabel('Tên mới').fill(CLUB); await imeEnter(a);
    check('Enter chốt chữ của bộ gõ không gửi ô tên', !(await raw(1, 'GET', '/clubs/mine'))[1].club && await a.getByLabel('Tên mới').inputValue() === CLUB);
    await a.keyboard.press('Enter'); await said(a, 'Đã lập');
    check('lập bằng phím: tiêu điểm về tên câu lạc bộ', await a.evaluate(() => document.activeElement.textContent) === CLUB);
    await go(b, tap, 'Câu lạc bộ'); await b.getByLabel('Tên mới').fill(CLUB); await b.keyboard.press('Enter'); await said(b, 'Tên này đã có');
    check('tên đã có: chữ còn trong ô', await b.getByLabel('Tên mới').inputValue() === CLUB);
    let late = 0; await b.route('**/api/clubs?*', async r => { const answer = await r.fetch(); if (!late++) await new Promise(done => setTimeout(done, 1500)); await r.fulfill({ response: answer }); });
    await b.getByLabel('Tên câu lạc bộ').fill('không có'); await b.keyboard.press('Enter'); await b.waitForTimeout(100);
    await b.getByLabel('Tên câu lạc bộ').fill('long da'); await b.keyboard.press('Enter'); await b.waitForTimeout(2200);
    check('tìm không dấu; câu trả lời cũ về muộn không thắng', (await main(b)).includes('1/50 người') && !(await main(b)).includes('Không có câu lạc bộ nào'), await main(b));
    await b.unroute('**/api/clubs?*'); await b.getByLabel('Tên câu lạc bộ').fill('LÔNG đà'); await b.keyboard.press('Enter');
    const field = a.getByRole('textbox', { name: 'Tin nhắn' }); await field.fill('đang viết'); await field.scrollIntoViewIfNeeded();
    const place = () => field.evaluate(f => Math.round(f.getBoundingClientRect().top)), before = await place();
    await b.getByText('1/50 người').waitFor(); await tap(b.getByRole('button', { name: 'Xin vào' })); await b.getByText('Yêu cầu của bạn').waitFor();
    await b.screenshot(out('xin-vao-844x390.jpg'));
    check('844x390 tìm: nút đủ lớn, không tràn ngang', !(await small(b)).length && !await wide(b), await small(b));
    check('người chờ không thấy tên thành viên', !(await main(b)).includes('Ánh'));
    await a.getByText('Yêu cầu vào (1)').waitFor();
    check('chủ đang viết thấy yêu cầu mới; chữ, tiêu điểm và chỗ của ô không đổi', await field.inputValue() === 'đang viết' && await a.evaluate(() => document.activeElement.ariaLabel) === 'Tin nhắn' && Math.abs(await place() - before) <= 1, [before, await place()]);
    await field.fill('');
    await a.screenshot(out('duyet-1280x720.jpg'));
    await a.getByRole('button', { name: 'Duyệt', exact: true }).click(); await said(a, 'Bình đã vào');
    await tap(b.getByRole('button', { name: 'Làm mới' })); await b.getByRole('heading', { name: 'Trò chuyện' }).waitFor();
    // Kênh: chữ là chữ, gõ không tới trò chơi.
    await a.evaluate(() => { window.__keys = 0; window.addEventListener('keydown', () => { window.__keys++; }); });
    await field.focus(); await a.keyboard.type('wasd qe 1234 '); 
    check('gõ trong kênh: không phím nào tới trò chơi', await a.evaluate(() => window.__keys) === 0 && await field.inputValue() === 'wasd qe 1234 ');
    await field.fill(HTML); await a.keyboard.press('Enter');
    await b.getByText('cả nhà').waitFor();
    check('thẻ HTML hiện là chữ', (await b.locator('.jb-channel-feed').innerText()).includes(HTML) && !await b.locator('.jb-channel-feed img').count() && await b.evaluate(() => window.__hit === undefined));
    await b.getByRole('textbox', { name: 'Tin nhắn' }).fill('Tối nay đánh lúc 7 giờ nhé'); await b.keyboard.press('Enter'); await a.getByText('Tối nay đánh').waitFor();
    // Mất câu trả lời: gửi lại cùng mã, một tin.
    let lost = 0; await b.route('**/channels/*/messages', async r => { if (r.request().method() === 'POST' && !lost++) { await r.fetch(); await r.abort(); } else await r.continue(); });
    await b.getByRole('textbox', { name: 'Tin nhắn' }).fill('Mình mang cầu'); await b.keyboard.press('Enter'); await said(b, 'Không kết nối được');
    const kept = await b.getByRole('textbox', { name: 'Tin nhắn' }).inputValue(); await b.keyboard.press('Enter'); await b.waitForFunction(() => !document.querySelector('.jb-channel-form input').value);
    await b.unroute('**/channels/*/messages'); await a.getByText('Mình mang cầu').waitFor(); await a.waitForTimeout(3500);
    check('mất câu trả lời rồi gửi lại: chữ còn trong ô, chỉ một tin', kept === 'Mình mang cầu' && await a.getByText('Mình mang cầu').count() === 1);
    await b.locator('.jb-channel').scrollIntoViewIfNeeded(); await b.screenshot(out('kenh-844x390.jpg'));
    // Ẩn lời và báo cáo.
    const more = b.getByRole('button', { name: /^Ẩn hoặc báo cáo tin của/ }).first();
    await tap(more); await tap(b.getByRole('button', { name: /^Ẩn lời/ }));
    check('ẩn lời: tin của người đó không còn hiện', !await b.getByText('cả nhà').isVisible());
    await go(b, tap, 'Hồ sơ online'); await go(b, tap, 'Câu lạc bộ'); await b.getByRole('button', { name: /^Hiện lại/ }).waitFor();
    check('ẩn lời giữ nguyên khi mở lại', !await b.getByText('cả nhà').isVisible());
    await tap(b.getByRole('button', { name: /^Hiện lại/ })); await b.getByText('cả nhà').waitFor();
    await tap(more); await b.getByLabel('Lý do báo cáo').selectOption('content'); await b.getByLabel('Ghi chú').fill('có thẻ lạ'); await b.locator('.jb-channel-report').scrollIntoViewIfNeeded();
    await b.screenshot(out('bao-cao-844x390.jpg'));
    check('844x390 kênh và báo cáo: nút đủ lớn, không tràn ngang', !(await small(b)).length && !await wide(b), await small(b));
    await tap(b.getByRole('button', { name: 'Gửi báo cáo' })); await said(b, 'Đã gửi báo cáo');
    // Lên quản lý khi bảng đang mở.
    await b.getByRole('button', { name: 'Rời câu lạc bộ' }).focus(); await raw(1, 'PUT', '/clubs/1/members/2/role', { role: 'manager' }); await b.getByText('Quản lý · 2/50').waitFor();
    check('vừa được đặt quản lý: thấy mục yêu cầu, tiêu điểm vẫn ở nút cũ', (await main(b)).includes('Yêu cầu vào (0)') && await b.evaluate(() => document.activeElement.textContent) === 'Rời câu lạc bộ');
    await raw(1, 'PUT', '/clubs/1/members/2/role', { role: 'member' }); await b.getByText('Thành viên · 2/50').waitFor();
    check('thành viên thường có nút Làm mới', await b.getByRole('button', { name: 'Làm mới' }).count() === 1);
    // Trang ẩn thì thôi hỏi.
    const seen = polls(b), hide = on => b.evaluate(on => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await hide(true); await b.waitForTimeout(300); seen.n = 0; await b.waitForTimeout(4000); const quiet = seen.n; await hide(false); await b.waitForTimeout(300);
    check('trang ẩn: không hỏi máy chủ; hiện lại thì hỏi ngay', quiet === 0 && seen.n === 1, [quiet, seen.n]);
    // Hủy rồi đưa ra thật, bảng của B đang mở.
    await b.getByRole('textbox', { name: 'Tin nhắn' }).fill('đang gõ dở');
    const out1 = a.getByRole('button', { name: 'Đưa ra', exact: true });
    await out1.click(); await a.getByRole('alertdialog').waitFor(); await a.screenshot(out('hoi-lai-1280x720.jpg')); await a.keyboard.press('Escape');
    check('Escape trong câu hỏi: chỉ đóng câu hỏi, tiêu điểm về nút', !await a.getByRole('alertdialog').count() && await a.locator('.jb-hub').isVisible() && await a.evaluate(() => document.activeElement.textContent) === 'Đưa ra' && (await main(a)).includes('Bình'));
    await out1.click(); await a.getByRole('alertdialog').getByRole('button', { name: 'Đưa ra' }).click(); await said(a, 'không còn trong');
    await said(b, 'Bạn không còn ở trong'); check('bị đưa ra khi đang gõ: phím không tới trò chơi', await inHub(b)); await b.getByLabel('Tên mới').waitFor(); const after = await main(b);
    check('G03 B bị đưa ra khi đang mở: kênh đóng, nội dung mất, có lý do', !after.includes('cả nhà') && !after.includes('Mình mang cầu') && !await b.locator('.jb-channel').count(), after);
    await b.screenshot(out('bi-dua-ra-844x390.jpg'));
    const answers = [await raw(2, 'GET', '/channels/1/messages'), await raw(4, 'GET', '/channels/1/messages'), await raw(4, 'GET', '/channels/99/messages'), await raw(4, 'DELETE', '/clubs/1', { name: CLUB }), await raw(4, 'GET', '/channels/common/messages'), await raw(4, 'GET', '/reports')];
    check('người ngoài: sáu câu trả lời 404 giống hệt nhau', new Set(answers.map(x => JSON.stringify(x))).size === 1 && answers[0][0] === 404, answers);
    // Giải tán.
    await a.getByRole('button', { name: 'Giải tán câu lạc bộ' }).click(); await a.getByRole('button', { name: 'Hủy' }).click();
    check('hủy giải tán: không đổi gì', (await raw(1, 'GET', '/clubs/mine'))[1].club?.name === CLUB);
    await a.getByRole('button', { name: 'Giải tán câu lạc bộ' }).click(); await a.getByRole('button', { name: 'Giải tán hẳn' }).click(); await said(a, 'Đã giải tán');
    check('giải tán: không tìm được nữa', !(await raw(2, 'GET', '/clubs'))[1].clubs.length && (await main(a)).includes('Chưa có câu lạc bộ nào'));
    // Kênh chung và hàng đợi.
    await go(a, click, 'Kênh chung'); await go(b, tap, 'Kênh chung');
    await a.getByRole('textbox', { name: 'Tin nhắn' }).fill('Bán vợt giá rẻ, nhắn mình'); await a.keyboard.press('Enter'); await b.getByText('Bán vợt').waitFor();
    check('844x390 kênh chung: nút đủ lớn, không tràn ngang; không có hàng đợi', !(await small(b)).length && !await wide(b) && !(await main(b)).includes('Báo cáo\n'), await small(b));
    await tap(b.getByRole('button', { name: /^Ẩn hoặc báo cáo/ })); await tap(b.getByRole('button', { name: 'Gửi báo cáo' })); await said(b, 'Đã gửi báo cáo');
    const c = await open(desktop); await signIn(c, click, 3); await go(c, click, 'Kênh chung');
    await c.getByText('có thẻ lạ').waitFor(); const queue = await main(c);
    check('người vận hành thấy hai báo cáo, cả từ câu lạc bộ đã giải tán', ['Nội dung phản cảm', 'Câu lạc bộ ' + CLUB, HTML, 'Bình báo lúc', 'Bán vợt', 'Quảng cáo'].every(t => queue.includes(t)), queue);
    await c.locator('.jb-report-list').scrollIntoViewIfNeeded(); await c.screenshot(out('hang-doi-1280x720.jpg'));
    check('1280x720 hàng đợi: nút đủ lớn, không tràn ngang', !(await small(c)).length && !await wide(c), await small(c));
    await c.locator('.jb-report-list li', { hasText: 'Bán vợt' }).getByRole('button', { name: 'Ẩn tin' }).click(); await said(c, 'Đã ẩn tin');
    await b.waitForFunction(() => !document.querySelector('.jb-channel-feed')?.textContent.includes('Bán vợt'));
    check('ẩn tin: mất trên màn hình đang mở của B', true);
    await a.getByRole('textbox', { name: 'Tin nhắn' }).fill('đang gõ dở');
    await c.locator('.jb-report-list').getByLabel('Thời gian cấm nhắn').selectOption('24'); await c.getByRole('button', { name: 'Cấm nhắn' }).click(); await said(c, /Cấm nhắn 1 ngày.*Hết cấm lúc/);
    await a.getByText('Bạn bị tạm dừng nhắn tin đến').waitFor();
    check('bị cấm khi đang gõ: phím không tới trò chơi', await inHub(a));
    await c.getByRole('button', { name: 'Đã xử lý' }).click(); await c.locator('.jb-report-list').getByText('Cấm nhắn 1 ngày · Chi').waitFor(); const done = await c.locator('.jb-report-list').innerText();
    check('đã xử lý: đủ hai báo cáo, ai làm gì, không còn nút', done.includes('Đã ẩn tin · Chi') && done.includes('đang bị cấm nhắn đến') && !await c.locator('.jb-report-list').getByRole('button', { name: 'Ẩn tin' }).count(), done);
    await c.screenshot(out('da-xu-ly-1280x720.jpg'));
    check('người bị cấm: máy chủ từ chối', (await raw(1, 'POST', '/channels/common/messages', { text: 'nữa', client: 'thu-them-1' }))[1].error === 'silenced');
    await c.locator('.jb-report-list').getByRole('button', { name: 'Cho nhắn lại' }).first().click(); await said(c, 'nhắn lại được rồi');
    await a.getByRole('textbox', { name: 'Tin nhắn' }).waitFor();
    check('bỏ cấm: ô nhắn trở lại, chữ đang viết còn đó', await a.getByRole('textbox', { name: 'Tin nhắn' }).inputValue() === 'đang gõ dở');
    // Hàng đợi không tải được: kênh không được hỏi tiếp ở mục khác.
    await go(c, click, 'Xếp hạng'); await c.route('**/api/reports?*', r => r.abort()); await c.locator('.jb-hub nav').getByRole('button', { name: 'Kênh chung' }).click(); await c.getByRole('button', { name: 'Thử lại' }).waitFor();
    const left = polls(c); await go(c, click, 'Xếp hạng'); await c.waitForTimeout(4000);
    check('hàng đợi không tải được: kênh không hỏi máy chủ sau lưng', left.n === 0, left.n);
    // Dũng ở ngoài nhóm thử.
    await c.close(); const d = await open(phone), entry = p => p.locator('.jb-hub nav').getByRole('button', { name: 'Kênh chung' });
    await signIn(d, tap, 4); await d.waitForTimeout(600);
    check('ngoài nhóm thử: menu không có Kênh chung, các mục khác còn đủ', !await entry(d).count() && await d.locator('.jb-hub nav').getByRole('button', { name: 'Câu lạc bộ' }).isVisible());
    await d.screenshot(out('ngoai-nhom-844x390.jpg'));
    // Tắt kênh chung khi A đang gõ, rồi mở lại khu online.
    await halt(); await boot('off'); await a.getByText('Kênh chung chưa mở').waitFor({ timeout: 20000 });
    check('kênh chung đóng khi đang gõ: phím không tới trò chơi', await inHub(a) && !(await main(a)).includes('Bán vợt'));
    await a.keyboard.press('Escape'); await a.locator('.jb-hub').waitFor({ state: 'detached' });
    check('Escape vẫn rời được khu online', true);
    await a.locator('.jb-hub-open').click(); await a.locator('.jb-hub nav').waitFor(); await a.waitForTimeout(600);
    check('COMMON_CHAT=off: mở lại thì không còn Kênh chung', !await entry(a).count() && await a.locator('.jb-hub-body>.jb-hub-section').count() === 1);
    // Không hỏi được quyền: mục này không hiện, mục khác vẫn chạy.
    await halt(); await boot('on'); await d.keyboard.press('Escape'); await d.route('**/api/channels', r => r.abort()); await tap(d.locator('.jb-hub-open')); await go(d, tap, 'Câu lạc bộ');
    check('không hỏi được quyền xem kênh: các mục khác vẫn chạy', !await entry(d).count());
    await d.unroute('**/api/channels'); await d.keyboard.press('Escape'); await tap(d.locator('.jb-hub-open')); await entry(d).waitFor();
    await d.keyboard.press('Escape'); await tap(d.locator('.jb-hub-open'));
    check('đã biết là có: mở lại thì Kênh chung hiện ngay', await entry(d).isVisible());
    const fine = /^404 .*\/channels\/(1|common)\/messages$|^400 .*\/clubs$|^409 .*\/clubs$|^50[0-9] .*\/badminton\/|ERR_FAILED/;
    for (const [name, p] of [['Ánh', a], ['Bình', b], ['Dũng', d]]) { const noise = p.errors.filter(e => !fine.test(e)); check(`${name}: không lỗi trang`, !noise.length, noise); }
  });
} catch (error) { wrong.push(String(error)); report['dừng giữa chừng'] = String(error.stack).slice(0, 900); }
finally { if (server.exitCode === null) await halt(); api.close(); await rm(dir, { recursive: true }); }
console.log(JSON.stringify(report, null, 1));
if (wrong.length) { console.log('HỎNG:', wrong); process.exitCode = 1; }

// Chạy từ gốc repo; PLAYWRIGHT_CORE, CHROME_ARGS, PORT và SERVER_DIR như README.
// Máy chủ trận thật (bản build), API Jbam giả, các trang Chrome với tài khoản giả. Cảm ứng là giả lập của Chrome.
// Đồng hồ của máy chủ được đẩy tới từng 6 phút (SIGUSR2) để qua hạn đăng ký, điểm danh và khiếu nại mà không phải chờ.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const HERE = 'production/qa/evidence/G04/2026-12-25', SERVER = path.resolve(process.env.SERVER_DIR || 'dist-server', 'main.js');
const API = Number(process.env.PORT) + 100, MATCH = API + 1, dir = await mkdtemp(path.join(tmpdir(), 'g04-')), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); console.log(ok ? 'đạt ' : 'HỎNG', name, ok ? '' : JSON.stringify(seen)); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;
const OPERATOR = 3, now = Date.now() / 1000 | 0;
// Tên 24 ký tự.
const nameOf = id => ('Nguyễn Hoàng Thảo Ng ' + String(id).padStart(3, '0'));
const token = sub => ['e30', Buffer.from(JSON.stringify({ sub, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.');
const users = Object.fromEntries(Array.from({ length: 24 }, (_, n) => [token(n + 1), { id: n + 1, name: nameOf(n + 1), email: `u${n + 1}@test` }]));
const api = http((q, r) => {
  const user = users[q.headers.authorization?.slice(7)], me = q.url.startsWith('/api/me');
  r.writeHead(user ? 200 : 401, { 'content-type': 'application/json' });
  r.end(JSON.stringify({ success: Boolean(user), message: '', data: q.url.includes('/people/') ? { data: [], has_more: false } : q.url === '/api/me/game-progress' ? { version: 0, data: null } : me ? user : [] }));
}).listen(API, '127.0.0.1');
await writeFile(path.join(dir, 'clock.mjs'), "const real = Date.now; let ahead = 0; Date.now = () => real() + ahead; process.on('SIGUSR2', () => { ahead += 360000; });\n");
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--import', pathToFileURL(path.join(dir, 'clock.mjs')).href, SERVER], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${API}/api`, GAME_DB_FILE: path.join(dir, 'game.db'), MATCH_HISTORY_FILE: path.join(dir, 'matches.jsonl'), OPERATOR_IDS: String(OPERATOR) }, stdio: ['ignore', 'pipe', 'inherit'] });
let logs = ''; server.stdout.on('data', d => { logs += d; });
for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
/** Đẩy đồng hồ máy chủ tới `times` lần 6 phút. */
const later = async (times = 1) => { for (let n = 0; n < times; n++) { server.kill('SIGUSR2'); await new Promise(r => setTimeout(r, 100)); } };
let ahead = 0; const skip = async () => { await later(); ahead += 360000; };
const raw = async (id, method, route, body = {}) => {
  const r = await fetch(`http://127.0.0.1:${MATCH}/badminton/api${route}`, { method, headers: { authorization: 'Bearer ' + token(id), 'content-type': 'application/json' }, ...(method !== 'GET' && { body: JSON.stringify(body) }) });
  const answer = await r.json(); if (!r.ok) throw new Error(`${method} ${route} ${id}: ${r.status} ${JSON.stringify(answer)}`); return answer;
};
let tickets = 0;
const make = change => raw(OPERATOR, 'POST', '/tournaments', { ticket: `00000000-0000-4000-8000-${String(++tickets).padStart(12, '0')}`, name: 'Giải', format: 'singles', points: 11, places: 8, entrants: 'all', closes: Date.now() + ahead + 3600000, checkInMinutes: 5, prize: 100, ...change });

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const shot = (p, name, extra = false) => extra && !process.env.SHOTS ? null : p.screenshot({ path: path.join(extra ? process.env.SHOTS : HERE, name + '.jpg'), type: 'jpeg', quality: 82 });
const press = (p, target) => p.touch ? target.tap() : target.click();
const hub = p => p.locator('.jb-hub'), body = p => p.locator('.jb-hub-body'), text = p => body(p).innerText();
const button = (p, name, exact = true) => body(p).getByRole('button', { name, exact });
const said = (p, t) => hub(p).locator('.jb-online-notice').getByText(t).waitFor();
const see = (p, t, timeout = 15000) => body(p).getByText(t).first().waitFor({ timeout });
const section = async (p, name) => {
  if (await p.evaluate(() => window.__game.view === 'online')) await press(p, p.locator('.jb-online').getByRole('button', { name: 'Quay lại sảnh' }));
  if (await p.evaluate(() => window.__game.view !== 'hub')) await press(p, p.locator('.jb-hub-open'));
  await press(p, hub(p).locator('nav').getByRole('button', { name })); await p.locator(`.jb-hub-body>.jb-hub-section[aria-label="${name}"]`).waitFor();
};
const view = async (p, name) => { await section(p, 'Giải đấu'); await press(p, body(p).locator('li', { hasText: name }).getByRole('button', { name: 'Xem' })); await body(p).getByRole('heading', { name }).waitFor(); };
/** Điều khiển nhỏ hơn 44 px, tràn ngang hay bị cắt chữ; và cả mục có phải cuộn ngang không. */
const spill = p => p.evaluate(() => {
  const main = document.querySelector('.jb-hub-main'), bad = [...main.querySelectorAll('button,select,input')].filter(b => b.offsetParent)
    .filter(b => { const r = b.getBoundingClientRect(); return r.height < 43.5 || r.left < 0 || r.right > innerWidth || b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1; }).map(b => (b.ariaLabel || b.textContent) + ' ' + Math.round(b.getBoundingClientRect().height));
  return main.scrollWidth > main.clientWidth + 1 ? [...bad, 'cuộn ngang'] : bad;
});
const fits = async (p, name) => { const bad = await spill(p); check(name + ': nút đủ lớn, không tràn ngang', !bad.length, bad); };
const focused = p => p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { in: Boolean(e.closest('.jb-hub')), label: e.ariaLabel || e.textContent, outline: s.outlineStyle !== 'none' && s.outlineWidth !== '0px' }; });
/** Chỉ bằng Tab tới điều khiển có tên này. */
const tabTo = async (p, label) => { for (let n = 0; n < 200; n++) { await p.keyboard.press('Tab'); const at = await focused(p); if (at.label === label) return at; } throw new Error('Tab không tới: ' + label); };
const until = (p, fn, arg, timeout = 45000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const roomState = (p, name, timeout) => until(p, name => window.__game.online.session.state.room?.state === name, name, timeout);
const auto = p => p.evaluate(async () => {
  const { AutoPlayer } = await import('/badminton/prototypes/match-server/AutoPlayer.ts'), g = window.__game, players = new WeakMap(); let seed = 7;
  g.stepOnline = () => {
    const { client, state } = g.online.session;
    if (!client?.latest) return;
    if (!players.has(client)) players.set(client, new AutoPlayer(client, state.side, seed++, undefined));
    players.get(client).think();
  };
});
/** Hai người cùng bấm "Vào phòng", sẵn sàng và đánh hết trận, rồi về sảnh. */
const play = async (a, b, shots) => {
  for (const p of [a, b]) { await press(p, button(p, 'Vào phòng')); await roomState(p, 'waiting'); }
  if (shots) await shot(b, shots);
  for (const p of [a, b]) { await auto(p); await press(p, p.locator('.jb-online').getByRole('button', { name: 'Sẵn sàng', exact: true })); }
  await Promise.all([a, b].map(p => roomState(p, 'over', 420000)));
  for (const p of [a, b]) { await p.waitForTimeout(500); await p.evaluate(() => window.__game.online.leave()); await until(p, () => window.__game.view === 'main'); }
};

try {
  await withGame(async (open, version) => {
    report.chrome = version;
    const pages = [];
    try {
      const member = async (options, id) => {
        const p = await open(options); p.setDefaultTimeout(45000); p.touch = Boolean(options.hasTouch);
        await p.evaluate(([t, u]) => { localStorage.setItem('bm_token', t); localStorage.setItem('bm_user', JSON.stringify(u)); }, [token(id), users[token(id)]]);
        await p.reload(); await until(p, () => window.__dev?.state().ready && window.__game?.social.session.user, null, 60000);
        p.errors.length = 0; pages.push(p);
        return p;
      };
      const o = await member(desktop, OPERATOR), a = await member(desktop, 1), b = await member(phone, 2);

      // --- danh sách trống, người thường không có nút tạo ---
      await section(b, 'Giải đấu');
      check('danh sách trống có lời; người thường không có nút tạo', (await text(b)).includes('Chưa có giải nào.') && !await button(b, 'Tạo giải mới').count(), await text(b));

      // --- tạo bằng bàn phím ---
      await section(o, 'Giải đấu'); await tabTo(o, 'Tạo giải mới'); await o.keyboard.press('Enter');
      check('mở ô tạo: tiêu điểm ở tên giải', (await focused(o)).label === 'Tên giải', await focused(o));
      await o.keyboard.type('ab'); await o.keyboard.press('Enter'); await said(o, 'Tên giải cần từ 3');
      check('tên bị từ chối: chữ còn trong ô, tiêu điểm còn ở ô', await body(o).getByLabel('Tên giải').inputValue() === 'ab' && (await focused(o)).label === 'Tên giải', await focused(o));
      await o.keyboard.press('Control+A'); await o.keyboard.type('Giải Mùa Đông Mười Sáu');
      await body(o).getByLabel('Số suất tối đa').selectOption('16');
      await fits(o, '1280×720 ô tạo giải');
      const create = await tabTo(o, 'Tạo giải'); check('bàn phím: Tab tới "Tạo giải" và thấy viền', create.outline, create);
      await o.keyboard.press('Enter'); await body(o).getByRole('heading', { name: 'Giải Mùa Đông Mười Sáu' }).waitFor();
      check('tạo xong mở trang giải, đúng một giải', (await raw(1, 'GET', '/tournaments')).tournaments.length === 1);

      // --- 16 suất, tên 24 ký tự ---
      const big = (await raw(1, 'GET', '/tournaments')).tournaments[0].id;
      for (let id = 4; id <= 19; id++) await raw(id, 'POST', `/tournaments/${big}/entries`, { people: [id] });
      await see(o, 'Danh sách 16/16');
      // Xếp hạt giống: chỉ bàn phím, giữ tiêu điểm ở nút vừa bấm.
      const down = 'Đưa xuống: ' + nameOf(4);
      await tabTo(o, down); await o.keyboard.press('Enter'); await o.keyboard.press('Enter');
      check('▼ hai lần bằng phím: người đó xuống hạng 3, tiêu điểm còn ở nút', (await focused(o)).label === down && (await body(o).locator('li', { hasText: nameOf(4) }).innerText()).includes('#3'), await focused(o));
      await fits(o, '1280×720 16 suất, người tổ chức');
      await body(o).getByRole('button', { name: down }).scrollIntoViewIfNeeded(); await shot(o, 'xep-hat-giong-1280x720');
      await tabTo(o, 'Chốt danh sách'); await o.keyboard.press('Enter'); await o.getByRole('alertdialog').waitFor();
      await o.keyboard.press('Escape');
      check('Escape trong câu hỏi: đóng câu hỏi, còn ở khu online, tiêu điểm về nút', !await o.getByRole('alertdialog').count() && await hub(o).isVisible() && (await focused(o)).label === 'Chốt danh sách', await focused(o));
      await o.keyboard.press('Enter'); await tabTo(o, 'Chốt hẳn'); await o.keyboard.press('Enter'); await said(o, 'Đã chốt danh sách.');
      const locked = await raw(OPERATOR, 'GET', '/tournaments/' + big);
      check('chốt đúng thứ tự đã xếp; đủ 15 trận', locked.entries.find(e => e.seed === 3).people[0].id === 4 && locked.matches.length === 15, locked.entries.map(e => [e.seed, e.people[0].id]));
      await view(b, 'Giải Mùa Đông Mười Sáu');
      check('nhánh theo vòng: Vòng 1, Tứ kết, Bán kết, Chung kết', (await body(b).getByRole('heading').allInnerTexts()).join('|').includes('Vòng 1|Tứ kết|Bán kết|Chung kết'), await body(b).getByRole('heading').allInnerTexts());
      await body(b).getByRole('heading', { name: 'Vòng 1' }).evaluate(h => h.scrollIntoView()); await shot(b, 'nhanh-16-844x390');
      await fits(b, '844×390 nhánh 16 suất');

      // --- máy chủ không trả lời ---
      await b.route('**/badminton/api/tournaments**', r => r.abort());
      await said(b, 'Không kết nối được');
      check('tự làm mới lỗi: trang giữ nguyên, có lời', (await text(b)).includes('Chung kết'));
      await section(b, 'Hồ sơ online'); await press(b, hub(b).locator('nav').getByRole('button', { name: 'Giải đấu' })); await button(b, 'Thử lại').waitFor();
      check('mở mục khi máy chủ không trả lời: lời và nút "Thử lại"', (await text(b)).includes('Không kết nối được'), await text(b));
      await b.unroute('**/badminton/api/tournaments**'); await press(b, button(b, 'Thử lại')); await see(b, 'Giải Mùa Đông Mười Sáu');

      // --- giải 4 người: đăng ký, điểm danh, vào phòng, đánh ---
      const cup = (await make({ name: 'Cúp Bốn Người', closes: Date.now() + ahead + 200000 })).id;
      await view(a, 'Cúp Bốn Người'); await tabTo(a, 'Đăng ký dự giải'); await a.keyboard.press('Enter'); await said(a, 'Đã đăng ký.');
      await view(b, 'Cúp Bốn Người'); await press(b, button(b, 'Đăng ký dự giải')); await said(b, 'Đã đăng ký.');
      check('đăng ký bằng phím và bằng chạm', (await raw(1, 'GET', '/tournaments/' + cup)).entries.length === 2);
      await press(b, button(b, 'Rút')); await b.getByRole('alertdialog').waitFor(); await press(b, b.getByRole('alertdialog').getByRole('button', { name: 'Rút' })); await said(b, 'Đã rút suất.');
      await press(b, button(b, 'Đăng ký dự giải')); await said(b, 'Đã đăng ký.');
      for (const id of [4, 5]) await raw(id, 'POST', `/tournaments/${cup}/entries`, { people: [id] });
      const entry = async id => (await raw(OPERATOR, 'GET', '/tournaments/' + cup)).entries.find(e => e.people[0].id === id).id;
      await raw(OPERATOR, 'PUT', `/tournaments/${cup}/lock`, { seeds: [await entry(1), await entry(4), await entry(5), await entry(2)] });
      await skip();
      await see(a, 'Điểm danh còn'); await see(b, 'Điểm danh còn');
      const left = await body(b).locator('[data-until]').first().innerText();
      check('giờ còn lại đếm theo giờ máy chủ (máy chủ đi trước 6 phút)', /^[45]:\d\d$/.test(left), left);
      await tabTo(a, 'Điểm danh'); await a.keyboard.press('Enter'); await said(a, 'Đã điểm danh.');
      await body(b).getByRole('button', { name: 'Điểm danh', exact: true }).scrollIntoViewIfNeeded(); await shot(b, 'diem-danh-844x390');
      await press(b, button(b, 'Điểm danh')); await said(b, 'Đã điểm danh.');
      await button(a, 'Vào phòng').waitFor(); await button(b, 'Vào phòng').waitFor();
      await fits(a, '1280×720 trận có phòng'); await fits(b, '844×390 trận có phòng');
      await play(a, b, 'phong-giai-844x390');

      // --- khiếu nại, quyết định ---
      await view(b, 'Cúp Bốn Người'); const why = body(b).getByLabel('Lý do khiếu nại trận 1');
      await why.fill('Điểm cuối bị tính sai'); await why.focus();
      const scored = (await raw(1, 'GET', '/tournaments/' + cup)).matches[0];
      check('trận đánh xong vào nhánh với tỷ số thật', scored.how === 'score' && Math.max(...scored.score) >= 11, scored);
      // Trận do AutoPlayer đánh nên ai cũng có thể thắng: `first` là trang của người vào chung kết.
      const seed = scored.winner, [first, out] = seed === 1 ? [a, b] : [b, a];
      // Một thay đổi của người khác trong lúc đang viết.
      await raw(4, 'PUT', `/tournaments/${cup}/matches/2/presence`);
      await view(o, 'Cúp Bốn Người'); await skip(); await see(o, 'thắng do đối thủ vắng'); await see(b, 'thắng do đối thủ vắng');
      // Trận 1 đã qua hạn khiếu nại vì đồng hồ vừa tới 6 phút; mở giải khác để thử khiếu nại.
      check('vắng: "thắng do đối thủ vắng", không có tỷ số bịa', (await body(o).locator('.jb-tour-match', { hasText: 'Trận 2' }).innerText()).includes('thắng do đối thủ vắng') && !/\d+ – \d+/.test(await body(o).locator('.jb-tour-match', { hasText: 'Trận 2' }).innerText()));
      await view(first, 'Cúp Bốn Người'); await press(first, button(first, 'Điểm danh')); await said(first, 'Đã điểm danh.');
      // Lần đầu để hết hạn khiếu nại của trận 2 và mở điểm danh chung kết, lần sau để hết giờ điểm danh.
      await skip(); await raw(OPERATOR, 'GET', '/tournaments/' + cup); await skip(); await raw(OPERATOR, 'GET', '/tournaments/' + cup);
      await body(first).locator('.jb-tour-match', { hasText: 'Trận 3' }).getByText('thắng do đối thủ vắng').waitFor({ timeout: 20000 });
      // Chung kết vừa xong: người thua khiếu nại, giữ nguyên chữ qua lần tự làm mới, người tổ chức quyết định.
      const final = (await raw(1, 'GET', '/tournaments/' + cup)).matches[2];
      check('chung kết xử vắng, chưa công bố khi còn hạn khiếu nại', final.how === 'absent' && final.winner === seed && (await raw(1, 'GET', '/tournaments/' + cup)).state === 'running', final);
      const asker = await member(phone, 4);
      await view(asker, 'Cúp Bốn Người'); const field = body(asker).getByLabel('Lý do khiếu nại trận 3');
      await field.fill('Tôi đã tới đúng giờ nhưng mất mạng'); await field.focus(); await asker.keyboard.press('Home');
      await raw(5, 'GET', '/tournaments/' + cup); await asker.waitForTimeout(11000);
      check('tự làm mới giữ chữ đang viết, tiêu điểm và con trỏ', await field.inputValue() === 'Tôi đã tới đúng giờ nhưng mất mạng' && (await focused(asker)).label === 'Lý do khiếu nại trận 3' && await field.evaluate(f => f.selectionStart) === 0);
      await asker.keyboard.press('Enter'); await said(asker, 'Đã gửi khiếu nại.');
      await see(o, 'Đang xét khiếu nại.'); await see(o, 'Khiếu nại của');
      await body(o).getByLabel('Lý do quyết định trận 3').fill('Đã xem lại nhật ký điểm danh'); await body(o).getByLabel('Lý do quyết định trận 3').focus();
      await body(o).locator('.jb-tour-match', { hasText: 'Trận 3' }).evaluate(li => li.scrollIntoView()); await shot(o, 'khieu-nai-1280x720');
      await o.keyboard.press('Enter'); await o.getByRole('alertdialog').waitFor(); await tabTo(o, 'Quyết định'); await o.keyboard.press('Enter'); await said(o, 'Đã quyết định.');
      await skip(); await see(o, 'Vô địch:');
      const done = await raw(OPERATOR, 'GET', '/tournaments/' + cup);
      check('có nhà vô địch và nhật ký', done.state === 'finished' && done.champion === seed && (await text(o)).includes('Lý do: Đã xem lại nhật ký điểm danh'), done.champion);
      const page = await text(o);
      check('phần thưởng: ghi lại để Jbam chuyển sau, không nói đã vào ví', page.includes('ghi lại để Jbam chuyển sau') && !/ví/i.test(page.replace(/vì|việc/gi, '')));
      await body(o).getByRole('heading', { name: 'Cúp Bốn Người' }).evaluate(h => h.scrollIntoView()); await shot(o, 'vo-dich-1280x720');
      await body(o).getByRole('heading', { name: 'Nhật ký' }).evaluate(h => h.scrollIntoView()); await shot(o, 'nhat-ky', true);
      await section(first, 'Hồ sơ online'); await see(first, 'Vô địch Cúp Bốn Người (đơn)');
      const badges = async p => (await body(p).locator('.jb-rank-badges li').allInnerTexts()).filter(t => t.startsWith('Vô địch'));
      await body(first).getByText('Vô địch Cúp Bốn Người (đơn)').evaluate(li => li.scrollIntoView({ block: 'center' })); await shot(first, 'huy-hieu');
      await section(out, 'Hồ sơ online'); await see(out, 'Ai xem được hồ sơ của bạn?');
      check('hồ sơ nhà vô địch có đúng một huy hiệu, người thua không có', (await badges(first)).length === 1 && (await badges(out)).length === 0, [await badges(first), await badges(out)]);

      // --- hủy giải bằng phím ---
      await view(o, 'Giải Mùa Đông Mười Sáu'); await body(o).getByLabel('Lý do hủy giải').fill('Sân bị sửa'); await body(o).getByLabel('Lý do hủy giải').press('Enter');
      await press(o, o.getByRole('alertdialog').getByRole('button', { name: 'Hủy giải' })); await said(o, 'Đã hủy giải.');
      check('hủy có lý do', (await raw(OPERATOR, 'GET', '/tournaments/' + big)).state === 'cancelled');

      // --- giao hữu ---
      const club = async (owner, name, ...people) => { const id = (await raw(owner, 'POST', '/clubs', { name })).club.id; for (const one of people) { await raw(one, 'PUT', `/clubs/${id}/request`); await raw(owner, 'PUT', `/clubs/${id}/members/${one}`); } return id; };
      await club(1, 'Cầu Lông Đà Nẵng', 6); await club(2, 'Cầu Lông Sài Gòn Quận Một', 7);
      await section(a, 'Câu lạc bộ'); await see(a, 'Chưa có lời mời hay trận nào đang chờ.');
      await tabTo(a, 'Mời giao hữu'); await a.keyboard.press('Enter');
      await see(a, 'Cầu Lông Sài Gòn Quận Một'); await a.keyboard.type('không có ai'); await a.keyboard.press('Enter'); await see(a, 'Không có câu lạc bộ nào khác như vậy.');
      await body(a).getByLabel('Tìm câu lạc bộ để mời').fill('sai gon'); await a.keyboard.press('Enter'); await see(a, 'Cầu Lông Sài Gòn Quận Một');
      await tabTo(a, 'Chọn'); await a.keyboard.press('Enter');
      await body(a).getByLabel('Nội dung').selectOption('singles'); await body(a).getByLabel('Điểm').selectOption('11');
      await tabTo(a, 'Gửi lời mời'); await a.keyboard.press('Enter'); await said(a, 'Hãy chọn đủ người');
      await body(a).getByLabel('Người thi đấu').selectOption('1');
      await fits(a, '1280×720 ô mời giao hữu');
      await tabTo(a, 'Gửi lời mời'); await a.keyboard.press('Enter'); await said(a, 'Đã mời');
      await section(b, 'Câu lạc bộ'); await press(b, button(b, 'Nhận lời')); await body(b).getByLabel('Người thi đấu').selectOption('2');
      await fits(b, '844×390 nhận lời giao hữu');
      await body(b).getByLabel('Người thi đấu').evaluate(s => s.scrollIntoView({ block: 'center' })); await shot(b, 'nhan-loi-844x390');
      await press(b, body(b).locator('form').getByRole('button', { name: 'Nhận lời' })); await said(b, 'Đã nhận lời.');
      await button(a, 'Vào phòng').waitFor({ timeout: 20000 }); await button(a, 'Vào phòng').scrollIntoViewIfNeeded(); await shot(a, 'giao-huu-1280x720');
      await section(o, 'Câu lạc bộ');
      await play(a, b);
      await section(a, 'Câu lạc bộ'); await see(a, 'Mùa 1:'); await see(a, /^(Thắng|Thua) \d+/);
      await section(b, 'Câu lạc bộ'); await see(b, /^(Thắng|Thua) \d+/);
      const [x, y] = [await raw(1, 'GET', '/friendlies'), await raw(2, 'GET', '/friendlies')];
      check('hai bên cùng một kết quả: một thắng, một thua', x.record.won + y.record.won === 1 && x.record.lost + y.record.lost === 1 && x.played[0].score[0] === y.played[0].score[1], [x.record, y.record]);
      check('nói rõ giao hữu không đổi hạng', (await text(b)).includes('không làm thay đổi hạng'));
      await body(b).getByRole('heading', { name: 'Giao hữu với câu lạc bộ khác' }).evaluate(h => h.scrollIntoView()); await shot(b, 'bang-giao-huu-844x390');
      // Thành viên thường chỉ xem; hủy lời mời bằng chạm.
      const c = await member(phone, 6); await section(c, 'Câu lạc bộ'); await see(c, 'Mùa 1:');
      check('thành viên thường: xem bảng, không có nút mời', !await button(c, 'Mời giao hữu').count());
      await raw(2, 'POST', '/friendlies', { club: x.club, format: 'singles', points: 11, people: [7] });
      await see(b, 'Lời mời còn'); await press(b, button(b, 'Hủy lời mời')); await press(b, b.getByRole('alertdialog').getByRole('button', { name: 'Hủy lời mời' })); await said(b, 'Đã hủy.');
      check('hủy lời mời', !(await raw(2, 'GET', '/friendlies')).open.length);

      // --- chủ câu lạc bộ tạo giải bằng chạm ---
      await section(b, 'Giải đấu'); await press(b, button(b, 'Tạo giải mới'));
      check('giải của câu lạc bộ: không có ô thưởng', !await body(b).getByLabel('Thưởng mỗi người (xu)').count());
      await body(b).getByLabel('Tên giải').fill('Giải nội bộ Sài Gòn'); await fits(b, '844×390 ô tạo giải');
      await press(b, button(b, 'Tạo giải')); await body(b).getByRole('heading', { name: 'Giải nội bộ Sài Gòn' }).waitFor();
      // Giải của câu lạc bộ chỉ cho thành viên tự đăng ký; đại diện đăng ký thì ở giải của máy chủ.
      await press(b, button(b, 'Đăng ký dự giải')); await said(b, 'Đã đăng ký.');
      await make({ name: 'Giải Liên Câu Lạc Bộ', entrants: 'clubs' });
      await view(b, 'Giải Liên Câu Lạc Bộ');
      check('giải chỉ nhận câu lạc bộ: không có nút tự đăng ký', !await button(b, 'Đăng ký dự giải').count());
      await press(b, button(b, 'Đăng ký thành viên Cầu Lông Sài Gòn Quận Một')); await body(b).getByLabel('Người thứ 1').selectOption('7');
      await press(b, button(b, 'Đăng ký')); await said(b, 'Đã đăng ký.');
      check('đăng ký đại diện câu lạc bộ cho thành viên', (await text(b)).includes(nameOf(7) + ' (Cầu Lông Sài Gòn Quận Một)'));
      await press(b, button(b, 'Đổi người')); await body(b).getByLabel('Người thứ 1').selectOption('2'); await press(b, button(b, 'Đổi')); await said(b, 'Đã đổi suất.');
      check('đại diện đổi người trong suất', (await text(b)).includes(nameOf(2) + ' (Cầu Lông Sài Gòn Quận Một)'));
      await fits(b, '844×390 suất của câu lạc bộ');
      // Đánh đôi: chọn bạn cùng câu lạc bộ.
      await make({ name: 'Giải Đôi', format: 'doubles' });
      await view(b, 'Giải Đôi'); await press(b, button(b, 'Đăng ký đôi (chọn bạn đánh)')); await body(b).getByLabel('Bạn đánh đôi').selectOption('7');
      await fits(b, '844×390 chọn bạn đánh đôi');
      await press(b, button(b, 'Đăng ký')); await said(b, 'Đã đăng ký.');
      check('đăng ký đôi với người cùng câu lạc bộ', (await text(b)).includes(nameOf(2) + ' + ' + nameOf(7)));
      // Danh sách nhiều trang.
      for (let n = 0; n < 7; n++) await make({ name: 'Giải phụ ' + n });
      await section(b, 'Giải đấu'); await see(b, 'Trang 1/2'); await fits(b, '844×390 danh sách');
      await shot(b, 'danh-sach-844x390');
      await press(b, button(b, 'Trang sau')); await see(b, 'Trang 2/2');

      // --- rời mục thì thôi hỏi; trang ẩn thì thôi hỏi ---
      let asked = 0; b.on('request', r => { if (r.url().includes('/badminton/api/tournaments')) asked++; });
      await b.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); });
      await b.waitForTimeout(11000); const hidden = asked;
      await b.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await b.waitForTimeout(500); const back = asked;
      await section(b, 'Hồ sơ online'); asked = 0; await b.waitForTimeout(11000);
      check('trang ẩn: không hỏi; hiện lại hỏi ngay; rời mục: thôi hỏi', hidden === 0 && back === 1 && asked === 0, [hidden, back, asked]);
      const fine = /^(404|409|400|403) .*\/badminton\/api\/|ERR_FAILED/;
      for (const [n, p] of pages.entries()) { const noise = p.errors.filter(e => !fine.test(e)); check(`trang ${n + 1}: không lỗi`, !noise.length, noise); }
    } catch (error) {
      for (const [n, p] of pages.entries()) await shot(p, 'loi-' + n, true);
      throw error;
    }
  });
} catch (error) { wrong.push(String(error)); report['dừng giữa chừng'] = String(error.stack).slice(0, 900); console.log(error.stack); }
finally { server.kill('SIGTERM'); api.close(); await rm(dir, { recursive: true }); }
await writeFile(path.join(HERE, 'g04.json'), JSON.stringify(report, null, 1) + '\n');
if (wrong.length) { console.log('HỎNG:', wrong); process.exitCode = 1; }

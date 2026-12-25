// Đi đúng các bước của G03-01, 02, 03, 05. Chạy từ gốc repo sau khi build máy chủ; SERVER_DIR, PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README.
// Máy chủ trận thật (SERVER_DIR, mặc định dist-server), API Jbam giả. Cảm ứng là giả lập của Chrome.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const HERE = 'production/qa/evidence/G03/2026-12-25', out = name => ({ path: path.join(HERE, name), type: 'jpeg', quality: 82 });
const API = 5921, MATCH = 5922, dir = await mkdtemp(path.join(tmpdir(), 'g03-')), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;

// Jbam giả: bốn người thử và hai người của câu lạc bộ khác.
const now = Date.now() / 1000 | 0, sign = id => ['e30', Buffer.from(JSON.stringify({ sub: id, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.');
const NAMES = { 1: 'Nguyễn Hoàng Ánh', 2: 'Bình', 3: 'Chi', 4: 'Dũng', 5: 'Én' }, people = Object.fromEntries(Object.keys(NAMES).map(Number).map(id => [sign(id), { id, name: NAMES[id], email: id + '@test', member: { avatar: null } }]));
const api = http(async (q, r) => {
  let text = ''; for await (const part of q) text += part;
  const login = q.url === '/api/login', token = login ? sign(parseInt(JSON.parse(text).email)) : (q.headers.authorization ?? '').slice(7), user = people[token];
  const send = (status, data) => { r.writeHead(status, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: status < 400, message: '', data })); };
  if (!user) return send(401, null);
  send(200, login ? { access_token: token, user } : q.url.includes('/people/') ? { data: [], has_more: false } : q.url === '/api/me/game-progress' ? { version: 0, data: null } : q.url.startsWith('/api/me') ? user : []);
}).listen(API, '127.0.0.1');
let server;
/** Khởi động; trả về false nếu máy chủ tự dừng. */
const boot = async db => {
  let logs = '';
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(process.env.SERVER_DIR ?? 'dist-server', 'main.js')], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${API}/api`, GAME_DB_FILE: path.join(dir, db) }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', d => { logs += d; }); server.stderr.on('data', d => { logs += d; });
  for (let n = 0; !logs.includes('listening'); n++) { if (server.exitCode !== null) return logs; if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
  return true;
};
const halt = () => new Promise(done => { server.once('exit', done); server.kill('SIGTERM'); });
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
const main = p => p.locator('.jb-hub-body').innerText();
const said = (p, text) => p.locator('.jb-hub .jb-online-notice').getByText(text).waitFor();
const CLUB = 'Shuttle-17';
/** Máy chủ mới với tệp dữ liệu trống cho mỗi ca; đóng các trang của ca trước để nhẹ máy. */
const pages = [], fresh = async name => { for (const p of pages.splice(0)) await p.context().close(); if (server) await halt(); await boot(name + '.db'); };
const found = async (name, owner, ...members) => {
  const id = (await raw(owner, 'POST', '/clubs', { name }))[1].club.id;
  for (const m of members) { await raw(m, 'PUT', `/clubs/${id}/request`); await raw(owner, 'PUT', `/clubs/${id}/members/${m}`); }
  return id;
};
const roles = async id => (await raw(id, 'GET', '/clubs/mine'))[1].club?.members.map(m => [m.id, m.role]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const click = l => l.click(), tap = l => l.tap();
const line = (p, name) => p.locator('.jb-club-list li').filter({ hasText: name });
const button = (p, name) => p.locator('.jb-hub-body').getByRole('button', { name, exact: true });
const sure = async (p, press, name) => press(p.getByRole('alertdialog').getByRole('button', { name, exact: true }));
const chat = p => p.getByRole('textbox', { name: 'Tin nhắn' });
const send = async (p, text) => { await chat(p).fill(text); await p.keyboard.press('Enter'); await p.locator('.jb-channel-feed').getByText(text).waitFor(); };
const feed = async p => await p.locator('.jb-channel-feed').count() ? p.locator('.jb-channel-feed').innerText() : '';
try {
  await withGame(async open => {
    const enter = async (id, options = desktop) => { const p = await open(options), press = options === phone ? tap : click; pages.push(p); await signIn(p, press, id); await go(p, press, 'Câu lạc bộ'); return p; };

    // G03-01
    await fresh('g0301');
    let a = await enter(1), b = await enter(2, phone), c = await enter(3);
    await a.getByLabel('Tên mới').fill(CLUB); await a.keyboard.press('Enter'); await said(a, 'Đã lập');
    await b.getByLabel('Tên câu lạc bộ').fill(CLUB); await b.keyboard.press('Enter'); await line(b, CLUB).waitFor();
    await line(b, CLUB).getByRole('button', { name: 'Xin vào' }).dblclick(); await b.getByText('Yêu cầu của bạn').waitFor();
    const again = await raw(2, 'PUT', '/clubs/1/request');
    const one = (await raw(1, 'GET', '/clubs/mine'))[1].club;
    check('G03-01.1 A là chủ duy nhất', same(one.members.map(m => [m.id, m.role]), [[1, 'owner']]), one.members);
    check('G03-01.1 gửi hai lần: một yêu cầu chờ của B', again[0] === 200 && same(one.requests.map(r => r.id), [2]), one.requests);
    check('G03-01.1 B chưa xem được chat nội bộ', !await chat(b).count() && (await raw(2, 'GET', '/channels/1/messages'))[0] === 404);
    await b.screenshot(out('01-xin-vao-844x390.jpg'));
    await c.getByLabel('Tên câu lạc bộ').fill(CLUB); await c.keyboard.press('Enter'); await click(line(c, CLUB).getByRole('button', { name: 'Xin vào' })); await c.getByText('Yêu cầu của bạn').waitFor();
    await click(button(a, 'Làm mới')); await a.getByText('Yêu cầu vào (2)').waitFor();
    await click(line(a, 'Bình').getByRole('button', { name: 'Duyệt' })); await said(a, 'Bình đã vào');
    await click(line(a, 'Chi').getByRole('button', { name: 'Từ chối' })); await said(a, 'Đã từ chối Chi');
    const two = (await raw(1, 'GET', '/clubs/mine'))[1].club;
    check('G03-01.2 B là thành viên, một lần', same(two.members.map(m => [m.id, m.role]), [[1, 'owner'], [2, 'member']]) && await line(a, 'Bình').count() === 1, two.members);
    check('G03-01.2 C ở ngoài, không còn yêu cầu chờ', !two.requests.length && same((await raw(3, 'GET', '/clubs/mine'))[1], { club: null, requests: [] }) && !(await main(a)).includes('Chi'));
    await a.screenshot(out('01-duyet-1280x720.jpg'));

    // G03-02
    await fresh('g0302');
    await found(CLUB, 1, 2, 3); await raw(4, 'PUT', '/clubs/1/request');
    a = await enter(1); await click(line(a, 'Bình').getByRole('button', { name: 'Đặt quản lý' })); await said(a, 'đã là quản lý');
    b = await enter(2, phone); c = await enter(3);
    const tryC = await raw(3, 'PUT', '/clubs/1/members/4');
    check('G03-02.1 C không duyệt được', tryC[0] === 403 && !await button(c, 'Duyệt').count() && !(await main(c)).includes('Dũng'), tryC);
    await tap(line(b, 'Dũng').getByRole('button', { name: 'Duyệt' })); await said(b, 'Dũng đã vào');
    const tryB = await raw(2, 'PUT', '/clubs/1/owner', { account: 3 });
    check('G03-02.1 B duyệt được, không tự chuyển chủ; A vẫn là chủ', tryB[0] === 403 && !await button(b, 'Chuyển quyền chủ').count() && same((await roles(1))[0], [1, 'owner']), tryB);
    await click(button(a, 'Làm mới')); await click(line(a, 'Bình').getByRole('button', { name: 'Chuyển quyền chủ' })); await sure(a, click, 'Chuyển quyền'); await said(a, 'đã là chủ');
    for (const p of [a, b, c]) await p.context().close();
    a = await enter(1); b = await enter(2, phone); c = await enter(3);
    const after = await roles(1);
    check('G03-02.2 đăng nhập lại: B là chủ duy nhất, A là thành viên, C không đổi', same(after.slice(0, 1), [[2, 'owner']]) && same(after.filter(([, r]) => r !== 'member'), [[2, 'owner']]) && same(await roles(2), after) && same(await roles(3), after), after);
    check('G03-02.2 A mất nút của chủ, C không có thêm quyền', !await button(a, 'Giải tán câu lạc bộ').count() && !await button(a, 'Đặt quản lý').count() && !await button(c, 'Giải tán câu lạc bộ').count() && await button(b, 'Giải tán câu lạc bộ').count() === 1 && (await main(a)).includes('Thành viên · 4/50'));
    await b.screenshot(out('02-chu-moi-844x390.jpg'));

    // G03-03
    await fresh('g0303');
    await found(CLUB, 1, 2, 3);
    a = await enter(1); b = await enter(2, phone); c = await enter(3);
    const b2 = await enter(2), c2 = await enter(3, phone), others = { B: b, 'B máy 2': b2, C: c, 'C máy 2': c2 };
    await send(a, 'tin thử đầu tiên');
    for (const p of Object.values(others)) await p.getByText('tin thử đầu tiên').waitFor();
    check('G03-03 bốn máy của B và C đều nhận tin thử', true);
    await tap(button(b, 'Rời câu lạc bộ')); await sure(b, tap, 'Rời'); await said(b, 'Bạn đã rời');
    await click(button(a, 'Làm mới')); await line(a, 'Bình').waitFor({ state: 'detached' });
    await click(line(a, 'Chi').getByRole('button', { name: 'Đưa ra' })); await sure(a, click, 'Đưa ra'); await said(a, 'không còn trong');
    await send(a, 'tin sau khi loại');
    await a.waitForTimeout(4000);
    for (const [name, p] of Object.entries(others)) check(`G03-03.1 ${name}: không nhận tin mới, kênh đã đóng`, !(await main(p)).includes('tin sau khi loại') && !await p.locator('.jb-channel').count(), await main(p));
    check('G03-03.1 danh sách chỉ còn A', same(await roles(1), [[1, 'owner']]) && await a.locator('.jb-club-list li').count() === 1);
    await c.screenshot(out('03-C-bi-loai-1280x720.jpg'));
    for (const id of [2, 3]) {
      const tried = [await raw(id, 'POST', '/channels/1/messages', { text: 'cho vào', client: 'sau-khi-roi-' + id }), await raw(id, 'GET', '/channels/1/messages')];
      check(`G03-03.2 ${id === 2 ? 'B' : 'C'}: gửi và tải lịch sử đều 404`, tried.every(([s]) => s === 404), tried);
    }
    for (const [name, p] of [['B', b], ['C', c]]) {
      await p.reload({ timeout: 60000 }); await p.waitForFunction(() => window.__dev?.state().ready, null, { timeout: 60000 });
      const press = p === b ? tap : click;
      await press(p.locator('.jb-hub-open')); await go(p, press, 'Câu lạc bộ');
      check(`G03-03.2 ${name} tải lại: không còn kênh`, !await chat(p).count() && !(await main(p)).includes('tin thử'), await main(p));
    }
    b = await enter(2, phone); c = await enter(3);
    check('G03-03.2 đăng nhập lại: không kênh, không lịch sử', !await chat(b).count() && !await chat(c).count() && !(await feed(b) + await feed(c)).includes('tin'));
    check('G03-03.2 không tin nào của B, C vào câu lạc bộ', !(await feed(a)).includes('cho vào') && (await raw(1, 'GET', '/channels/1/messages'))[1].messages.every(m => m.author.id === 1));

    // G03-05
    await fresh('g0305');
    await found(CLUB, 1, 2); const y = await found('Đội Y', 4, 5);
    await raw(3, 'PUT', '/clubs/1/request');
    await raw(4, 'POST', `/channels/${y}/messages`, { text: 'tin của Đội Y', client: 'tin-doi-y-1' });
    const asked = await raw(4, 'POST', '/friendlies', { club: 1, format: 'singles', points: 21, people: [4] });
    check('G03-05 chuẩn bị: Đội Y có lời mời giao hữu đang chờ', asked[0] === 200 && asked[1].open.length === 1, asked);
    a = await enter(1); b = await enter(2, phone); c = await enter(3);
    await click(button(a, 'Giải tán câu lạc bộ')); await a.getByRole('alertdialog').waitFor();
    await a.screenshot(out('05-hoi-lai-1280x720.jpg'));
    await sure(a, click, 'Hủy');
    check('G03-05.1 hủy: còn tìm thấy, B còn trong danh sách', (await raw(3, 'GET', '/clubs?search=Shuttle'))[1].clubs.length === 1 && same(await roles(1), [[1, 'owner'], [2, 'member']]));
    await send(a, 'tin thử sau khi hủy'); await b.getByText('tin thử sau khi hủy').waitFor();
    check('G03-05.1 B nhận được tin thử', true);
    await click(button(a, 'Giải tán câu lạc bộ')); await sure(a, click, 'Giải tán hẳn'); await said(a, 'Đã giải tán');
    await b.reload({ timeout: 60000 }); await b.waitForFunction(() => window.__dev?.state().ready, null, { timeout: 60000 });
    await tap(b.locator('.jb-hub-open')); await go(b, tap, 'Câu lạc bộ'); await b.getByLabel('Tên mới').waitFor();
    await b.screenshot(out('05-B-tai-lai-844x390.jpg'));
    await click(button(c, 'Làm mới')); await c.getByText('Yêu cầu của bạn').waitFor({ state: 'detached' });
    check('G03-05.2 không còn nhận thành viên, không tìm thấy', (await raw(3, 'PUT', '/clubs/1/request'))[0] === 404 && !(await line(c, CLUB).count()) && !(await line(b, CLUB).count()));
    const left = (await raw(4, 'GET', '/friendlies'))[1];
    check('G03-05.2 lời mời (xin vào, giao hữu) hết hiệu lực', !left.open.length && !(await raw(3, 'GET', '/clubs/mine'))[1].requests.length && (await raw(4, 'PUT', '/friendlies/1/team', { people: [4] }))[1].error === 'friendly-over', left);
    check('G03-05.2 kênh ngừng hoạt động', !await chat(a).count() && !await chat(b).count() && (await raw(1, 'GET', '/channels/1/messages'))[0] === 404 && (await raw(2, 'POST', '/channels/1/messages', { text: 'còn không', client: 'sau-giai-tan' }))[0] === 404);
    const d = await enter(4);
    await d.getByText('tin của Đội Y').waitFor();
    check('G03-05.2 câu lạc bộ khác không đổi', same(await roles(4), [[4, 'owner'], [5, 'member']]));
    // Khu online hỏi quyền người vận hành; người thường nhận 404.
    const fine = /^404 .*\/(channels\/1\/messages|operator\/switches)$|ERR_FAILED/;
    const noise = [a, b, c, d].flatMap(p => p.errors).filter(e => !fine.test(e));
    check('G03-05 không lỗi trang', !noise.length, noise);
  });
} catch (error) { wrong.push(String(error)); report['dừng giữa chừng'] = String(error.stack).slice(0, 900); }
finally { if (server && server.exitCode === null) await halt(); api.close(); await rm(dir, { recursive: true }); }
console.log(JSON.stringify(report, null, 1));
if (wrong.length) { console.log('HỎNG:', wrong); process.exitCode = 1; }

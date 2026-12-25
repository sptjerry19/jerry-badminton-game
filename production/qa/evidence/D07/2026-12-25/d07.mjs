// D07 end to end: the real Jbam backend, the real match server and the game in Chrome, on one computer. See README.md here.
//   JBAM_BACKEND=<Laravel checkout> PLAYWRIGHT_CORE=<its index.mjs> node d07.mjs match|phone|social
// Everything a page sent and got is read from its own WebSocket; positions are those the match server reports.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { jbamStack, signIn } from '../../../../../scripts/jbam-stack.mjs';

const { JBAM_BACKEND, PLAYWRIGHT_CORE, OUT = import.meta.dirname } = process.env, part = process.argv[2];
const { chromium } = await import(pathToFileURL(PLAYWRIGHT_CORE));
const root = path.join(import.meta.dirname, '../../../../..'), results = [], started = performance.now();
const wait = ms => new Promise(done => setTimeout(done, ms));
async function until(what, test, ms = 15_000) {
  for (const end = performance.now() + ms; ;) { const value = await test(); if (value) return value; if (performance.now() > end) throw new Error(`not within ${ms} ms: ${what}`); await wait(50); }
}
const check = (id, what, ok, detail) => { results.push({ id, what, ok: Boolean(ok), ...(detail !== undefined && { detail }) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} · ${what}${detail === undefined ? '' : ' · ' + JSON.stringify(detail).slice(0, 600)}`); };
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 72 });
await mkdir(OUT, { recursive: true });

const VERSION = 4, CANCEL = 4096;
const stack = await jbamStack({ backend: JBAM_BACKEND, root, realtime: part === 'social' }), { users } = stack;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] }), pages = {};

/** A signed-in page in the lobby. `sent` and `got` hold the match socket's messages, without snapshots. */
async function open(name, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'vi-VN', ...options });
  await signIn(context, users[name]);
  // Jbam gives new accounts a random photo from this service; the pictures here do without.
  await context.route('https://i.pravatar.cc/**', route => route.abort());
  await context.addInitScript(() => { window.__sounds = []; const { start } = OscillatorNode.prototype, { setValueAtTime } = AudioParam.prototype, pitch = new WeakMap(); AudioParam.prototype.setValueAtTime = function (value, at) { pitch.set(this, value); return setValueAtTime.call(this, value, at); }; OscillatorNode.prototype.start = function (...a) { window.__sounds.push(pitch.get(this.frequency)); return start.apply(this, a); }; });
  const page = await context.newPage();
  Object.assign(page, { name, problems: [], sent: [], got: [], commands: new Map(), at: null });
  page.on('pageerror', error => page.problems.push(error.message));
  page.on('websocket', socket => {
    if (!socket.url().includes('/badminton/ws')) return;
    socket.on('framesent', ({ payload }) => { const m = JSON.parse(payload); if (m.type === 'input') for (const c of m.packet.commands) page.commands.set(c[0], c); else page.sent.push(m); });
    socket.on('framereceived', ({ payload }) => { const m = JSON.parse(payload); if (m.type === 'snapshot') { page.at = m.snapshot; } else page.got.push(m); });
  });
  await page.goto(stack.url); await page.locator('.jb-play-entry').waitFor({ timeout: 40_000 });
  return pages[name] = page;
}
const chats = page => page.got.filter(m => m.type === 'chat').map(m => m.text ?? m.phrase);
const press = (page, name) => page.getByRole('button', { name, exact: true }).and(page.locator(':visible')).first().click();
async function goOnline(page) { await page.locator('.jb-play-entry').click(); await page.locator('.jb-mode select').selectOption('room'); await page.locator('dialog .jb-match .jb-primary').click(); }
async function makeRoom(page) { await goOnline(page); await press(page, 'Tạo phòng'); return until('room code', async () => (await page.locator('.jb-online-code').innerText().catch(() => '')).trim()); }
async function joinRoom(page, code) { await goOnline(page); await page.locator('#jb-online-code').fill(code); await press(page, 'Vào phòng'); }
const onCourt = page => { let view; return until(`${page.name} on court`, async () => { view = await page.evaluate(() => window.__dev?.state().view); return view === 'play' && page.at; }, 90_000).catch(error => { throw new Error(`${error.message}, view ${view}, snapshot ${page.at?.tick}`); }); };

/** A player without a page: a hand-written client that says what it is told to, and loads and stands still in a match. */
async function client(user) {
  const socket = new WebSocket(stack.match + '/badminton/ws'), it = { got: [], say: m => socket.send(JSON.stringify(m)), close: () => socket.close() };
  let id = 0, token = null;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data); if (m.type !== 'snapshot') it.got.push(m);
    if (m.type === 'room' && m.room.state === 'waiting' && m.room.players.length > 1 && !m.room.players.find(p => p.id === user.id).ready) it.say({ type: 'ready', ready: true, rev: m.room.rev });
    if (m.type === 'room' && m.room.state === 'loading' && !m.room.players.find(p => p.id === user.id).load) it.say({ type: 'loaded', ok: true, rev: m.room.rev });
    if (m.type === 'start') { clearInterval(token); token = setInterval(() => { if (socket.readyState === 1) it.say({ type: 'input', packet: { v: 2, match: m.match, id: ++id, event: 0, commands: [] } }); }, 100); }
  };
  socket.onclose = () => clearInterval(token);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('match server refused the hand-written client')); });
  it.say({ type: 'hello', v: VERSION, token: user.token });
  await until('welcome', () => it.got.find(m => m.type === 'welcome' || m.type === 'error'));
  return it;
}
/** What reached the server from `page` since `from`: how it moved, and which buttons it pressed. */
const commandsSince = (page, from) => [...page.commands.values()].filter(c => c[0] > from);
const lastCommand = page => Math.max(0, ...page.commands.keys());
const place = page => page.evaluate(() => { const s = window.__dev.state(); return { pos: s.kai.pos, vel: s.kai.vel, grounded: s.kai.grounded, dive: s.kai.lungeDive }; });
const moved = (a, b) => Math.hypot(...a.pos.map((n, i) => n - b.pos[i]));
const typing = page => page.locator('.jb-chat.is-court .jb-chat-field').isVisible();
/** Boxes of visible elements, to see what covers what. */
const boxes = (page, selector) => page.locator(selector).evaluateAll(all => all.filter(e => e.checkVisibility({ visibilityProperty: true })).map(e => { const r = e.getBoundingClientRect(); return { what: e.className || e.tagName, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(r => r.w && r.h));
/** The middle third of the screen, where the players and the shuttle are. */
const middle = ({ width, height }) => ({ x: width / 3, y: 0, w: width / 3, h: height });
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const parts = {
  async match() {
    const [a, b, c] = [await open('A'), await open('B', { viewport: { width: 960, height: 540 } }), await open('C', { viewport: { width: 640, height: 360 } })];
    // D07-01 -------------------------------------------------------------------------------------------------------------
    const code = await makeRoom(a); await joinRoom(b, code);
    const field = page => page.locator('.jb-online-talk .jb-chat-field input');
    await field(a).waitFor(); await field(b).waitFor();
    let spy = await client(users.C);
    await field(a).fill('P-01'); await field(a).press('Enter');
    await until('P-01 at B', () => chats(b).includes('P-01'));
    for (const extra of [{}, { room: code }, { code }]) spy.say({ type: 'chat', text: 'kẻ lạ', ...extra });
    spy.say({ type: 'chat', phrase: 'nice' });
    await until('refusals', () => spy.got.filter(m => m.type === 'error').length >= 4); await wait(300);
    check('D07-01.1', 'P-01 tới A và B, mỗi người một lần', chats(a).join() === 'P-01' && chats(b).join() === 'P-01', { A: chats(a), B: chats(b) });
    check('D07-01.1', 'B thấy đúng một dòng trên màn hình', (await b.locator('.jb-online-talk .jb-chat-feed p').allInnerTexts()).join() === 'A: P-01');
    check('D07-01.1', 'C ở sảnh không nhận gì, gửi vào phòng bị từ chối', !spy.got.some(m => m.type === 'chat' || m.type === 'room') && spy.got.filter(m => m.type === 'error').every(m => m.code === 'bad-request'), spy.got);
    await field(a).fill('W'.repeat(140)); check('D07-01', 'Ô nhập dừng ở 100 ký tự', (await field(a).inputValue()).length === 100);
    await field(a).press('Enter'); await until('long line', () => chats(b).length === 2);
    await field(b).fill('<img src=x onerror=alert(1)> Được!'); await field(b).press('Enter'); await until('markup', () => chats(a).length === 3);
    check('D07-01', 'Thẻ HTML hiện nguyên văn, không thành phần tử', await a.locator('.jb-online-talk .jb-chat-feed img').count() === 0 && (await a.locator('.jb-online-talk .jb-chat-feed p').last().innerText()).includes('<img'));
    await shot(a, '01-phong-cho');
    spy.say({ type: 'join', code, character: 'kai' }); await until('full', () => spy.got.some(m => m.code === 'room-full'));
    check('D07-01.1', 'C biết mã phòng cũng không vào được phòng đủ hai người', !spy.got.some(m => m.type === 'room')); spy.close();
    // B leaves; A keeps the room and says something.
    await press(b, 'Rời phòng'); await until('A alone', () => a.got.filter(m => m.type === 'room').at(-1).room.players.length === 1);
    const before = b.got.length, limit = 11_000; await wait(limit);
    // The field is hidden while nobody else is there, so A's own client says it.
    await a.evaluate(() => { const form = document.querySelector('.jb-online-talk .jb-chat-field'); form.querySelector('input').value = 'P-02'; form.requestSubmit(); });
    await until('P-02 at A', () => chats(a).includes('P-02')); await wait(700);
    check('D07-01.2', 'P-02 tới A; B đã rời nên không nhận gì của phòng', !chats(b).includes('P-02') && !b.got.slice(before).some(m => m.type === 'chat' || m.type === 'room'), { A: chats(a).at(-1), B: b.got.slice(before) });
    check('D07-01.2', 'Màn hình B không còn dòng nào của phòng', !(await b.locator('body').innerText()).includes('P-0'));
    // D07-03 -------------------------------------------------------------------------------------------------------------
    await b.locator('#jb-online-code').fill(code); await press(b, 'Vào phòng');
    await until('B back', () => a.got.filter(m => m.type === 'room').at(-1).room.players.length === 2);
    const codeC = await makeRoom(c), other = await client(users.Admin); other.say({ type: 'join', code: codeC, character: 'mai' });
    await c.getByRole('button', { name: 'Sẵn sàng', exact: true }).click();
    for (const page of [a, b]) await page.getByRole('button', { name: 'Sẵn sàng', exact: true }).click();
    await Promise.all([a, b, c].map(async page => { const t = performance.now(); await onCourt(page); console.log(page.name, 'on court after', Math.round(performance.now() - t), 'ms'); })); await wait(1500);
    check('D07-03', 'A–B và C–Admin ở hai trận khác nhau', a.at.phase === 'serving' && c.at.phase === 'serving' && a.at.match !== c.at.match);
    const base = { a: chats(a).length, b: chats(b).length };
    // Hold W and open the field while it is down: the player has to stop although the key is still held.
    let from = lastCommand(a); const start = await place(a);
    await a.keyboard.down('w'); await wait(250); await a.keyboard.press('Enter'); await until('field', () => typing(a)); await wait(500);
    const stopped = await place(a), openedAt = lastCommand(a); await wait(300);
    check('D07-03', 'Đang giữ W mà mở ô nhập: nhân vật dừng dù phím vẫn giữ', moved(start, stopped) > .05 && moved(stopped, await place(a)) < .001, { diChuyen: moved(start, stopped).toFixed(3) });
    await a.keyboard.up('w');
    // Real key presses, Vietnamese by way of an input method that composes (Windows and macOS Telex, phones).
    from = lastCommand(a); const p0 = await place(a), cdp = await a.context().newCDPSession(a);
    const compose = async steps => { for (const text of steps) { await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 229, key: 'Process', code: 'Key' + text.at(-1).normalize('NFD')[0].toUpperCase() }); await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length }); await wait(20); } };
    await a.keyboard.type('WASD Q E ', { delay: 30 });
    await compose(['b', 'bo', 'bỏ']);
    // The Enter that only accepts the word.
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 229, key: 'Enter', code: 'Enter' }); await wait(200);
    check('D07-03.1', 'Enter của bộ gõ khi đang ghép chữ không gửi tin, ô nhập vẫn mở', await typing(a) && chats(b).length === base.b);
    await cdp.send('Input.insertText', { text: 'bỏ' }); await a.keyboard.press('Space');
    await compose(['n', 'nh', 'nho', 'nhỏ']); await cdp.send('Input.insertText', { text: 'nhỏ' });
    const typed = await a.locator('.jb-chat.is-court input').inputValue(); await wait(300);
    await shot(a, '02-dang-go'); const p1 = await place(a);
    // Boxes while the field is open.
    const size = a.viewportSize(), centre = middle(size);
    check('D07-03', 'Ô nhập không che phần giữa sân (1280×720)', !(await boxes(a, '.jb-chat.is-court')).some(r => hit(r, centre)), await boxes(a, '.jb-chat.is-court'));
    await a.keyboard.press('Enter'); await until('text at B', () => chats(b).length > base.b); await wait(800);
    const sentWhile = commandsSince(a, from), p2 = await place(a), line = 'WASD Q E bỏ nhỏ';
    check('D07-03.1', 'Ô nhập có đúng câu đã gõ', typed === line, typed);
    check('D07-03.1', 'Khi gõ và gửi, máy chủ không nhận lệnh chạy, nhảy, đập hay lao nào', sentWhile.every(w => !w[3] && !w[4] && !(w[8] & ~CANCEL)), { lenh: sentWhile.length, khac0: sentWhile.filter(w => w[3] || w[4] || w[8]).slice(0, 5) });
    check('D07-03.1', 'A đứng yên trước, trong và sau khi gõ', moved(p0, p1) < .001 && moved(p0, p2) < .001 && p2.grounded, { truoc: p0.pos, khiGo: p1.pos, sau: p2.pos });
    check('D07-03.1', 'B nhận đúng câu, đúng một lần', chats(b).slice(base.b).join('|') === line && chats(a).slice(base.a).join('|') === line, chats(b).slice(base.b));
    check('D07-03.1', 'B thấy câu trên sân', (await b.locator('.jb-chat.is-court .jb-chat-feed p').allInnerTexts()).join() === 'A: ' + line); await shot(b, '03-doi-thu-thay');
    check('D07-03.1', 'C ở trận khác không nhận gì', chats(c).length === 0 && !other.got.some(m => m.type === 'chat'));
    // Step 2: close, hold W, release.
    await a.keyboard.press('Enter'); await until('open', () => typing(a)); await a.keyboard.type('nháp wasd'); await a.keyboard.press('Escape'); await until('closed', async () => !await typing(a)); await wait(300);
    check('D07-03.2', 'Esc đóng ô nhập, bỏ chữ, vẫn ở trong trận', await a.evaluate(() => window.__dev.state().view === 'play') && chats(b).length === base.b + 1);
    from = lastCommand(a); const q0 = await place(a); await a.keyboard.down('w'); await wait(350); const q1 = await place(a); await a.keyboard.up('w'); await wait(700); const q2 = await place(a); await wait(500); const q3 = await place(a);
    const walk = commandsSince(a, from), turns = walk.map(w => Math.sign(w[4])).filter((n, i, all) => n !== all[i - 1]);
    check('D07-03.2', 'Giữ rồi thả W: chạy tới một lần, dừng một lần', q1.pos[2] < q0.pos[2] - .05 && moved(q2, q3) < .001 && turns.filter(Boolean).length === 1 && turns.at(-1) === 0, { z: [q0, q1, q2, q3].map(p => +p.pos[2].toFixed(3)), doiHuong: turns });
    check('D07-03.2', 'Không có lệnh cũ nào phát lại (ngang, nhảy, lao, đánh)', walk.every(w => !w[3] && !(w[8] & ~CANCEL)), walk.filter(w => w[3] || w[8]).slice(0, 5));
    // An editor-style input method (UniKey) rewrites with Backspace instead of composing.
    await a.keyboard.press('Enter'); await a.keyboard.type('bor', { delay: 20 }); for (let i = 0; i < 2; i++) await a.keyboard.press('Backspace'); await a.keyboard.insertText('ỏ');
    check('D07-03', 'Bộ gõ kiểu xóa rồi chèn (UniKey) cho đúng chữ', await a.locator('.jb-chat.is-court input').inputValue() === 'bỏ');
    // A press on the court ends the typing and keeps the draft.
    await a.mouse.click(640, 420); await until('closed by press', async () => !await typing(a)); await a.keyboard.press('Enter');
    check('D07-03', 'Bấm ra sân thì đóng, mở lại vẫn còn chữ đang viết', await a.locator('.jb-chat.is-court input').inputValue() === 'bỏ' && chats(b).length === base.b + 1);
    await a.keyboard.press('Escape');
    // D07-04, D07-05 -----------------------------------------------------------------------------------------------------
    await wait(10_500); const quick = chats(b).length;
    await a.keyboard.press('Digit1'); await until('phrase', () => chats(b).length === quick + 1); await a.keyboard.press('Digit2');
    await a.keyboard.press('Enter'); await a.keyboard.type('chữ thứ ba'); await a.keyboard.press('Enter');
    await a.keyboard.press('Enter'); await a.keyboard.type('chữ thứ tư'); await a.keyboard.press('Enter');
    await until('limited', () => a.got.some(m => m.type === 'chat-refused')); await wait(400);
    check('D07-05.1', 'Quick Chat và chữ tự do dùng chung giới hạn: 3 tin tới B, tin thứ 4 bị chặn', chats(b).length === quick + 3 && !chats(b).includes('chữ thứ tư'), chats(b).slice(quick));
    check('D07-05.1', 'A thấy lời báo gửi quá nhanh', (await a.locator('.jb-chat.is-court .is-refused').innerText()).includes('nhanh quá')); await shot(a, '04-gui-qua-nhanh');
    await wait(11_000); await a.keyboard.press('Digit3'); await until('after the limit', () => chats(b).length > quick + 3); await wait(500);
    check('D07-05.2', 'Sau 11 giây, tin mới hiện một lần, tin bị chặn không tự gửi lại', chats(b).length === quick + 4 && !chats(b).includes('chữ thứ tư'), chats(b).slice(quick));
    other.close();
  },
  async phone() {
    const phone = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
    const [a, b] = [await open('A', phone), await open('B', { viewport: { width: 960, height: 540 } })];
    // The page's own session, to show a result without playing eleven points.
    await a.evaluate(async () => { const { OnlineSession } = await import('/badminton/src/online/OnlineSession.ts'), { patch } = OnlineSession.prototype; OnlineSession.prototype.patch = function (change) { window.__session = this; return patch.call(this, change); }; });
    const code = await makeRoom(a); await joinRoom(b, code);
    const talk = a.locator('.jb-online-talk .jb-chat-field input'); await talk.waitFor(); await b.locator('.jb-online-talk .jb-chat-field input').waitFor();
    await talk.fill('Điện thoại nhắn thử'); await talk.press('Enter'); await until('text at B', () => chats(b).length === 1);
    const long = 'Chữ có dấu, đủ một trăm ký tự để xem dòng dài nhất nằm ở đâu trên màn hình nhỏ của điện thoại nhé!!'.slice(0, 100);
    for (let i = 0; i < 2; i++) { await b.locator('.jb-online-talk input').fill(long); await b.locator('.jb-online-talk input').press('Enter'); }
    await until('three lines', () => chats(a).length === 3); await shot(a, '05-phong-cho-844');
    for (const page of [a, b]) await page.getByRole('button', { name: 'Sẵn sàng', exact: true }).click();
    await Promise.all([a, b].map(onCourt)); await wait(1500);
    const pad = await boxes(a, '.jb-pad button[data-role]:not([data-role=move]):not([data-role=aim]), .jb-pad [data-role=move] > *'), size = a.viewportSize(), centre = middle(size);
    const covers = async what => { const all = await boxes(a, '.jb-chat.is-court :is(button, input, p)'), bad = all.filter(r => hit(r, centre) || pad.some(p => hit(r, p))); check('D07-03', what, !bad.length, bad.length ? { bad, pad, centre } : undefined); };
    const cdp = await a.context().newCDPSession(a), touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    // Quick Chat by touch.
    await wait(9000); let n = chats(b).length;
    await a.locator('.jb-chat.is-court .jb-chat-toggle').tap(); await shot(a, '06-cau-co-san-844'); await covers('Các câu có sẵn không che giữa sân hay nút cảm ứng (844×390)');
    await a.locator('.jb-chat.is-court .jb-chat-phrases button').first().tap(); await until('phrase', () => chats(b).length === n + 1);
    check('D07-04', 'Chạm một câu Quick Chat trên điện thoại (giả lập): B nhận một lần', chats(b).length === n + 1, chats(b).slice(n));
    // One thumb keeps running while the other opens the field.
    const stick = (await boxes(a, '.jb-pad [data-role=move]'))[0], thumb = { x: stick.x + stick.w / 2, y: stick.y + stick.h * .6, id: 1 };
    const p0 = await place(a); await touch('touchStart', thumb); await touch('touchMove', { ...thumb, y: thumb.y - 40 }); await wait(300); const p1 = await place(a);
    const tapWith = async selector => { const r = await a.locator(selector).boundingBox(), finger = { x: r.x + r.width / 2, y: r.y + r.height / 2, id: 2 }; await touch('touchStart', { ...thumb, y: thumb.y - 40 }, finger); /* Lists the finger that is lifted. */ await touch('touchEnd', finger); await wait(120); };
    await tapWith('.jb-chat.is-court .jb-chat-toggle'); await tapWith('.jb-chat.is-court .jb-chat-write'); await until('field', () => typing(a)); await wait(500); const p2 = await place(a); await wait(300); const p3 = await place(a);
    check('D07-03', 'Đang giữ cần chạy mà mở ô nhập bằng ngón kia: nhân vật dừng', moved(p0, p1) > .05 && moved(p2, p3) < .001, { diChuyen: moved(p0, p1).toFixed(3) });
    await touch('touchEnd', { ...thumb, y: thumb.y - 40 });
    check('D07-03', 'Ô nhập có con trỏ ngay sau khi chạm "Viết tin"', await a.evaluate(() => document.activeElement?.matches('.jb-chat-field input')));
    const from = lastCommand(a); n = chats(b).length; await a.keyboard.insertText('wasd bỏ nhỏ'); await shot(a, '07-dang-go-844'); await covers('Ô nhập không che giữa sân hay nút cảm ứng (844×390)');
    await a.locator('.jb-chat.is-court .jb-chat-submit').tap(); await until('text', () => chats(b).length === n + 1); await wait(600);
    check('D07-03', 'Chạm "Gửi": B nhận đúng câu một lần, A không nhúc nhích', chats(b).slice(n).join() === 'wasd bỏ nhỏ' && moved(p3, await place(a)) < .001 && commandsSince(a, from).every(w => !w[3] && !w[4] && !(w[8] & ~CANCEL)));
    // Three of the longest lines at once.
    await wait(5000); n = chats(a).length; await b.bringToFront(); for (let i = 0; i < 3; i++) { await b.keyboard.press('Enter'); await b.keyboard.insertText(long); await b.keyboard.press('Enter'); } await a.bringToFront();
    await until('long lines', () => chats(a).length >= n + 3); await wait(200); await shot(a, '08-ba-dong-dai-844'); await covers('Ba dòng dài nhất gửi liền nhau không che giữa sân hay nút cảm ứng (844×390)');
    await a.locator('.jb-chat.is-court .jb-chat-toggle').tap(); await covers('Các câu có sẵn mở cùng lúc với dòng dài cũng không che (844×390)'); await a.locator('.jb-chat.is-court .jb-chat-write').tap(); await until('field', () => typing(a)); await shot(a, '09-dong-dai-va-o-nhap-844'); await covers('Ô nhập cùng các dòng dài nhất không che giữa sân hay nút cảm ứng (844×390)');
    await a.touchscreen.tap(422, 200); await until('closed', async () => !await typing(a));
    // The pause menu of an online match, which goes on behind it.
    await wait(6000); await a.locator('.jb-pause').tap(); const menu = a.locator('.jb-card .jb-chat-field input'); await menu.waitFor(); const at = await place(a), last = lastCommand(a); n = chats(b).length;
    await menu.fill('wasd từ bảng tạm dừng'); await menu.press('Enter'); await until('text from the menu', () => chats(b).length === n + 1); await wait(400); await shot(a, '10-tam-dung-844');
    const newest = await a.locator('.jb-card .jb-chat-feed p').last().boundingBox(); check('D07-03', 'Bảng tạm dừng: dòng mới nhất nằm trong màn hình 844×390', newest && newest.y + newest.height <= 385, newest);
    check('D07-03', 'Nhắn từ bảng tạm dừng: B nhận một lần, A đứng yên', chats(b).at(-1) === 'wasd từ bảng tạm dừng' && moved(at, await place(a)) < .001 && commandsSince(a, last).every(w => !w[3] && !w[4] && !(w[8] & ~CANCEL)));
    // Layout of the result: a made-up result in this page only.
    await a.evaluate(() => { const s = window.__session, { room } = s.state; s.patch({ room: { ...room, state: 'over', result: { winner: 'near', score: { near: 11, far: 7 } } }, matchNo: s.state.matchNo }); });
    await a.locator('[data-screen=over]').waitFor(); await wait(6000); n = chats(a).length; await b.keyboard.press('Enter'); await b.keyboard.insertText(long); await b.keyboard.press('Enter'); await until('line on result', () => chats(a).length > n); await wait(200);
    await shot(a, '11-ket-qua-844'); const buttons = (await boxes(a, '[data-screen=over] .jb-online-row button, [data-screen=over] .jb-chat-field *'));
    check('D07-01', 'Màn kết quả (trạng thái dựng tay): ô nhập và nút Đấu lại đều nằm trong màn hình 844×390', buttons.length >= 4 && buttons.every(r => r.y >= 0 && r.y + r.h <= 390 && r.x >= 0 && r.x + r.w <= 844), buttons);
  },
  async social() {
    const [a, b, c] = [await open('A'), await open('B'), await open('C', { viewport: { width: 960, height: 540 } })], { A, B, C, Admin } = users;
    await stack.call('POST', `/profiles/${B.id}/relationship`, { action: 'request' }, A); await stack.call('POST', `/profiles/${A.id}/relationship`, { action: 'accept' }, B);
    const sounds = page => page.evaluate(() => window.__sounds.filter(f => f === 660).length), drawer = page => page.locator('.jb-social-drawer:visible, .jb-community-drawer:visible').first();
    const badge = async page => (await page.locator('.jb-messages').innerText()).trim();
    for (const page of [b, c]) await page.mouse.click(5, 5);
    // D07-02.1 -----------------------------------------------------------------------------------------------------------
    await a.locator('.jb-friends').click(); await a.getByRole('button', { name: 'Nhắn tin', exact: true }).first().click();
    const box = a.locator('.jb-chat-composer textarea'), say = async text => { await box.fill(text); await box.press('Enter'); await a.locator('.jb-chat-rows .jb-bubble.is-mine', { hasText: text }).first().waitFor(); };
    await box.waitFor(); await wait(1500); const quiet = await sounds(b);
    await say('Tin số 1'); await until('sound at B', async () => await sounds(b) > quiet, 12_000).catch(() => {}); await wait(1500);
    check('D07-02.1', 'B có đúng một tiếng báo và dấu tin mới', await sounds(b) === quiet + 1 && (await badge(b)).includes('1'), { tieng: await sounds(b) - quiet, dau: await badge(b) });
    check('D07-02.1', 'C không có tiếng, không có dấu tin mới', await sounds(c) === 0 && !/\d/.test(await badge(c)), await badge(c));
    await b.locator('.jb-messages').click(); const bell = b.locator('.jb-sound'); await bell.waitFor(); await b.locator('.jb-conversation').first().waitFor(); await shot(b, '12-tin-nhan');
    await bell.click(); check('D07-02.1', 'Một lần bấm là tắt âm báo', await bell.getAttribute('aria-pressed') === 'false');
    await b.locator('.jb-conversation').first().click(); await b.locator('.jb-bubble', { hasText: 'Tin số 1' }).waitFor(); await until('read', async () => !/\d/.test(await badge(b)));
    await b.reload(); await b.locator('.jb-play-entry').waitFor(); await b.mouse.click(5, 5); await wait(2500);
    await say('Tin số 2'); await until('badge at B', async () => /1/.test(await badge(b)), 12_000); await wait(1500);
    check('D07-02.1', 'Tải lại trang vẫn tắt: tin thứ hai tới mà không có tiếng', await sounds(b) === 0);
    await b.locator('.jb-messages').click(); await bell.waitFor(); check('D07-02.1', 'Nút vẫn ở trạng thái tắt sau khi tải lại', await bell.getAttribute('aria-pressed') === 'false');
    await b.locator('.jb-conversation').first().click(); await b.locator('.jb-bubble', { hasText: 'Tin số 2' }).waitFor();
    check('D07-02.1', 'B đọc được mỗi tin đúng một lần', await b.locator('.jb-bubble', { hasText: 'Tin số' }).count() === 2);
    await c.locator('.jb-messages').click(); await wait(1500);
    const chat = (await stack.query('select id from conversations'))[0].id, peek = await stack.call('GET', `/conversations/${chat}/messages`, null, C);
    check('D07-02.1', 'C không thấy cuộc trò chuyện, hỏi thẳng máy chủ cũng bị từ chối', await c.locator('.jb-conversation').count() === 0 && peek.status >= 400, peek.status);
    // D07-02.2 -----------------------------------------------------------------------------------------------------------
    await b.reload(); await b.locator('.jb-play-entry').waitFor(); await b.locator('.jb-messages').click(); await bell.waitFor(); await bell.click(); await b.keyboard.press('Escape'); await b.mouse.click(5, 5); await wait(2000);
    const loud = await sounds(b), blocked = await stack.call('POST', `/profiles/${A.id}/relationship`, { action: 'block' }, B);
    await box.fill('Tin sau khi bị chặn').catch(() => {}); await box.press('Enter').catch(() => {}); await wait(3000);
    const direct = await stack.call('POST', `/conversations/${chat}/messages`, { body: 'Tin gửi thẳng sau khi bị chặn', client_message_id: crypto.randomUUID() }, A);
    check('D07-02.2', 'Bị chặn rồi thì A không gửi được, kể cả gọi thẳng máy chủ', blocked.status === 200 && direct.status === 403, { chan: blocked.status, gui: direct.status });
    const bar = page => page.locator('.jb-chat-bar').first().innerText(); await until('bar at A', () => a.locator('.jb-chat-bar').count());
    check('D07-02.2', 'A chỉ thấy là không gửi được, không được báo là bị chặn', !/chặn/i.test(await bar(a)), await bar(a));
    await shot(a, '13-bi-chan'); check('D07-02.2', 'Âm báo của B đang bật mà không kêu, không có dấu tin mới', await bell.count() > 0 && await sounds(b) === loud && !/\d/.test(await badge(b)), { tieng: await sounds(b) - loud, dau: await badge(b) });
    await b.locator('.jb-messages').click(); await b.locator('.jb-conversation').first().click(); await b.locator('.jb-bubble', { hasText: 'Tin số 2' }).waitFor(); await wait(1000);
    check('D07-02.2', 'B mở lại cuộc trò chuyện: không có tin mới của A', await b.locator('.jb-bubble').count() === 2 && !(await drawer(b).innerText()).includes('sau khi bị chặn'));
    check('D07-02.2', 'Kho dữ liệu cũng không có tin sau khi chặn', (await stack.query("select count(*) n from messages where body like '%bị chặn%'"))[0].n === '0');
    check('D07-02.2', 'B thấy rõ mình đã chặn A, có nút bỏ chặn', (await bar(b)).includes('Bạn đã chặn A'), await bar(b)); await shot(b, '18-nguoi-chan');
    await b.getByRole('button', { name: 'Bỏ chặn', exact: true }).click(); await b.locator('.jb-chat-composer').waitFor();
    const again = await stack.call('POST', `/conversations/${chat}/messages`, { body: 'Tin số 3', client_message_id: crypto.randomUUID() }, A); await b.keyboard.press('Escape'); await b.keyboard.press('Escape');
    if (again.status < 300) { await until('sound after unblocking', async () => await sounds(b) > loud, 12_000).catch(() => {}); check('D07-02.2', 'Đối chứng: bỏ chặn rồi gửi thì B lại nghe tiếng báo', await sounds(b) > loud); }
    else check('D07-02.2', 'Đối chứng: bỏ chặn rồi gửi được', false, again);
    // D07-06.1 -----------------------------------------------------------------------------------------------------------
    const closed = await stack.call('GET', '/badminton/channel', null, A); check('D07-06', 'Mặc định kênh chung đóng với mọi người', closed.body.data?.access === false, closed.body.data);
    await stack.stopApi(); await stack.startApi({ BADMINTON_CHANNEL: 'group', BADMINTON_CHANNEL_MEMBERS: `${A.id},${B.id}` });
    const r = await open('Admin'), messages = async page => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); if (await page.locator('.jb-sound:visible').count()) await page.locator('.jb-messages').click(); await page.locator('.jb-messages').click(); await page.locator('[data-tab=all]').waitFor(); await wait(1200); };
    const tab = (page, name) => page.locator(`[data-tab=${name}]`), line = (page, text) => page.locator('.jb-channel-row', { hasText: text }), write = async (page, text) => { const input = page.locator('.jb-channel-composer input'); await input.fill(text); await input.press('Enter'); await line(page, text).waitFor(); };
    for (const page of [a, b, c, r]) await messages(page);
    const outside = await stack.call('GET', '/badminton/channel/messages', null, C);
    check('D07-06.1', 'A, B và người duyệt thấy kênh; C không thấy tab và bị máy chủ từ chối', await tab(a, 'channel').count() === 1 && await tab(b, 'channel').count() === 1 && await tab(r, 'channel').count() === 1 && await tab(c, 'channel').count() === 0 && outside.status === 403, outside.status);
    check('D07-06.1', 'Chỉ người duyệt có hàng đợi báo cáo', await tab(r, 'review').count() === 1 && await tab(a, 'review').count() === 0 && await tab(b, 'review').count() === 0);
    await tab(a, 'channel').click(); await tab(b, 'channel').click(); await write(a, 'Tin khác, không ai báo cáo'); await write(a, 'KENH-01 cần báo cáo');
    await line(b, 'KENH-01').waitFor({ timeout: 12_000 }); await line(b, 'KENH-01').locator('.jb-channel-report').click(); await b.locator('.jb-channel-reasons').waitFor(); await shot(b, '14-kenh-bao-cao');
    await b.locator('.jb-channel-reasons button', { hasText: 'Spam' }).click(); await b.locator('.jb-channel-row', { hasText: 'Bạn đã báo cáo' }).waitFor();
    // A second report, on the other message, has to stay as it is.
    const rows = await stack.query('select id, user_id, body from badminton_messages order by id'), other = rows[0], marked = rows[1];
    await stack.call('POST', `/badminton/channel/messages/${other.id}/report`, { reason: 'Nội dung không phù hợp' }, B);
    await tab(r, 'review').click(); const card = r.locator('.jb-channel-card', { hasText: 'KENH-01' }); await card.waitFor(); await shot(r, '15-hang-doi-duyet');
    const text = (await card.innerText()).replace(/\s+/g, ' ');
    check('D07-06.1', 'Báo cáo có đúng mã tin, tác giả và lý do', text.includes(`Tin #${marked.id} của A`) && text.includes('Spam') && text.includes('B báo cáo') && marked.user_id === String(A.id), text);
    await card.getByRole('button', { name: 'Ẩn tin' }).click(); await card.waitFor({ state: 'detached' });
    const reports = await stack.query("select r.subject_id, r.status, m.hidden_by from reports r join badminton_messages m on m.id = r.subject_id where r.subject_type = 'badminton_message' order by r.subject_id");
    check('D07-06.1', 'Chỉ đúng báo cáo đó đổi trạng thái', reports.length === 2 && reports.find(x => x.subject_id === marked.id).status === 'reviewed' && reports.find(x => x.subject_id === marked.id).hidden_by === String(Admin.id) && reports.find(x => x.subject_id === other.id).status === 'pending', reports);
    await until('hidden at B', async () => await line(b, 'KENH-01').count() === 0, 12_000); check('D07-06.1', 'Tin bị ẩn biến khỏi kênh, tin kia còn nguyên', await line(b, 'Tin khác').count() === 1);
    // D07-06.2 -----------------------------------------------------------------------------------------------------------
    await stack.stopApi(); await stack.startApi({ BADMINTON_CHANNEL: 'open', BADMINTON_CHANNEL_MEMBERS: '' });
    await messages(c); await tab(c, 'channel').click(); await tab(r, 'channel').click(); await write(c, 'KENH-02 của C');
    await Promise.all([a, b, r].map(page => line(page, 'KENH-02').waitFor({ timeout: 12_000 }))); await wait(4500);
    check('D07-06.2', 'Mở cho mọi người: tin của C hiện đúng một lần ở A, B và C', (await Promise.all([a, b, c].map(page => line(page, 'KENH-02').count()))).join() === '1,1,1');
    const queue = await stack.call('GET', '/badminton/channel/reports', null, C), change = await stack.call('PATCH', '/badminton/channel/reports/1', { status: 'dismissed' }, C);
    check('D07-06.2', 'C không có tab duyệt; gọi thẳng máy chủ cũng bị từ chối', await tab(c, 'review').count() === 0 && queue.status === 403 && change.status === 403, [queue.status, change.status]);
    for (const [page, name, view] of [[c, '16-kenh-844', 'channel'], [r, '17-duyet-844', 'review']]) { await page.setViewportSize({ width: 844, height: 390 }); await tab(page, view).click(); await wait(1200); await shot(page, name); }
  },
};
try { await parts[part](); for (const page of Object.values(pages)) check('-', `trang ${page.name} không có lỗi JavaScript`, !page.problems.length, page.problems.length ? page.problems : undefined); }
catch (error) { check('-', 'script chạy hết', false, error.stack.slice(0, 900)); console.log(stack.logs.match?.slice(-800)); for (const page of Object.values(pages)) await shot(page, `fail-${part}-${page.name}`).catch(() => {}); }
finally {
  await browser.close(); await stack.stop();
  await writeFile(path.join(OUT, `ket-qua-${part}.json`), JSON.stringify({ part, seconds: Math.round((performance.now() - started) / 1000), results }, null, 1) + '\n');
  const failed = results.filter(r => !r.ok).length; console.log(`${part}: ${results.length - failed}/${results.length} ok, ${Math.round((performance.now() - started) / 1000)} s`); process.exitCode = failed ? 1 : 0;
}

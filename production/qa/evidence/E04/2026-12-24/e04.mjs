// Chạy từ gốc repo sau `npm run build:server`; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README.
// Bốn trang Chrome với bốn tài khoản, máy chủ trận thật (dist-server), API Jbam giả. PARTS chọn phần: guest,room,typing,match,lost,singles.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const out = name => path.join('production/qa/evidence/E04/2026-12-24', name), parts = (process.env.PARTS || 'guest,room,typing,match,lost,singles').split(',');
const API = Number(process.env.PORT) + 100, MATCH = API + 1, dir = await mkdtemp(path.join(tmpdir(), 'e04-')), wrong = [];
// Chạy đủ thì viết lại từ đầu; chạy vài phần thì chỉ thay kết quả của phần đó.
const report = process.env.PARTS ? await readFile(out('e04.json'), 'utf8').then(JSON.parse, () => ({})) : {};
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); console.log(ok ? 'đạt ' : 'HỎNG', name, ok ? '' : JSON.stringify(seen)); };
// Trận 11 điểm: thắng cách hai điểm, hoặc chạm 15 (MatchRules).
const finished = ({ near, far }) => { const top = Math.max(near, far), gap = Math.abs(near - far); return gap > 0 && (top === 15 || (top >= 11 && gap >= 2)); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;
const NAMES = ['Ánh', 'Bình', 'Chi', 'Dũng'], now = Date.now() / 1000 | 0;
const token = sub => ['e30', Buffer.from(JSON.stringify({ sub, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.');
const users = Object.fromEntries(NAMES.map((name, n) => [token(n + 1), { id: n + 1, name, email: `u${n + 1}@test` }]));
const api = http((q, r) => {
  const user = users[q.headers.authorization?.slice(7)], me = q.url.startsWith('/api/me');
  r.writeHead(user ? 200 : 401, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: Boolean(user), message: '', data: me ? user : [] }));
}).listen(API, '127.0.0.1');
await mkdir(path.join(dir, 'replays'));
const server = spawn(process.execPath, ['dist-server/main.js'], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${API}/api`, MATCH_HISTORY_FILE: path.join(dir, 'matches.jsonl'), MATCH_REPLAY_DIR: path.join(dir, 'replays'), GAME_DB_FILE: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
let logs = ''; server.stdout.on('data', d => { logs += d; });
for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const shot = (p, name) => p.screenshot({ path: out(name + '.jpg'), type: 'jpeg', quality: 82 });
const press = (p, name, exact = true) => p.locator('.jb-online').getByRole('button', { name, exact }).click();
const room = p => p.evaluate(() => { const { room, seat, problem } = window.__game.online.session.state; return { state: room?.state, seat, problem, result: room?.result && { winner: room.result.winner, score: room.result.score },
  players: room?.players.map(q => [q.seat, q.bot ? 'bot ' + q.bot : q.name, Boolean(q.ready)]) }; });
const until = (p, fn, arg, timeout = 45000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const state = (p, name, timeout) => until(p, name => window.__game.online.session.state.room?.state === name, name, timeout);
const onCourt = p => until(p, () => window.__game.view === 'play' && window.__game.online.match && window.__game.online.session.client?.latest, null, 45000);
const feed = (p, where) => p.locator(where + ' .jb-chat-feed p').allTextContents();
// Mọi nút của thẻ phải chạm tới được: trong thẻ (thẻ tự cuộn dọc) và không tràn ngang.
const spill = p => p.evaluate(() => { const card = document.querySelector('.jb-online-card'), c = card.getBoundingClientRect(); return [...card.querySelectorAll('button,select,input')].filter(b => b.offsetParent)
  .filter(b => { const r = b.getBoundingClientRect(); return r.left < c.left - 1 || r.right > c.right + 1 || r.height < 43 || b.scrollWidth > b.clientWidth + 2; }).map(b => (b.ariaLabel || b.textContent) + ' ' + JSON.stringify(b.getBoundingClientRect())); });
// Nút chính nằm trong khung nhìn mà không phải cuộn.
const inSight = (p, name) => p.locator('.jb-online').getByRole('button', { name, exact: true }).evaluate(b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
// Dòng chat mới nhất đọc được ngay: không phải cuộn thẻ hay danh sách, không bị gì che.
const newest = p => p.evaluate(() => { const l = [...document.querySelectorAll('.jb-online .jb-chat-feed p')].at(-1), r = l.getBoundingClientRect(); return { text: l.textContent, y: r.bottom, seen: l.contains(document.elementFromPoint(r.x + 5, r.bottom - 6)) }; });
const say = async (p, text) => { const f = p.locator('.jb-online .jb-chat-form input'); await f.fill(text); await f.press('Enter'); };
/** Một người nhắn, rồi xem dòng đó trên máy khác. */
const reads = async (from, p, text) => { await say(from, text); await p.locator('.jb-online .jb-chat-feed').getByText(text).waitFor({ state: 'attached' }); await p.waitForTimeout(150); const n = await newest(p); return { ...n, ok: n.seen && n.text.endsWith(text) }; };
// Trong trận: phần nhìn thấy của các dòng chat, số hàng của mỗi dòng, và nút gọi đồng đội nào bị đè.
const onLines = p => p.evaluate(() => { const box = n => n.getBoundingClientRect(), feed = document.querySelector('.jb-chat.is-court .jb-chat-feed'), f = box(feed), clip = getComputedStyle(feed).overflow !== 'visible', calls = [...document.querySelectorAll('.jb-calls button')], lines = [...feed.querySelectorAll('p')];
  const seen = lines.map(l => { const r = box(l); return { left: r.left, right: r.right, top: clip ? Math.max(r.top, f.top) : r.top, bottom: clip ? Math.min(r.bottom, f.bottom) : r.bottom }; }).filter(r => r.bottom - r.top > 1);
  return { lines: lines.length, visible: seen.length, rows: Math.max(...lines.map(l => Math.round(l.clientHeight / (1.3 * parseFloat(getComputedStyle(l).fontSize))))), covered: calls.filter(c => { const r = box(c); return seen.some(s => s.left < r.right && r.left < s.right && s.top < r.bottom && r.top < s.bottom); }).map(c => c.textContent) }; });
const auto = p => p.evaluate(async () => {
  const { AutoPlayer } = await import('/badminton/prototypes/match-server/AutoPlayer.ts'), g = window.__game, players = new WeakMap(); let seed = 7;
  window.__scores = [];
  g.stepOnline = () => {
    const { client, state } = g.online.session;
    if (!client?.latest) return;
    if (!players.has(client)) players.set(client, new AutoPlayer(client, state.side, seed++, state.room.format === 'doubles' ? state.seat : undefined));
    players.get(client).think();
    const s = client.latest.score, line = `${s.near}-${s.far}`; if (window.__scores.at(-1) !== line) window.__scores.push(line);
  };
});
const readyAll = async pages => { for (const p of pages) await press(p, 'Sẵn sàng'); await Promise.all(pages.map(onCourt)); };
try {
  await withGame(async (open, version) => {
    report.chrome = version;
    const pages = [];
    try {
    const member = async (options, who) => {
      const p = await open(options); p.setDefaultTimeout(45000);
      await p.evaluate(([t, u]) => { localStorage.setItem('bm_token', t); localStorage.setItem('bm_user', JSON.stringify(u)); }, [token(who), users[token(who)]]);
      await p.reload(); await until(p, () => window.__dev?.state().ready && window.__game?.social.session.user, null, 45000);
      p.errors.length = 0; pages.push(p);
      await p.evaluate(() => window.__game.online.open());
      return p;
    };
    const enter = async (p, code) => { await p.getByLabel('Có mã hoặc liên kết phòng?').fill(code); await press(p, 'Vào phòng'); await state(p, 'waiting'); };
    const small = { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 };
    if (parts.includes('guest')) {
      // --- chưa đăng nhập: từ menu online sang hồ sơ khách rồi quay lại ---
      const p = await open(desktop); p.setDefaultTimeout(20000); await p.evaluate(() => window.__game.online.open()); await press(p, 'Đăng nhập');
      await p.getByRole('button', { name: 'Hồ sơ khách trên máy này' }).click(); await until(p, () => window.__game.view === 'profiles');
      const ok = await p.locator('.jb-menu:not([hidden])').getByRole('button', { name: 'Quay lại', exact: true }).click({ timeout: 5000 }).then(() => until(p, () => window.__game.view === 'main' && document.querySelector('.jb-online').hidden)).then(() => true, e => String(e).slice(0, 400));
      check('từ menu online: mở hồ sơ khách rồi bấm được Quay lại', ok === true, ok); await p.context().close();
    }
    // Lần lượt, để máy ít bộ nhớ vẫn tải kịp.
    const online = parts.some(x => x !== 'guest'), a = online && await member(desktop, 1), b = online && await member(phone, 2), [c, d] = parts.some(x => x !== 'singles' && x !== 'guest') ? [await member(small, 3), await member(small, 4)] : [];
    const four = [a, b, c, d].filter(Boolean);
    if (four.length > 2) {
      // --- phòng chờ bốn chỗ ---
      await press(a, 'Đôi 2–2'); await press(a, 'Tạo phòng'); await state(a, 'waiting');
      const code = await a.evaluate(() => window.__game.online.session.state.room.code);
      await a.getByRole('button', { name: 'Thêm máy vào chỗ 3' }).click(); await a.getByLabel('Độ khó của máy ở chỗ 3').selectOption('hard');
      await until(a, () => window.__game.online.session.state.room.players.some(p => p.bot === 'hard'));
      await enter(b, code);
      check('E04-01: người mới vào chỗ trống, máy vẫn ở chỗ 3', JSON.stringify((await room(b)).players.map(p => p.slice(0, 2))) === JSON.stringify([['s1', 'Ánh'], ['s2', 'Bình'], ['s3', 'bot hard']]), await room(b));
      if (parts.includes('room')) {
        await press(b, 'Ngồi vào chỗ 4'); await until(b, () => window.__game.online.session.state.seat === 's4');
        await press(b, 'Xin đổi chỗ với Ánh');
        await a.getByText('Bình muốn đổi chỗ với bạn').waitFor(); await a.waitForTimeout(300);
        await shot(a, 'phong-cho-xin-doi-cho-1280x720'); await shot(b, 'phong-cho-844x390');
        check('phòng chờ 1280×720: không nút nào tràn', !(await spill(a)).length, await spill(a)); check('phòng chờ 844×390: không nút nào tràn', !(await spill(b)).length, await spill(b));
        const wide = await reads(b, a, 'Còn thiếu một người'), size = a.viewportSize(); await a.setViewportSize({ width: 844, height: 390 }); await a.waitForTimeout(300); const low = await newest(a); await shot(a, 'phong-cho-chat-844x390'); await a.setViewportSize(size);
        check('phòng chờ còn chỗ: tin mới đọc được ngay ở 1280×720 và 844×390', wide.ok && low.seen, [wide, low]);
        await press(a, 'Đồng ý'); await until(b, () => window.__game.online.session.state.seat === 's1'); await until(a, () => window.__game.online.session.state.seat === 's4');
        const [ra, rb] = [await room(a), await room(b)];
        check('E04-03: đổi chỗ xong hai máy thấy giống nhau, không ai còn sẵn sàng', ra.seat === 's4' && JSON.stringify(ra.players) === JSON.stringify(rb.players) && ra.players.every(p => p[1].startsWith('bot') || !p[2]), [ra, rb]);
        await press(a, 'Xin đổi chỗ với Bình'); await b.getByText('Ánh muốn đổi chỗ với bạn').waitFor(); await press(b, 'Từ chối');
        await a.getByText('Bình chưa muốn đổi chỗ').waitFor(); check('E04-03: từ chối thì giữ nguyên chỗ', (await room(a)).seat === 's4');
        // Bàn phím: sau khi đổi chỗ với máy, tiêu điểm vẫn ở trong thẻ.
        await a.getByRole('button', { name: 'Đổi chỗ với máy ở chỗ 3' }).focus(); await a.keyboard.press('Enter'); await until(a, () => window.__game.online.session.state.seat === 's3');
        check('bàn phím: tiêu điểm còn trong thẻ sau khi danh sách vẽ lại', await a.evaluate(() => document.querySelector('.jb-online-card').contains(document.activeElement)));
      }
      await enter(c, code); await enter(d, code);
      const seated = await room(a);
      check('E04-04: người thứ tư thay chỗ của máy, không còn máy', seated.players.length === 4 && seated.players.every(p => !p[1].startsWith('bot')), seated);
      // --- chat phòng ---
      await say(a, '  Chào   cả nhà <img src=x onerror=window.__xss=1><b>đậm</b> '); await say(b, 'Xin chào! 👋');
      for (const p of four) await p.locator('.jb-online .jb-chat-feed').getByText('Xin chào! 👋').waitFor();
      await a.waitForTimeout(500);
      const lines = (await Promise.all(four.map(p => feed(p, '.jb-online')))).map(l => l.filter(t => !t.includes('Còn thiếu')));
      check('D07-01: bốn máy nhận mỗi tin một lần, đúng thứ tự, chữ không thành HTML', lines.every(l => l.length === 2 && l[0].endsWith(': Chào cả nhà <img src=x onerror=window.__xss=1><b>đậm</b>') && l[1].endsWith(': Xin chào! 👋')) && !(await d.evaluate(() => window.__xss || document.querySelector('.jb-chat-feed img, .jb-chat-feed p b + b'))), lines);
      await press(d, 'Ẩn lời Ánh'); await say(a, 'Dũng không thấy câu này'); await c.getByText('Dũng không thấy câu này').waitFor(); await d.waitForTimeout(300);
      check('D07: ẩn lời một người chỉ ở máy mình', !(await feed(d, '.jb-online')).some(l => l.includes('không thấy')), await feed(d, '.jb-online')); await press(d, 'Hiện lại Ánh');
      await shot(c, 'phong-cho-du-bon-nguoi');
      for (const [p, n] of [[c, 1], [d, 1], [c, 2], [d, 2]]) await say(p, `Sẵn sàng chưa ${n} · ${p === c ? 'Chi' : 'Dũng'}`);
      { const last = [await reads(c, b, 'Tin cuối trước trận'), await newest(a)]; check('phòng chờ đủ người, nhiều tin: tin mới đọc được ngay ở 1280×720 và 844×390', last.every(l => l.seen && l.text.endsWith('Tin cuối trước trận')), last); }
      await readyAll(four);
      const seen = await Promise.all(four.map(p => p.evaluate(() => { const g = window.__game, own = g.online.session.state.seat; return { own, local: g.doubles.localId, viewer: g.viewerSeatId, main: g.player(g.controlSide()).seatId, figures: g.doubles.seats.filter(s => s.figure.root.visible).length }; })));
      check('E04-06: mỗi máy có đủ bốn nhân vật và chỉ điều khiển chỗ của mình', new Set(seen.map(s => s.own)).size === 4 && seen.every(s => s.figures === 4 && s.own === s.local && s.own === s.viewer && s.own === s.main), seen);
      const matchOf = p => p.evaluate(() => window.__game.online.session.state.room.match), first = await Promise.all(four.map(matchOf));
      check('một trận chung cho cả bốn', new Set(first).size === 1 && Boolean(first[0]), first);
      // --- gõ chat trong trận: bàn phím thật của Chrome ---
      if (parts.includes('typing')) {
        await a.evaluate(() => { const g = window.__game, c = g.online.session.client, set = c.set.bind(c), press = c.press.bind(c); window.__sent = []; c.set = i => { window.__sent.push([i.moveX, i.moveY, i.buttons]); set(i); }; c.press = n => { window.__sent.push(n); press(n); }; });
        const sent = () => a.evaluate(() => window.__sent.splice(0)), still = list => list.every(s => Array.isArray(s) ? !s.some(Boolean) : s === 'cancel');
        await a.keyboard.down('KeyW'); await a.waitForTimeout(250);
        check('D07-03: đang giữ W thì nhân vật chạy', (await sent()).some(s => s[1] === 1));
        await a.keyboard.press('Enter'); await a.waitForTimeout(60);
        await a.keyboard.down('KeyW'); // Chrome gửi lặp phím như khi giữ lâu.
        await a.waitForTimeout(200);
        const opened = await sent(), after = opened.slice(opened.indexOf('cancel'));
        check('D07-03: mở ô chat thì thả phím đang giữ, một lần hủy', opened.filter(s => s === 'cancel').length === 1 && still(after) && await a.evaluate(() => document.activeElement?.closest('.jb-chat.is-court') !== null), opened.slice(-5));
        check('D07-03: phím giữ từ trước không thành chữ', await a.locator('.jb-chat.is-court input').inputValue() === '');
        await a.keyboard.up('KeyW');
        await a.keyboard.type('wasd qe 1234 '); await a.keyboard.press('Space');
        // Bộ gõ: chữ đang ghép rồi Enter để chốt.
        const cdp = await a.context().newCDPSession(a);
        await cdp.send('Input.imeSetComposition', { text: 'tiếng', selectionStart: 5, selectionEnd: 5 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 });
        await a.waitForTimeout(150);
        const composing = await a.evaluate(() => ({ open: window.__game.online.typing, value: document.querySelector('.jb-chat.is-court input').value }));
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await cdp.send('Input.insertText', { text: 'tiếng Việt' });
        check('D07-03: Enter của bộ gõ không gửi', composing.open && composing.value.endsWith('tiếng') && !(await feed(b, '.is-court')).length, composing);
        const typed = await sent(); check('D07-03: gõ chữ, số, dấu cách không tạo lệnh nào cho trận', still(typed), typed.filter(s => !still([s])));
        await a.waitForTimeout(100); await shot(a, 'go-chat-trong-tran-1280x720');
        await a.keyboard.press('Enter'); await b.locator('.jb-chat.is-court').getByText('tiếng Việt').waitFor();
        check('D07-03: Enter gửi một lần rồi trả bàn phím', (await feed(b, '.is-court')).filter(l => l.includes('wasd qe 1234 tiếng Việt')).length === 1 && !(await a.evaluate(() => window.__game.online.typing)), await feed(b, '.is-court'));
        await a.waitForTimeout(250); const closed = await sent(); check('D07-03: đóng ô xong không có phím cũ chạy lại', still(closed), closed.filter(s => !still([s])));
        await a.keyboard.down('KeyD'); await a.waitForTimeout(150); await a.keyboard.up('KeyD'); check('D07-03: bấm phím mới thì chạy lại được', (await sent()).some(s => s[0] === 1));
        await a.keyboard.press('Enter'); await a.keyboard.type('nháp'); await a.keyboard.press('Escape'); await a.waitForTimeout(150);
        check('Esc khi đang gõ chỉ đóng ô, không mở tạm dừng', await a.evaluate(() => window.__game.view === 'play' && !window.__game.online.typing));
        // Chỉ đội mình: chỗ 3 và 4. Đợi hết cửa sổ 10 giây của giới hạn ba tin, vì Ánh vừa nhắn mấy câu.
        await a.waitForTimeout(10_100);
        await a.keyboard.press('Enter'); await a.keyboard.press('Tab'); await a.keyboard.press('Space'); await a.waitForTimeout(50);
        await a.locator('.jb-chat.is-court input').fill('Riêng đội mình'); await a.keyboard.press('Enter');
        await until(a, () => /Riêng đội mình|nhanh quá/.test(document.querySelector('.jb-chat.is-court .jb-chat-feed').textContent)); await a.waitForTimeout(1000);
        const mates = await Promise.all(four.map(async p => [(await room(p)).seat, (await feed(p, '.is-court')).find(l => l.includes('Riêng đội mình') || l.includes('nhanh quá')) ?? ''])), side = seat => seat > 's2', own = (await room(a)).seat;
        check('D07-01: tin của đội chỉ tới đội mình', mates.every(([seat, got]) => got.endsWith(' (đội): Riêng đội mình') === (side(seat) === side(own))), mates);
        await b.getByRole('button', { name: 'Chat', exact: true }).tap(); await b.getByRole('button', { name: 'Nhắn tin' }).tap(); await b.waitForTimeout(300); await shot(b, 'go-chat-trong-tran-844x390');
        const hit = await b.evaluate(() => [...document.querySelectorAll('.jb-chat.is-court input, .jb-chat.is-court button, .jb-calls button')].filter(n => n.offsetParent).filter(n => { const r = n.getBoundingClientRect(); return !n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }).map(n => n.textContent || n.placeholder));
        check('844×390: ô chat và nút gọi đồng đội không bị che', !hit.length, hit);
        await b.locator('.jb-chat.is-court input').fill('Từ điện thoại'); await b.locator('.jb-chat.is-court').getByRole('button', { name: 'Gửi', exact: true }).tap(); await c.locator('.jb-chat.is-court').getByText('Từ điện thoại').waitFor();
        // Ba dòng dài nhất có thể, khi nút gọi đồng đội đang hiện.
        await a.waitForTimeout(10_100); const long = n => (n + ' Cầu này sâu quá, bạn lùi về giữ cuối sân giúp mình nhé, mình lên lưới bắt bỏ nhỏ. '.repeat(4)).slice(0, 100);
        for (const [p, text] of [[c, long(1)], [d, long(2)], [c, 'W'.repeat(100)]]) await p.evaluate(text => window.__game.online.session.say(text, 'match'), text);
        await Promise.all([a, b].map(p => until(p, () => document.querySelectorAll('.jb-chat.is-court .jb-chat-feed p').length === 3))); await a.waitForTimeout(200);
        const three = await Promise.all([a, b].map(onLines)); await shot(a, 'ba-dong-dai-1280x720'); await shot(b, 'ba-dong-dai-844x390');
        await a.keyboard.press('Enter'); await b.getByRole('button', { name: 'Chat', exact: true }).tap(); await b.getByRole('button', { name: 'Nhắn tin' }).tap(); await a.waitForTimeout(200); three.push(...await Promise.all([a, b].map(onLines)));
        check('ba dòng dài trong trận: mỗi dòng không quá hai hàng, không đè nút gọi đồng đội, cả khi ô chat mở', three.every(t => t.lines === 3 && t.visible > 0 && t.rows <= 2 && !t.covered.length), three);
        await a.keyboard.press('Escape'); await b.evaluate(() => window.__game.online.stopTyping());
      }
      await Promise.all(four.map(auto));
      if (parts.includes('match')) {
        await until(a, () => (window.__scores ?? []).length > 3, null, 90000); await shot(a, 'tran-doi-1280x720'); await shot(b, 'tran-doi-844x390');
        await Promise.all(four.map(p => state(p, 'over', 420000)));
        const ends = await Promise.all(four.map(async p => ({ ...(await room(p)).result, scores: await p.evaluate(() => window.__scores) })));
        const ok = e => e.scores.join() === ends[0].scores.join() || ends[0].scores.join().endsWith(e.scores.join()) || e.scores.join().endsWith(ends[0].scores.join());
        check('E04-04: bốn người đánh tới hết, cùng tỷ số, người thắng và từng điểm', new Set(ends.map(e => JSON.stringify([e.winner, e.score]))).size === 1 && finished(ends[0].score) && ends.every(ok), ends);
        report['tỷ số 4+0'] = ends[0].score;
        await Promise.all(four.map(p => p.locator('.jb-online-card[data-screen=over]').waitFor())); await a.waitForTimeout(300); 
        { const first = await newest(a), last = await reads(d, b, 'Trận hay quá'), wide = await newest(a); await shot(a, 'ket-qua-1280x720'); await shot(b, 'ket-qua-844x390'); check('kết quả: danh sách mở ra ở tin mới nhất, tin mới đọc được ngay ở 1280×720 và 844×390', first.seen && last.ok && wide.seen, [first, last, wide]); }
        check('kết quả 844×390: không nút nào tràn', !(await spill(b)).length, await spill(b)); check('kết quả 844×390: Đấu lại trong tầm mắt, không phải cuộn', await inSight(b, 'Đấu lại'));
        const seats = JSON.stringify((await room(a)).players.map(p => p.slice(0, 2)));
        for (const p of four) await press(p, /^(Đấu lại|Đồng ý đấu lại)$/);
        await Promise.all(four.map(onCourt));
        check('E04-05: đấu lại khi cả bốn đồng ý, giữ nguyên chỗ', JSON.stringify((await room(d)).players.map(p => p.slice(0, 2))) === seats, await room(d));
      }
      if (parts.includes('lost')) {
        const gone = (await room(c)).seat; await c.context().close();
        await Promise.all([a, b, d].map(p => p.locator('.jb-online-card[data-screen=pause]').waitFor())); await b.waitForTimeout(500);
        const texts = await Promise.all([a, b, d].map(p => p.locator('.jb-online-card[data-screen=pause]').innerText()));
        check('mất người: ba người còn lại thấy ai mất kết nối', texts.every(t => t.includes('Chi bị mất kết nối')), texts); await shot(b, 'cho-dong-doi-844x390');
        await Promise.all([a, b, d].map(p => state(p, 'waiting', 45000)));
        const say = await Promise.all([a, b, d].map(async p => [(await room(p)).seat > 's2', await p.locator('.jb-online-card').innerText()]));
        check('hết giờ chờ: đội của Chi thua, ba người về phòng chờ và đọc đúng phần của mình', say.every(([far, t]) => t.includes('Chi mất kết nối quá lâu') && t.includes(far === (gone > 's2') ? 'đội bạn bị xử thua' : 'Đội bạn thắng')), say);
        await shot(a, 'sau-khi-mat-nguoi-1280x720');
        await press(a, `Thêm máy vào chỗ ${gone.slice(1)}`, true); await until(a, () => window.__game.online.session.state.room.players.length === 4);
        await readyAll([a, b, d]); await until(a, () => (window.__scores ?? []).length > 1, null, 60000);
        const labels = await a.evaluate(() => Object.values(window.__game.rosterLabels()).join(' / ')); check('E04-01: 3 người và 1 máy vào trận, tên máy hiện là Máy', labels.includes('Máy'), labels); await shot(d, 'ba-nguoi-mot-may');
        await a.evaluate(() => window.__game.online.leave()); await Promise.all([b, d].map(p => state(p, 'waiting'))); await b.evaluate(() => window.__game.online.leave()); await d.evaluate(() => window.__game.online.leave());
      } else for (const p of four) await p.evaluate(() => window.__game.online.leave());
      if (parts.includes('match')) {
        // --- xem lại trận đôi online từ lịch sử ---
        await a.evaluate(() => window.__game.online.open()); await press(a, 'Lịch sử đấu'); const rows = a.locator('.jb-online-history li'); await rows.first().waitFor();
        report['lịch sử'] = await rows.allInnerTexts(); await rows.last().getByRole('button').click(); await until(a, () => window.__game.view === 'replay', null, 30000);
        await a.waitForTimeout(3000); await shot(a, 'xem-lai-tran-doi');
        const back = await a.evaluate(() => { const { player } = window.__game.watched; const four = player.seats.filter(s => s.figure.root.visible).length; player.seek(Infinity, 24); player.playing = false; return four; }); await a.waitForTimeout(200);
        const end = await a.locator('.jb-replay-score strong').textContent(), { near, far } = report['tỷ số 4+0']; check('xem lại trận đôi online: bốn người, đúng tỷ số cuối', back === 4 && end === `${near} – ${far}`, [back, end]);
        await a.keyboard.press('Escape'); await a.evaluate(() => window.__game.online.leave());
      }
    }
    if (parts.includes('singles')) {
      // --- trận đơn như cũ ---
      for (const p of [a, b]) await p.evaluate(() => window.__game.online.open());
      await press(a, 'Đơn 1–1'); await press(a, 'Tạo phòng'); await state(a, 'waiting'); await enter(b, await a.evaluate(() => window.__game.online.session.state.room.code));
      await a.waitForTimeout(300); await shot(a, 'phong-don-1280x720'); check('phòng đơn: không nút nào tràn', !(await spill(a)).length && !(await spill(b)).length, [await spill(a), await spill(b)]);
      await readyAll([a, b]); await Promise.all([a, b].map(auto));
      await Promise.all([a, b].map(p => state(p, 'over', 420000)));
      const ends = await Promise.all([a, b].map(async p => (await room(p)).result)); check('trận đơn: đánh tới hết, hai máy cùng tỷ số', JSON.stringify(ends[0]) === JSON.stringify(ends[1]) && finished(ends[0].score), ends); report['tỷ số đơn'] = ends[0]?.score;
      await b.locator('.jb-online-card[data-screen=over]').waitFor(); await a.locator('.jb-online-card[data-screen=over]').waitFor(); { const last = await reads(a, b, 'Trận hay quá'); check('kết quả trận đơn 844×390: tin mới đọc được ngay', last.ok, last); } await shot(b, 'ket-qua-don-844x390'); check('kết quả trận đơn 844×390: Đấu lại trong tầm mắt', await inSight(b, 'Đấu lại'));
      check('trận đơn: hai nhân vật, không có vòng hay nút của trận đôi', await a.evaluate(() => !window.__game.doubles && document.querySelector('.jb-calls').hidden));
    }
    const errors = [...new Set(four.flatMap(p => p.errors))].filter(e => e !== '401 /api/me'); check('không lỗi trang (' + parts.join(',') + ')', !errors.length, errors);
    } catch (error) {
      // Ảnh lúc hỏng, chỉ để tìm lỗi.
      for (const [n, p] of pages.entries()) if (process.env.DEBUG_DIR && !p.isClosed()) await p.screenshot({ path: path.join(process.env.DEBUG_DIR, `hong-${n}.jpg`), type: 'jpeg', timeout: 5000 }).catch(e => console.log(n, String(e).slice(0, 100)));
      console.log(pages.map(p => p.errors)); throw error;
    }
  });
} catch (error) { check('chạy hết kịch bản (' + parts.join(',') + ')', false, String(error).slice(0, 900)); }
finally { server.kill(); api.close(); await rm(dir, { recursive: true, force: true }); }
const whole = 'chạy hết kịch bản (' + parts.join(',') + ')'; if (!wrong.includes(whole)) report[whole] = 'đạt';
await writeFile(out('e04.json'), JSON.stringify(report, null, 1));
console.log(wrong.length ? 'HỎNG: ' + wrong.join('; ') : 'đạt tất cả');
process.exit(wrong.length ? 1 : 0);

// Chạy từ gốc repo; PLAYWRIGHT_CORE, CHROME_ARGS, PORT và SERVER_DIR như README.
// Bốn trang Chrome với bốn tài khoản, máy chủ trận thật (bản build), API Jbam giả.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const HERE = 'production/qa/evidence/F02/2026-12-25', SERVER = path.resolve(process.env.SERVER_DIR || 'dist-server', 'main.js');
const API = Number(process.env.PORT) + 100, MATCH = API + 1, dir = await mkdtemp(path.join(tmpdir(), 'f02-')), db = path.join(dir, 'game.db'), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); console.log(ok ? 'đạt ' : 'HỎNG', name, ok ? '' : JSON.stringify(seen)); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;
const NAMES = ['Ánh', 'Bình', 'Chi', 'Dũng'], now = Date.now() / 1000 | 0;
const token = sub => ['e30', Buffer.from(JSON.stringify({ sub, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.');
const users = Object.fromEntries(NAMES.map((name, n) => [token(n + 1), { id: n + 1, name, email: `u${n + 1}@test` }]));
const api = http((q, r) => {
  const user = users[q.headers.authorization?.slice(7)], me = q.url.startsWith('/api/me');
  r.writeHead(user ? 200 : 401, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: Boolean(user), message: '', data: me ? user : [] }));
}).listen(API, '127.0.0.1');
await mkdir(path.join(dir, 'replays'));
let server;
const start = async ranked => {
  const child = server = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', RANKED: ranked, JBAM_API_URL: `http://127.0.0.1:${API}/api`, MATCH_HISTORY_FILE: path.join(dir, 'matches.jsonl'), MATCH_REPLAY_DIR: path.join(dir, 'replays'), GAME_DB_FILE: db }, stdio: ['ignore', 'pipe', 'inherit'] });
  let logs = ''; child.stdout.on('data', d => { logs += d; });
  for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
};
const stop = () => new Promise(done => { if (!server || server.exitCode !== null) return done(); server.once('exit', done); server.kill('SIGTERM'); });
await start('off');

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
// SHOTS: thư mục khác cho ảnh chỉ để xem, ngoài tám ảnh lưu lại.
const shot = (p, name, extra = false) => extra && !process.env.SHOTS ? null : p.screenshot({ path: path.join(extra ? process.env.SHOTS : HERE, name + '.jpg'), type: 'jpeg', quality: 82 });
const hit = (p, target) => p.touch ? target.tap() : target.click();
const press = (p, name) => hit(p, p.locator('.jb-online').getByRole('button', { name, exact: true }));
const until = (p, fn, arg, timeout = 45000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const session = p => p.evaluate(() => { const { status, room, seat, side, offer, search, problem, ended, user } = window.__game.online.session.state; return { status, seat, side, offer, search, problem, ended, me: user?.id, room }; });
const status = (p, name, timeout) => until(p, name => window.__game.online.session.state.status === name, name, timeout);
const roomState = (p, name, timeout) => until(p, name => window.__game.online.session.state.room?.state === name, name, timeout);
const onCourt = p => until(p, () => window.__game.view === 'play' && window.__game.online.match && window.__game.online.session.client?.latest, null, 60000);
const said = p => p.locator('.jb-online-notice').first().textContent();
const text = p => p.locator('.jb-online-card').innerText();
// Nút, ô chọn của thẻ hay hộp thoại: không tràn ngang, đủ cao để chạm, và chữ không bị cắt. Hộp "Chơi ngay" có sẵn nút cao 40–42 px (arena.css).
const spill = (p, where = '.jb-online-card', low = where === DIALOG ? 40 : 43) => p.evaluate(([where, low]) => { const card = document.querySelector(where), c = card.getBoundingClientRect(); return [...card.querySelectorAll('button,select,input')].filter(b => b.offsetParent)
  .filter(b => { const r = b.getBoundingClientRect(); return r.left < c.left - 1 || r.right > c.right + 1 || r.height < low || b.scrollWidth > b.clientWidth + 2; }).map(b => (b.ariaLabel || b.textContent) + ' ' + JSON.stringify(b.getBoundingClientRect())); }, [where, low]);
// Nút chính nằm trong khung nhìn mà không phải cuộn, không bị gì che.
const inSight = (p, name, where = '.jb-online') => p.locator(where).getByRole('button', { name, exact: true }).evaluate(b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
const auto = p => p.evaluate(async () => {
  const { AutoPlayer } = await import('/badminton/prototypes/match-server/AutoPlayer.ts'), g = window.__game, players = new WeakMap(); let seed = 7;
  g.stepOnline = () => {
    const { client, state } = g.online.session;
    if (!client?.latest) return;
    if (!players.has(client)) players.set(client, new AutoPlayer(client, state.side, seed++, state.room.format === 'doubles' ? state.seat : undefined));
    players.get(client).think();
  };
});
const DIALOG = '.jb-home dialog';
/** Mở "Chơi ngay" ở sảnh và đợi máy chủ trận cho biết xếp hạng có mở không. */
const lobby = async (p, open) => {
  await until(p, () => window.__game.view === 'main');
  await hit(p, p.locator('.jb-play-entry'));
  await until(p, open => document.querySelector('.jb-home dialog [value=ranked]').disabled !== open, open);
};
const pick = async (p, mode, doubles) => {
  await p.locator(DIALOG).getByLabel('Chế độ').selectOption(mode);
  if (doubles !== undefined) await hit(p, p.locator(DIALOG).getByRole('button', { name: doubles ? 'Đánh đôi' : 'Đánh đơn' }));
};
const go = (p, name) => hit(p, p.locator(DIALOG).getByRole('button', { name, exact: true }));
const home = async p => { if (await p.evaluate(() => window.__game.view !== 'main')) await press(p, 'Quay lại sảnh'); };
/** Từ sảnh vào một hàng. */
const search = async (p, mode, doubles) => { await home(p); await lobby(p, true); await pick(p, mode, doubles); await go(p, 'Tìm trận'); };

try {
  await withGame(async (open, version) => {
    report.chrome = version;
    const pages = [];
    try {
      const member = async (options, who) => {
        const p = await open(options); p.setDefaultTimeout(45000); p.touch = Boolean(options.hasTouch);
        await p.evaluate(([t, u]) => { localStorage.setItem('bm_token', t); localStorage.setItem('bm_user', JSON.stringify(u)); }, [token(who), users[token(who)]]);
        await p.reload(); await until(p, () => window.__dev?.state().ready && window.__game?.social.session.user, null, 60000);
        p.errors.length = 0; pages.push(p);
        return p;
      };
      const small = { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 };
      const a = await member(desktop, 1), b = await member(phone, 2);

      // --- xếp hạng đóng ---
      await lobby(b, false); await pick(b, 'quick', true);
      const closed = await b.locator(DIALOG + ' [value=ranked]').evaluate(o => [o.disabled, o.textContent]);
      check('RANKED=off: "Xếp hạng" ghi chưa mở và không chọn được', closed[0] && closed[1] === 'Xếp hạng · chưa mở', closed);
      await b.waitForTimeout(400); await shot(b, 'menu-844x390');
      check('menu 844×390: không nút nào tràn, "Tìm trận" trong tầm mắt', !(await spill(b, DIALOG)).length && await inSight(b, 'Tìm trận', DIALOG), await spill(b, DIALOG));
      await a.evaluate(() => { const g = window.__game; g.online.quick({ format: 'singles', ranked: true }); }); await until(a, () => window.__game.online.session.state.problem === 'ranked-off');
      check('RANKED=off: gửi thẳng yêu cầu thì máy chủ từ chối và người chơi đọc được vì sao', (await said(a)).startsWith('Xếp hạng đang đóng'), await said(a));
      await a.waitForTimeout(300); await shot(a, 'xep-hang-dong-1280x720', true);
      const shown = await a.locator('.jb-online-card').innerText(), again = a.locator('.jb-online-card').getByRole('button', { name: 'Tìm trận', exact: true });
      check('RANKED=off: sảnh online mời sang đấu thường và "Tìm trận" bấm được', shown.includes('Đấu thường · đánh đơn') && !shown.includes('Xếp hạng · ') && await again.isEnabled(), shown);
      await home(a); await hit(b, b.locator(DIALOG).getByRole('button', { name: 'Đóng', exact: true }));
      await stop(); await start('on');

      // --- xếp hạng mở: menu ---
      await lobby(a, true); await pick(a, 'ranked', true); await a.waitForTimeout(400); await shot(a, 'menu-1280x720');
      const about = await a.locator(DIALOG + ' .jb-online-about').textContent();
      check('RANKED=on: chọn được xếp hạng đánh đôi, có lời giới thiệu 21 điểm', about.includes('21 điểm') && about.includes('bốn người thật'), about);
      check('menu 1280×720: không nút nào tràn, "Tìm trận" trong tầm mắt', !(await spill(a, DIALOG)).length && await inSight(a, 'Tìm trận', DIALOG), await spill(a, DIALOG));

      // --- tổ đội: phòng đôi riêng của hai người ---
      await pick(a, 'room'); await go(a, 'Mở phòng'); await press(a, 'Đôi 2–2'); await press(a, 'Tạo phòng'); await roomState(a, 'waiting');
      const code = await a.evaluate(() => window.__game.online.session.state.room.code);
      const enter = async p => { await p.getByLabel('Có mã hoặc liên kết phòng?').fill(code); await press(p, 'Vào phòng'); };
      await b.evaluate(() => window.__game.online.open()); await enter(b); await roomState(b, 'waiting');
      const find = a.locator('.jb-online').getByRole('button', { name: 'Tìm đối thủ', exact: true });
      check('bạn chưa sẵn sàng thì chủ phòng chưa tìm được', await find.isDisabled());
      await a.waitForTimeout(400); await shot(b, 'phong-doi-ban-844x390', true);
      check('phòng đôi 844×390: không nút nào tràn, "Sẵn sàng" trong tầm mắt', !(await spill(b)).length && await inSight(b, 'Sẵn sàng'), await spill(b));
      await press(b, 'Sẵn sàng'); await until(a, () => window.__game.online.session.state.room.players.some(p => p.id === 2 && p.ready)); await a.waitForTimeout(300);
      await shot(a, 'phong-doi-chu-1280x720');
      check('phòng đôi 1280×720: không nút nào tràn, "Tìm đối thủ" trong tầm mắt', !(await spill(a)).length && await inSight(a, 'Tìm đối thủ'), await spill(a));
      // Chỉ bằng bàn phím: Tab tới nút, thấy viền, rồi Enter.
      let focus = null;
      for (let n = 0; n < 60 && focus?.name !== 'Tìm đối thủ'; n++) { await a.keyboard.press('Tab'); focus = await a.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { name: e.textContent, outline: s.outlineStyle + ' ' + s.outlineWidth }; }); }
      check('bàn phím: Tab tới được "Tìm đối thủ" và thấy viền', focus.name === 'Tìm đối thủ' && !focus.outline.startsWith('none') && !focus.outline.endsWith(' 0px'), focus);
      await a.keyboard.press('Enter'); await Promise.all([a, b].map(p => roomState(p, 'searching')));

      // --- đang tìm ---
      await a.waitForTimeout(1300); await shot(a, 'tim-tran-1280x720'); await shot(b, 'tim-tran-844x390');
      const looking = await Promise.all([a, b].map(text));
      check('cả hai máy thấy đang tìm: tên hàng, thời gian, nút hủy', looking.every(t => t.includes('Đấu thường · đánh đôi') && /0:0\d/.test(t) && t.includes('Hủy tìm trận')), looking);
      for (const [p, size] of [[a, '1280×720'], [b, '844×390']]) check(`đang tìm ${size}: không nút nào tràn, "Hủy tìm trận" trong tầm mắt`, !(await spill(p)).length && await inSight(p, 'Hủy tìm trận'), await spill(p));
      const c = await member(small, 3), d = await member(small, 4);
      await c.evaluate(() => window.__game.online.open()); await enter(c); await until(c, () => window.__game.online.session.state.problem);
      check('người thứ ba không vào được phòng đang tìm và đọc được vì sao', (await session(c)).problem === 'room-searching' && (await said(c)).includes('đang tìm đối thủ'), await said(c));
      await press(b, 'Hủy tìm trận'); await Promise.all([a, b].map(p => roomState(p, 'waiting'))); await a.waitForTimeout(200);
      const why = await Promise.all([a, b].map(said)); await shot(a, 'dung-tim-1280x720', true);
      check('một người hủy: cả hai về phòng và biết ai đã hủy', why[0] === 'Bình đã dừng tìm trận.' && why[1] === 'Bạn đã dừng tìm trận.', why);
      // Ánh ra rồi vào lại bằng mã, nên lần này chủ phòng là Bình, trên màn 844×390 và bằng chạm.
      await press(a, 'Rời phòng'); await until(b, () => window.__game.online.session.state.room.players.length === 1); await enter(a); await roomState(a, 'waiting');
      await press(a, 'Sẵn sàng'); await until(b, () => window.__game.online.session.state.room.players.some(p => p.id === 1 && p.ready)); await b.waitForTimeout(400); await shot(b, 'phong-doi-chu-844x390');
      const reach = {}; for (const name of ['Tìm đối thủ', 'Tìm đối thủ xếp hạng', 'Rời phòng']) reach[name] = await inSight(b, name);
      check('chủ phòng đôi 844×390: không nút nào tràn, hai nút tìm và "Rời phòng" trong tầm mắt mà không cuộn', !(await spill(b)).length && Object.values(reach).every(Boolean), [reach, await spill(b)]);
      await press(b, 'Tìm đối thủ'); await roomState(a, 'searching');
      await search(c, 'quick', true); await status(c, 'queued'); await c.waitForTimeout(2500); await shot(c, 'tim-tran-le-960x540', true);
      const three = await Promise.all([a, b, c].map(session));
      check('F02-02: ba người thì chờ, không trận, không máy', three.every(s => !s.offer && s.room?.state !== 'loading'), three.map(s => s.status));

      // --- lời mời vào trận ---
      await search(d, 'quick', true); await Promise.all([a, b, c, d].map(p => status(p, 'offered'))); await press(c, 'Nhận trận');
      await until(a, () => window.__game.online.session.state.offer?.ready === 1); await a.waitForTimeout(200); await shot(a, 'nhan-tran-1280x720'); await shot(b, 'nhan-tran-844x390');
      const offers = await Promise.all([a, b, d].map(text));
      check('mọi người thấy đã nhận 1/4', offers.every(t => t.includes('Đã nhận 1/4') && t.includes('Đấu thường · đánh đôi · 11 điểm')), offers);
      for (const [p, size] of [[a, '1280×720'], [b, '844×390']]) check(`lời mời ${size}: không nút nào tràn, "Nhận trận" trong tầm mắt`, !(await spill(p)).length && await inSight(p, 'Nhận trận'), await spill(p));
      for (const p of [a, b, d]) await press(p, 'Nhận trận');
      const four = [a, b, c, d];
      await Promise.all(four.map(onCourt));
      const seen = await Promise.all(four.map(session)), side = id => seen[0].room.players.find(p => p.id === id)?.side;
      check('F02-02: bốn trang vào một trận đôi đấu thường, bốn ghế bốn tài khoản, Ánh và Bình cùng đội', new Set(seen.map(s => s.room.match)).size === 1 && new Set(seen.map(s => s.seat)).size === 4 && seen[0].room.quick === true
        && seen[0].room.players.every(p => !p.bot) && new Set(seen[0].room.players.map(p => p.id)).size === 4 && side(1) === side(2) && side(3) === side(4) && side(1) !== side(3), seen.map(s => [s.me, s.seat, s.side]));
      for (const p of four) await auto(p);
      await until(a, () => { const s = window.__game.online.session.client?.latest?.score; return s && s.near + s.far >= 2; }, null, 90000); await shot(a, 'tran-doi-1280x720', true);
      await d.evaluate(() => window.__game.online.session.leave());
      await Promise.all([a, b, c].map(p => status(p, 'lobby'))); await a.waitForTimeout(300); await shot(a, 'doi-thu-roi-1280x720', true);
      const after = await Promise.all([a, b, c].map(said));
      check('một người rời trận đôi: ai cũng về sảnh và đọc được kết quả của đội mình', after[0] === 'Dũng đã rời trận. Đội bạn thắng!' && after[1] === after[0] && after[2] === 'Dũng đã rời trận nên đội bạn bị xử thua.', after);
      const next = await Promise.all([a, b].map(text));
      check('sau trận của tổ đội, sảnh online mời tìm tiếp đúng hàng vừa chơi', next.every(t => t.includes('Đấu thường · đánh đôi')), next);

      // --- xếp hạng đơn tới hết trận, cùng lúc một trận đơn đấu thường ---
      const rated = async () => {
        for (const p of [a, c]) await search(p, 'ranked', false);
        await Promise.all([a, c].map(p => status(p, 'offered'))); const offer = (await session(a)).offer;
        check('F02-03: lời mời xếp hạng ghi luật chung, không ghi điểm hạng của ai', offer.points === 21 && offer.court === 'jerry-outdoor' && offer.aimAssist === 'normal' && !/rating|tier|skill|1500/.test(JSON.stringify(offer)), offer);
        for (const p of [a, c]) await press(p, 'Nhận trận');
        await Promise.all([a, c].map(onCourt)); const rules = await Promise.all([a, c].map(p => p.evaluate(() => ({ ...window.__game.mode, court: window.__game.online.session.state.room.court }))));
        check('F02-03: hai máy cùng luật trước giao cầu', rules.every(m => m.points === 21 && m.difficulty === 'normal' && m.court === 'jerry-outdoor'), rules);
        for (const p of [a, c]) await auto(p);
        await Promise.all([a, c].map(p => roomState(p, 'over', 900000))); await until(a, () => window.__game.view === 'online'); await a.waitForTimeout(500); await shot(a, 'ket-qua-xep-hang-1280x720', true);
        const end = await session(a), names = await a.locator('.jb-online-card button:visible').allTextContents();
        check('xếp hạng: hết trận 21 điểm, có "Tìm trận mới", không có "Đấu lại"', Math.max(end.room.result.score.near, end.room.result.score.far) >= 21 && names.includes('Tìm trận mới') && !names.includes('Đấu lại'), [end.room.result.score, names]);
        const sql = new DatabaseSync(db, { readOnly: true }), rows = sql.prepare('SELECT match, account, format, change, won, reason FROM rating_changes ORDER BY account').all().map(r => ({ ...r })); sql.close();
        report['điểm hạng trong cơ sở dữ liệu'] = rows.map(({ match: _, ...r }) => r); report['tỷ số trận xếp hạng'] = end.room.result.score;
        check('cơ sở dữ liệu: đúng một biến động cho mỗi người, đúng trận này', rows.length === 2 && rows.map(r => r.account).join() === '1,3' && rows.every(r => r.match === end.room.match && r.reason === 'score' && r.format === 'singles') && rows[0].change === -rows[1].change, rows);
        await press(a, 'Tìm trận mới'); await status(c, 'lobby'); await c.waitForTimeout(300); await shot(c, 'sau-khi-doi-thu-tim-tran-moi-960x540', true);
        const { near, far } = end.room.result.score, [own, foe] = end.side === 'near' ? [far, near] : [near, far], read = await said(c);
        check('xếp hạng: đối thủ bấm "Tìm trận mới" trước thì người kia vẫn đọc được tỷ số và thắng thua', read === `Trận vừa kết thúc: bạn ${own > foe ? 'thắng' : 'thua'} ${own}–${foe}. Đối thủ đã rời phòng.`, read);
        await status(a, 'queued'); const again = (await session(a)).search;
        check('"Tìm trận mới" vào lại đúng hàng xếp hạng đơn', again.ranked === true && again.format === 'singles', again); await press(a, 'Hủy tìm trận');
      };
      const casual = async () => {
        for (const p of [b, d]) await search(p, 'quick', false);
        await Promise.all([b, d].map(p => status(p, 'offered'))); for (const p of [b, d]) await press(p, 'Nhận trận');
        await Promise.all([b, d].map(onCourt)); for (const p of [b, d]) await auto(p);
        await Promise.all([b, d].map(p => roomState(p, 'over', 900000))); await until(b, () => window.__game.view === 'online'); await b.waitForTimeout(300); await shot(b, 'ket-qua-don-844x390', true);
        const [x, y] = await Promise.all([b, d].map(session)), names = await b.locator('.jb-online-card button:visible').allTextContents();
        report['tỷ số trận đơn đấu thường'] = x.room.result.score;
        check('đấu thường đơn như trước: 11 điểm, hai máy cùng tỷ số, "Đấu lại" được', x.room.points === 11 && !x.room.ranked && JSON.stringify(x.room.result.score) === JSON.stringify(y.room.result.score) && names.includes('Đấu lại'), [x.room.result, names]);
      };
      await Promise.all([rated(), casual()]);
      const errors = Object.fromEntries(pages.map((p, n) => [NAMES[n], p.errors.filter(e => e !== '401 /api/me')]).filter(([, e]) => e.length));
      check('không có lỗi trong trang', !Object.keys(errors).length, errors);
    } catch (error) {
      for (const [n, p] of pages.entries()) { console.log(NAMES[n], JSON.stringify(await session(p).catch(() => null)).slice(0, 700), p.errors); await shot(p, 'loi-' + NAMES[n], true); }
      throw error;
    }
  });
  // Mùa đã quá ngày kết thúc mà chưa ai đóng: trận sau đó không được tính, nên cũng không được tìm.
  const off = async () => (await (await fetch(`http://127.0.0.1:${MATCH}/badminton/ws`)).json()).off, before = await off();
  await stop(); const sql = new DatabaseSync(db); sql.prepare("UPDATE seasons SET ends = ? WHERE state = 'open'").run(Date.now()); sql.close(); await start('on');
  const past = await off(); check('RANKED=on nhưng mùa đã quá ngày kết thúc: máy chủ báo xếp hạng đóng', !before.includes('ranked') && past.includes('ranked'), [before, past]);
} finally { api.close(); await stop(); await rm(dir, { recursive: true }); }
await writeFile(path.join(HERE, 'f02.json'), JSON.stringify(report, null, 1) + '\n');
console.log(wrong.length ? 'HỎNG: ' + wrong.join('; ') : 'mọi phép kiểm đạt'); process.exitCode = wrong.length ? 1 : 0;

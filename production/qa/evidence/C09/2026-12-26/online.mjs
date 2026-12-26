// C09-03, C09-07 và phần online của C10-02: hai tài khoản, máy chủ trận thật (bản build), API Jbam giả, đường truyền thêm trễ.
// node online.mjs rank | gan | xa
// Chạy gan và xa từng luồng một, khi máy tính rảnh: máy chủ trận và bốn trang 3D dùng chung CPU, máy chủ đứng thì cả hai người chơi đều bị kéo lại và số đo độ mượt sai.
// Biến môi trường: PLAYWRIGHT_CORE, SERVER_DIR (máy chủ trận đã build), DIST (bản production). Chạy từ gốc repo.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer as http, request } from 'node:http';
import { connect, createServer as tcp } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { files, setAssist, swiper, upright, withBrowser } from '../../C10/2026-12-26/chung.mjs';
const flow = process.argv[2], base = 5400 + 10 * ['rank', 'gan', 'xa'].indexOf(flow), [WEB, API, MATCH, LINE] = [0, 1, 2, 3].map(n => base + n), RTT = flow === 'rank' ? 0 : 80;
if (base < 5400) throw new Error('luồng: rank, gan hoặc xa');
const out = files(import.meta.url), up = files(new URL('../../C10/2026-12-26/x', import.meta.url)), log = { flow, rttAdded: RTT, problems: [] }, expect = (ok, text, seen) => { if (!ok) log.problems.push(text + (seen === undefined ? '' : ': ' + JSON.stringify(seen))); };
const sleep = ms => new Promise(r => setTimeout(r, ms)), now = Date.now() / 1000 | 0, dir = await mkdtemp(path.join(tmpdir(), 'c09-')); await mkdir(path.join(dir, 'replays'));
const token = sub => ['e30', Buffer.from(JSON.stringify({ sub, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.');
const users = Object.fromEntries(['Ánh', 'Bình'].map((name, n) => [token(n + 1), { id: n + 1, name, email: `u${n + 1}@test` }]));
const api = http((q, r) => { const user = users[q.headers.authorization?.slice(7)]; r.writeHead(user ? 200 : 401, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: Boolean(user), message: '', data: q.url.startsWith('/api/me') ? user : [] })); }).listen(API, '127.0.0.1');
// Đường truyền: mỗi chiều chậm RTT/2; ngắt được riêng máy A (nhận ra nhờ User-Agent).
const lines = new Set(); let dead = false;
const line = tcp(c => {
  const s = connect(MATCH, '127.0.0.1'), l = { c, a: false }; lines.add(l);
  const pass = (from, to) => { from.on('data', d => { if (from === c && !l.a) l.a = d.includes('may-A') && /upgrade: websocket/i.test(d.toString('latin1')); if (l.a && dead) return c.destroy(); setTimeout(() => to.writable && to.write(d), RTT / 2); }); from.on('close', () => { lines.delete(l); setTimeout(() => to.destroy(), RTT / 2); }); from.on('error', () => {}); };
  pass(c, s); pass(s, c);
}).listen(LINE, '127.0.0.1');
const cut = async ms => { dead = true; for (const l of lines) if (l.a) l.c.destroy(); await sleep(ms); dead = false; };
// Phục vụ đúng các tệp của bản production; API và máy chủ trận đi cùng tên miền như lúc triển khai.
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm', glb: 'model/gltf-binary' };
const web = http(async (q, r) => {
  const at = new URL(q.url, 'http://x').pathname, port = at.startsWith('/api') ? API : /^\/badminton\/(ws|matches|replays|api\/)/.test(at) ? LINE : 0;
  if (port) return void q.pipe(request({ port, host: '127.0.0.1', path: q.url, method: q.method, headers: q.headers }, s => { r.writeHead(s.statusCode, s.headers); s.pipe(r); }).on('error', () => { r.writeHead(502); r.end(); }));
  const name = decodeURIComponent(at.replace(/^\/badminton\//, '')) || 'index.html', file = path.join(process.env.DIST, name); if (!file.startsWith(path.resolve(process.env.DIST))) return void r.writeHead(403).end();
  await readFile(file).then(body => { r.writeHead(200, { 'content-type': TYPES[name.split('.').pop()] ?? 'application/octet-stream' }); r.end(body); }, () => { r.writeHead(404); r.end(); });
}).on('upgrade', (q, c, head) => { const s = connect(LINE, '127.0.0.1', () => { s.write(`GET ${q.url} HTTP/1.1\r\n` + Object.entries(q.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n'); s.write(head); s.pipe(c); c.pipe(s); }); for (const [x, y] of [[c, s], [s, c]]) { x.on('error', () => y.destroy()); x.on('close', () => y.destroy()); } }).listen(WEB, 'localhost');
const run = (args, env, sign) => new Promise((ok, no) => { const child = spawn(process.execPath, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); let text = ''; const t = setTimeout(() => no(new Error('không chạy: ' + text)), 30000); for (const s of [child.stdout, child.stderr]) s.on('data', d => { text += d; if (text.includes(sign)) { clearTimeout(t); ok(child); } }); });
const kids = [];
// Máy chủ tự ghi những lúc nó đứng quá 80 ms, để phân biệt máy tính quá tải với lỗi đường truyền.
const LAG = path.join(dir, 'dung.txt'), lagger = path.join(dir, 'dung.mjs');
await writeFile(LAG, ''); await writeFile(lagger, "import { appendFileSync } from 'node:fs'; let at = performance.now(); setInterval(() => { const n = performance.now(); if (n - at > 80) appendFileSync(process.env.LAG, Math.round(n - at) + ' '); at = n; }, 5).unref();");
try {
  kids.push(...await Promise.all([
    run(['--import', pathToFileURL(lagger).href, path.resolve(process.env.SERVER_DIR, 'main.js')], { LAG, PORT: MATCH, HOST: '127.0.0.1', RANKED: 'on', JBAM_API_URL: `http://127.0.0.1:${API}/api`, MATCH_HISTORY_FILE: path.join(dir, 'matches.jsonl'), MATCH_REPLAY_DIR: path.join(dir, 'replays'), GAME_DB_FILE: path.join(dir, 'game.db') }, 'listening'),
  ]));
  await withBrowser(async (open, version) => {
    log.browser = version; const url = `http://localhost:${WEB}/badminton/`, who = n => ({ token: token(n), user: users[token(n)] });
    const a = await open({ ...upright, url, who: who(1), userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/158.0 Mobile Safari/537.36 may-A' }); a.touchy = true;
    const b = await open({ url, who: who(2), viewport: { width: 1280, height: 720 } }), both = [a, b], hit = (p, t) => p.touchy ? t.tap() : t.click(), named = (p, name) => p.getByRole('button', { name, exact: true }).and(p.locator(':visible'));
    const shot = (p, file) => p.screenshot({ path: file, type: 'jpeg', quality: 80, scale: 'css' }), state = p => p.evaluate(() => { const { status, side, room, problem } = __g.online.session.state; return { status, side, problem, room: room?.state, ranked: room?.ranked }; });
    const save = async p => { await hit(p, p.locator('.jb-config footer .jb-primary')); await p.view('main'); };
    for (const p of both) await p.waitForFunction(() => __g.social.session.user, null, { timeout: 30000 });
    for (const p of flow === 'rank' ? both : [a]) { expect(await setAssist(p, true), 'không bật được setting'); await save(p); }
    const queue = async (p, mode) => { await hit(p, p.locator('.jb-play-entry')); await p.waitForFunction(() => !document.querySelector('.jb-home dialog [value=ranked]').disabled); await hit(p, p.locator('.jb-home dialog .jb-choice-grid[aria-label="Chế độ"] button', { hasText: { quick: 'Đấu thường', ranked: 'Xếp hạng' }[mode] })); await p.waitForTimeout(400); };
    const court = () => Promise.all(both.map(p => p.waitForFunction(() => __g.view === 'play' && __g.online.match && __g.online.session.client?.latest && !__g.online.covered, null, { timeout: 60000 })));
    /** Ghi điều người chơi thấy: cú chạm từ máy chủ, lệnh, thông báo và từng bước nhảy của nhân vật mình trên màn hình. */
    const watch = p => p.evaluate(() => {
      const w = window.__w = { hits: [], orders: [], frames: 0, jump: 0, jumpAt: '', jumps: [], gap: 0, t0: performance.now() }, f = __g.online.match.fx, emit = f.emit.bind(f);
      f.emit = (n, e) => { if (n === 'shuttleHit') w.hits.push(e.owner + ':' + e.shot); return emit(n, e); };
      const order = __g.hud.notifyOrder.bind(__g.hud); __g.hud.notifyOrder = t => { w.orders.push(t); order(t); };
      let last = null, at = 0; const tick = () => { requestAnimationFrame(tick); const t = performance.now(), side = __g.controlSide(); if (__g.view !== 'play' || !side || !__g.figure[side]) { last = null; return; } const q = __g.figure[side].root.position, s = __g.flow.state; w.frames++;
        // Bước nhảy = quãng đi trong một khung hình vượt quá mức chạy nhanh nhất cho phép. Đầu mỗi pha mọi người được đặt về chỗ giao cầu nên không tính.
        if (last && s === 'rally' && last.s === 'rally') { const d = Math.hypot(q.x - last.x, q.z - last.z) - 7.5 * Math.min(.1, (t - at) / 1000); if (d > .1) w.jumps.push([+d.toFixed(2), Math.round(t - at), Math.round(w.gap)]); w.gap = t - at; if (d > w.jump) { w.jump = d; w.jumpAt = [last.x, last.z, q.x, q.z, t - at].map(v => v.toFixed(2)).join(); } } last = { x: q.x, z: q.z, s }; at = t; }; requestAnimationFrame(tick);
    });
    const notes = p => p.evaluate(() => { const w = window.__n = []; const tell = __g.hud.announce.bind(__g.hud); __g.hud.announce = t => { w.push(t); tell(t); }; });
    if (flow === 'rank') {
      await Promise.all(both.map(notes));
      for (const p of both) { await queue(p, 'ranked'); await hit(p, p.locator('.jb-home dialog').getByRole('button', { name: 'Tìm trận', exact: true })); if (p === a) { await a.waitForFunction(() => __g.online.session.state.status === 'queued'); await a.waitForTimeout(700); log.searching = await a.locator('.jb-online-card').innerText(); await shot(a, out('tim-tran-xep-hang.jpg')); } }
      expect(log.searching.includes('Hỗ trợ di chuyển tắt trong xếp hạng'), 'màn chờ không báo', log.searching);
      await Promise.all(both.map(async p => { await p.waitForFunction(() => __g.online.session.state.status === 'offered'); await hit(p, named(p, 'Nhận trận')); })); await court();
      await shot(b, out('dau-tran-xep-hang.jpg')); await a.waitForTimeout(300); await shot(a, up('xep-hang-doc.jpg'));
      log.notes = await Promise.all(both.map(p => p.evaluate(() => __n))); expect(log.notes.every(n => n.some(t => t.includes('tắt trong xếp hạng'))), 'đầu trận không báo', log.notes);
      const seen = p => p.evaluate(() => ({ ranked: __g.online.session.state.room.ranked, assisted: __g.assisted, kept: __g.moveAssist, dressed: document.body.classList.contains('jb-assist') || Boolean(document.querySelector('.jb-assist')), rotateShown: __g.pad ? !__g.pad.rotate.hidden : null, buttons: [...document.querySelectorAll('.jb-touch button,.jb-touch [data-action]')].filter(e => e.checkVisibility()).map(e => (e.ariaLabel || e.textContent).trim()).filter(Boolean) }));
      log.court = await Promise.all(both.map(seen)); expect(log.court.every(c => c.ranked && !c.assisted && c.kept && !c.dressed), 'trận xếp hạng vẫn hỗ trợ', log.court); expect(log.court[0].rotateShown, 'cầm dọc không có lời nhắc xoay ngang');
      // Không bấm gì: nhân vật bên đỡ phải đứng yên trong cả pha.
      await Promise.all(both.map(watch)); const server = await b.evaluate(() => __g.localServes()) ? b : a, taker = server === b ? a : b;
      const path_ = taker.evaluate(async () => { const s = __g.controlSide(), at = []; for (let t = performance.now(); performance.now() - t < 9000 && at.length < 200;) { await new Promise(requestAnimationFrame); if (__g.flow.state === 'rally') at.push([__g.player(s).pos.x, __g.player(s).pos.z]); else if (at.length > 20) break; } return { frames: at.length, far: Math.max(0, ...at.map(q => Math.hypot(q[0] - at[0][0], q[1] - at[0][1]))) }; });
      for (let n = 0; n < 8 && !await taker.evaluate(() => __g.flow.state === 'rally'); n++) { await server.press('rt', 4); await server.waitForTimeout(600); } log.idle = await path_; expect(log.idle.frames > 20 && log.idle.far < .15, 'không bấm gì mà vẫn chạy', log.idle);
      // Bàn phím vẫn điều khiển chạy và bật nhảy (hỗ trợ thì bỏ qua cả hai).
      await b.waitForTimeout(2500); const pos = () => b.evaluate(() => { const q = __g.player(__g.controlSide()).pos; return [q.x, q.y, q.z]; }); let from, to, top = 0;
      for (let n = 0; n < 6; n++) { from = await pos(); await b.keyboard.down('KeyD'); await b.waitForTimeout(500); await b.keyboard.press('Space'); for (let k = 0; k < 12; k++) { top = Math.max(top, (await pos())[1]); await b.waitForTimeout(40); } await b.keyboard.up('KeyD'); to = await pos(); if (Math.hypot(to[0] - from[0], to[2] - from[2]) > .5 && top > .15) break; for (const p of both) if (await p.evaluate(() => __g.localServes())) await p.press('rt', 4); await b.waitForTimeout(700); }
      log.manual = { ran: +Math.hypot(to[0] - from[0], to[2] - from[2]).toFixed(2), jumped: +top.toFixed(2) }; expect(log.manual.ran > .5 && top > .15, 'bàn phím không điều khiển được', log.manual);
      await b.keyboard.press('Escape'); await b.waitForTimeout(500); if (await b.evaluate(() => __g.view) !== 'pause') { await b.keyboard.press('Escape'); } await b.view('pause'); await hit(b, named(b, 'Cài đặt')); await b.view('settings');
      const box = b.locator('.jb-assist-row'); log.locked = { disabled: await box.locator('input').isDisabled(), on: await box.locator('input').isChecked(), text: await box.innerText() }; await box.scrollIntoViewIfNeeded(); await shot(b, out('cai-dat-xep-hang.jpg'));
      expect(log.locked.disabled && log.locked.on && /xếp hạng/.test(log.locked.text), 'ô không khóa hoặc không nói lý do', log.locked);
      await b.evaluate(() => __g.online.leave()); await b.view('main'); await sleep(500);
      await b.evaluate(() => __g.openSettings()); await b.view('settings'); log.after = { free: await box.locator('input').isEnabled(), on: await box.locator('input').isChecked() }; expect(log.after.free && log.after.on, 'lựa chọn đã lưu bị đổi', log.after); await save(b);
      await b.evaluate(() => __g.enter({ kind: 'match', difficulty: 'easy', points: 11 }, false, 'jerry-outdoor')); await b.view('play'); log.again = await b.evaluate(() => __g.assisted); expect(log.again, 'trận với máy sau đó không có hỗ trợ');
    } else {
      // gan: A vào hàng đấu thường trước. xa: B mở phòng bạn bè, A vào bằng mã.
      if (flow === 'gan') { for (const p of both) { await queue(p, 'quick'); await hit(p, p.locator('.jb-home dialog').getByRole('button', { name: 'Tìm trận', exact: true })); await p.waitForFunction(() => ['queued', 'offered'].includes(__g.online.session.state.status)); }
        log.searching = await a.locator('.jb-online-card').innerText(); expect(!log.searching.includes('Hỗ trợ'), 'đấu thường lại báo tắt hỗ trợ'); await Promise.all(both.map(async p => { await p.waitForFunction(() => __g.online.session.state.status === 'offered'); await hit(p, named(p, 'Nhận trận')); }));
      } else { await b.evaluate(() => __g.online.open()); await hit(b, named(b, 'Tạo phòng')); await b.waitForFunction(() => __g.online.session.state.room?.code); const code = await b.evaluate(() => __g.online.session.state.room.code);
        await a.evaluate(() => __g.online.open()); await a.locator('#jb-online-code').fill(code); await hit(a, named(a, 'Vào phòng')); await a.waitForFunction(() => __g.online.session.state.room?.state === 'waiting'); for (const p of both) await hit(p, named(p, 'Sẵn sàng')); }
      await court(); await Promise.all(both.map(watch)); const s = await swiper(a), side = (await state(a)).side; log.side = side; expect(side === (flow === 'gan' ? 'near' : 'far'), 'A không ở phía cần thử', side);
      expect(await a.evaluate(() => __g.assisted) && !await b.evaluate(() => __g.assisted), 'hỗ trợ phải bật ở A và tắt ở B');
      // B: người chơi thường bằng tay cầm, chạy tới điểm rơi rồi đánh; không dùng hỗ trợ, không dùng bot.
      await b.evaluate(() => { const side = __g.controlSide(), k = side === 'far' ? -1 : 1, pad = __pad; let held = 0, wait = 0, n = 0;
        const tick = () => { requestAnimationFrame(tick); if (held && !--held) pad.held.clear(); pad.axes = [0, 0, 0, 0]; if (__g.view !== 'play') return; if (__g.localServes()) { if (++wait > 70) { wait = 0; held = 4; pad.held.set('rt', 1); } return; } wait = 0;
          const u = __g.shuttle, q = __g.player(side).pos, to = __g.landing; if (__g.flow.state !== 'rally' || !u.inPlay || u.lastHitter === side) { const d = 3.5 * k - q.z; if (Math.abs(d) > .4) pad.axes[1] = Math.sign(d) * k; return; } if (!to) return;
          const dx = to.x - q.x, dz = to.z - k * .3 - q.z, r = Math.hypot(dx, dz); if (r > .15) { pad.axes[0] = dx / Math.max(r, .6) * k; pad.axes[1] = dz / Math.max(r, .6) * k; } if (!held && Math.hypot(u.state.pos.x - q.x, u.state.pos.z - q.z) < 1.5 && u.state.pos.y < 2.9) { held = 4; pad.held.set(n++ % 3 ? 'rt' : 'lt', 1); } }; tick(); });
      const read = () => a.evaluate(side => { const f = __g.flow, u = __g.shuttle; return { view: __g.view, covered: __g.online.covered, state: f.state, serve: __g.localServes(), incoming: f.state === 'rally' && u.inPlay && u.lastHitter !== null && u.lastHitter !== side, hits: __w.hits.length, score: { ...f.rules.score } }; }, side);
      let n = 0, struck = -1, served = 0, snap = false, cutAt = null; const t0 = Date.now(), total = g => g.score.near + g.score.far;
      while (Date.now() - t0 < 200000) { const g = await read(); if (g.view !== 'play' && !g.covered) break; if (total(g) >= 10 && !(cutAt && total(g) < cutAt + 2)) break;
        const right = n % 2 === 0, strong = n % 4 > 1;
        if (g.serve && Date.now() - served > 2500) { await a.waitForTimeout(500); await (strong ? s.strong(right) : s.light(right)); served = Date.now(); n++; }
        else if (g.incoming && g.hits !== struck) { struck = g.hits; await a.waitForTimeout(150); await (strong ? s.strong(right) : s.light(right)); n++; if (!snap && total(g) >= 1) { snap = true; await shot(a, flow === 'xa' ? up('phia-xa-doc.jpg') : up('phia-gan-online-doc.jpg')); await shot(b, out(`tran-online-${flow}-may-B.jpg`)); }
          // Giữa pha, lệnh vừa ra và cầu chưa tới: mất mạng 2 giây.
          if (cutAt === null && total(g) >= 4) { cutAt = total(g); const orders = await a.evaluate(() => __w.orders.length); await cut(2000); log.cut = { during: await state(a), ordersBefore: orders }; await a.waitForFunction(() => __g.online.session.state.status === 'room' && !__g.online.covered && __g.view === 'play', null, { timeout: 20000 });
            log.cut.back = true; log.cut.pending = await a.evaluate(async side => { const q = () => __g.player(side).pos.clone(), from = q(), hits = __w.hits.length; let far = 0; for (let t = performance.now(); performance.now() - t < 700;) { await new Promise(requestAnimationFrame); if (__g.flow.state !== 'serving') break; far = Math.max(far, q().distanceTo(from)); } return { far: +far.toFixed(2), order: __g.assist.pending ?? __g.assist.waiting ?? null, state: __g.flow.state, ownHits: __w.hits.slice(hits).filter(h => h.startsWith(side)) }; }, side); log.cut.hitsAfter = await a.evaluate(() => __w.hits.length); } }
        else await a.waitForTimeout(40); }
      await sleep(600); const summary = v => ({ ...v, corrections: { n: v.corrections?.length, max: Math.max(0, ...v.corrections ?? []) } }), mine = p => p.evaluate(() => ({ score: { ...__g.flow.rules.score }, hits: __w.hits, orders: __w.orders.length, fps: Math.round(__w.frames / ((performance.now() - __w.t0) / 1000)), jump: +__w.jump.toFixed(2), jumpAt: __w.jumpAt, jumps: { over10cm: __w.jumps.length, over30cm: __w.jumps.filter(j => j[0] > .3).length }, ping: Math.round(__g.online.pingMs), corrections: __g.online.session.client?.corrections?.map(v => +v.toFixed(2)) }));
      log.serverStallsMs = (await readFile(LAG, 'utf8')).trim().split(' ').filter(Boolean).map(Number); const [x, y] = await Promise.all(both.map(mine)); log.swipes = n; log.a = { ...summary(x), hits: undefined, own: x.hits.filter(h => h.startsWith(side)).reduce((c, h) => ({ ...c, [h]: (c[h] ?? 0) + 1 }), {}) }; log.b = { ...summary(y), hits: undefined, seenOfA: y.hits.filter(h => h.startsWith(side)).length };
      if (log.cut) { log.cut.ownHitsLater = x.hits.slice(log.cut.hitsAfter).filter(h => h.startsWith(side)).length; expect(log.cut.during.status === 'reconnecting', 'không thấy mất kết nối', log.cut.during); expect(log.cut.ownHitsLater > 0, 'nối lại xong không đánh được nữa'); } else expect(false, 'chưa ngắt mạng lần nào');
      expect(x.score.near + x.score.far >= 10, 'chưa đủ 10 pha', x.score); expect(JSON.stringify(x.score) === JSON.stringify(y.score), 'hai màn hình lệch tỷ số', [x.score, y.score]);
      expect(Object.keys(log.a.own).every(h => /serveShort|serveLong|drop|clear|lift/.test(h)), 'có cú lạ', log.a.own); expect(x.jump < .75, 'nhân vật giật', [x.jump, x.jumpAt]);
    }
    log.errors = both.map(p => [...new Set(p.errors)].filter(e => e !== '401 /api/me' && !(log.cut && e.includes('Connection closed before receiving a handshake')))); expect(!log.errors.flat().length, 'lỗi trang', log.errors);
  });
} catch (e) { log.problems.push(e.stack.slice(0, 600)); }
finally { for (const k of kids) k.kill(); api.close(); web.close(); line.close(); for (const l of lines) l.c.destroy(); await sleep(300); await rm(dir, { recursive: true, force: true }).catch(() => {}); }
await writeFile(out(`online-${flow}.json`), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log)); process.exit(log.problems.length ? 1 : 0);

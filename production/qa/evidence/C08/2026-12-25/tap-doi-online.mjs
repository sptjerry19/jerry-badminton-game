// C08-06 trên bản production: tập luyện, Học viện, đánh đôi, phòng online hai tài khoản. node tap-doi-online.mjs
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { out, withBrowser } from './harness.mjs';
const { users } = JSON.parse(readFileSync(process.env.STACK)), log = { problems: [] }, expect = (ok, text) => { if (!ok) log.problems.push(text); }, only = process.argv[2];
const noKeys = /chuột|phím|W\/A|WASD|bấm E(?!\p{L})|giữ S/iu;
const entered = async p => { await p.waitForFunction(() => __g.view === 'play' || [...document.querySelectorAll('button')].some(b => b.textContent === 'Vào sân' && b.checkVisibility() && !b.closest('dialog'))); if (await p.evaluate(() => __g.view) !== 'play') await p.choose(p.button('Vào sân')); await p.view('play'); await p.waitForTimeout(700); };
let open; const flow = async (name, run) => { if (only && only !== name) return; const pages = []; try { await run(async o => { const p = await open(o); pages.push(p); return p; }); for (const p of pages) expect(!p.errors.length, `${name}: lỗi trang ${p.errors}`); } catch (e) { log.problems.push(`${name}: ${e.message.split('\n')[0]}`); await Promise.all(pages.map((p, i) => p.shot(`loi-${name}-${i}`).catch(() => {}))); } };
await withBrowser(async make => { open = make; await Promise.all([
  flow('tap', async open => {
    const p = await open(); await p.press('down'); await p.choose(p.locator('.jb-dock button', { hasText: 'Tập luyện' })); await p.waitForTimeout(400); await p.choose(p.locator('.jb-home dialog button', { hasText: 'Tập luyện' })); await entered(p);
    await p.evaluate(() => { window.__cmd = []; const t = __g.training, c = t.command.bind(t); t.command = (...a) => { __cmd.push(a[0]); return c(...a); }; });
    const mode = () => p.evaluate(() => __g.training.mode); log.drills = [await mode()]; for (let i = 0; i < 5; i++) { await p.press('right'); log.drills.push(await mode()); } await p.press('left'); log.drills.push(await mode());
    for (const b of ['up', 'down', 'select']) await p.press(b); log.commands = await p.evaluate(() => __cmd);
    expect(new Set(log.drills).size === 5 && log.drills[0] === log.drills[5] && log.drills[4] === log.drills[6], 'đổi bài sai: ' + log.drills); expect(log.commands.slice(-3).join() === 'KeyT,KeyB,KeyR', 'lệnh tập sai: ' + log.commands);
    const height = []; for (let i = 0; i < 4; i++) { height.push(await p.evaluate(() => __g.cam.aimLevel)); await p.press('r3'); } log.aimHeight = height; expect(height.join() === '0,1,-1,0', 'độ cao ngắm: ' + height); await p.shot('tap-luyen');
  }),
  flow('hoc-vien', async open => {
    const p = await open({ pad: 'playstation' }); await p.press('down'); await p.choose('.jb-profile'); await p.view('profiles'); await p.choose(p.button('Học viện')); await p.view('academy'); await p.waitForTimeout(400); await p.shot('hoc-vien'); 
    const hint = () => p.evaluate(() => { const e = document.querySelector('.jb-lesson'); return e.checkVisibility() ? e.innerText : ''; }); log.lessons = [];
    for (const [lesson, start] of [[1, 'Hướng dẫn tân thủ'], [1, 'Thử / thử lại']]) {
      await p.choose(p.button(start)); await entered(p); const seen = new Set(); for (let i = 0; i < 8; i++) { { const h = await hint(); if (h) seen.add(h); } await p.waitForTimeout(500); } log.lessons.push({ start, hints: [...seen] }); await p.shot('bai-' + log.lessons.length);
      expect(seen.size > 0, start + ': không có gợi ý'); for (const text of seen) expect(!noKeys.test(text), `${start}: còn nhắc phím hoặc chuột: ${text}`); await p.press('start'); await p.waitForTimeout(600); log.lessons.at(-1).startLeaves = await p.evaluate(() => __g.view); if (await p.evaluate(() => __g.view) === 'pause') { await p.choose(p.button('Về menu')); await p.view('main'); await p.choose('.jb-profile'); await p.view('profiles'); await p.choose(p.button('Học viện')); } await p.view('academy'); await p.waitForTimeout(400);
    }
  }),
  flow('doi', async open => {
    const p = await open(); await p.press('down'); await p.choose('.jb-play-entry'); await p.waitForTimeout(300); await p.choose(p.locator('dialog .jb-team button', { hasText: 'Đánh đôi' })); await p.choose('dialog .jb-match .jb-primary'); await entered(p);
    await p.evaluate(() => { window.__calls = []; const t = __g.teamCalls, s = t.send; t.send = c => { __calls.push(c); s(c); }; }); for (const b of ['up', 'left', 'right', 'down']) await p.press(b);
    log.calls = await p.evaluate(() => __calls); log.callKeys = await p.evaluate(() => [...document.querySelectorAll('.jb-calls button')].filter(e => e.checkVisibility()).map(e => getComputedStyle(e.querySelector('kbd'), '::before').content + ' ' + e.innerText.trim())); expect(new Set(log.calls).size === 3 && log.calls.length === 3, 'lời gọi sai: ' + log.calls); await p.shot('danh-doi');
  }),
  flow('online', async open => {
    const [a, b] = await Promise.all([open({ who: users[process.env.A ?? 'Mai'] }), open({ who: users[process.env.B ?? 'Bona'], pad: 'playstation' })]);
    const room = async p => { await p.press('down'); await p.choose('.jb-play-entry'); await p.waitForTimeout(300); const s = p.locator('dialog .jb-mode select'); await p.walk(s); await p.press('right'); expect(await s.inputValue() === 'room', 'không chọn được phòng bạn bè'); await p.choose('dialog .jb-match .jb-primary'); await p.view('online'); await p.waitForTimeout(800); };
    await Promise.all([room(a), room(b)]); await a.choose(a.button('Tạo phòng')); await a.waitForFunction(() => document.querySelector('.jb-online-code')?.textContent.trim()); const code = (await a.locator('.jb-online-code').innerText()).trim();
    await b.locator('#jb-online-code').fill(code); await b.choose(b.button('Vào phòng')); await b.button('Sẵn sàng').waitFor(); await a.waitForTimeout(500); await a.shot('phong-online'); await Promise.all([a, b].map(p => p.choose(p.button('Sẵn sàng'))));
    await Promise.all([a, b].map(p => p.waitForFunction(() => __g.view === 'play' && __g.online.match && !__g.online.covered, null, { timeout: 40000 }))); await a.waitForTimeout(1500); log.online = await a.evaluate(() => ({ side: __g.controlSide(), lock: __g.hud.lock.checkVisibility(), pad: __g.gamepad.active })); expect(!log.online.lock && log.online.pad, 'vào trận online sai');
    // Câu nhắn nhanh: bên kia phải nhận được.
    await a.press('up'); await b.waitForFunction(() => document.querySelector('.jb-chat-feed')?.textContent.includes(':'), null, { timeout: 5000 }); log.phrase = await b.evaluate(() => document.querySelector('.jb-chat-feed').innerText.trim());
    // Hai bên giao và đánh bằng tay cầm; đọc kết quả ở máy đối diện, tức là qua máy chủ.
    await Promise.all([a, b].map(p => p.evaluate(() => { window.__hits = []; const f = __g.online.match.fx, emit = f.emit.bind(f); f.emit = (n, e) => { if (n === 'shuttleHit') __hits.push(e.owner + ':' + e.shot); return emit(n, e); }; })));
    const side = { a: await a.evaluate(() => __g.controlSide()), b: await b.evaluate(() => __g.controlSide()) }; log.sides = side; const seen = p => p.evaluate(s => { const q = __g.player(s).pos; return [q.x, q.z]; }, side.a);
    for (let i = 0; i < 12; i++) { for (const p of [a, b]) if (await p.evaluate(() => __g.localServes())) await p.press('rt', 4); await a.waitForTimeout(700); if ((await b.evaluate(() => __hits.length)) > 0) break; }
    log.serveSeen = await b.evaluate(() => [...__hits]); log.onlineScore = await b.evaluate(() => ({ ...__g.flow.rules.score })); expect(log.serveSeen.length > 0, 'máy chủ không nhận cú giao');
    const from = await seen(b); await a.stick(side.a === 'near' ? .9 : .9, -.3, .6, 0); await a.waitForTimeout(900); await a.shot('tran-online'); await a.stick(0, 0, 0, 0); await a.waitForTimeout(300); const to = await seen(b), own = await seen(a); log.moved = { from, to, own }; expect(Math.hypot(to[0] - from[0], to[1] - from[1]) > .5 && Math.hypot(to[0] - own[0], to[1] - own[1]) < .5, 'máy chủ không nhận di chuyển: ' + JSON.stringify(log.moved));
    await a.press('start'); await a.waitForTimeout(500); log.onlinePause = await a.evaluate(() => __g.view); await a.press('b'); await a.waitForTimeout(400); expect(log.onlinePause !== 'play' && await a.evaluate(() => __g.view) === 'play', 'tạm dừng online: ' + log.onlinePause); await Promise.all([a, b].map(p => p.evaluate(() => __g.online.leave()))); await a.waitForTimeout(500);
  }),
]); });
if (!only) await writeFile(out('tap-doi-online.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log)); if (log.problems.length) process.exitCode = 1;

// C08-05 và phần đổi giá trị của C08-04. node doi-thiet-bi.mjs
import { writeFile } from 'node:fs/promises';
import { out, phone, withBrowser } from './harness.mjs';
const log = { problems: [] }, expect = (ok, text) => { if (!ok) log.problems.push(text); };
const hud = p => p.evaluate(() => ({ view: __g.view, keys: [...document.querySelectorAll('.jb-shortcuts kbd')].filter(e => e.checkVisibility()).map(e => e.textContent), locked: Boolean(document.pointerLockElement), pad: __g.gamepad.active, touchButtons: [...document.querySelectorAll('.jb-pad button,.jb-pad [data-role]')].filter(e => e.checkVisibility()).length, aim: [__g.courtAim.x, __g.courtAim.z], at: [__g.kai.pos.x, __g.kai.pos.z] }));
const only = process.argv[2];
const flow = async (name, run) => { if (only && name !== only) return; const pages = []; try { await run(async o => { const p = await open(o); pages.push(p); return p; }); } catch (e) { log.problems.push(`${name}: ${e.message.split('\n')[0]} ${JSON.stringify(await hud(pages[0]).catch(() => null))}`); await pages[0]?.shot('loi-' + name.replaceAll(' ', '-')); } };
let open;
await withBrowser(async make => { open = make; await Promise.all([
  flow('chuột', async open => {
    const p = await open(); await p.locator('.jb-play-entry').click(); await p.locator('dialog .jb-match .jb-primary').click(); await p.view('play'); await p.waitForTimeout(800);
    // Tay cầm cắm sẵn, cần lệch nhẹ, không ai dùng.
    await p.stick(.11, -.09, .1, .12); const a = await hud(p); await p.waitForTimeout(3000); const b = await hud(p); log.drift = { a, b };
    expect(a.locked && !a.pad && a.keys.includes('WASD'), 'chơi chuột: ' + JSON.stringify(a)); expect(JSON.stringify(a.aim) === JSON.stringify(b.aim) && JSON.stringify(a.at) === JSON.stringify(b.at) && !b.pad, 'tự trôi hoặc tự đổi thiết bị');
    await p.stick(0, 0, 0, 0); await p.press('y'); await p.waitForTimeout(200); const c = log.toPad = await hud(p); expect(c.view === 'play' && c.pad && c.keys.includes('RT') && !c.keys.includes('WASD'), 'chuyển sang tay cầm: ' + JSON.stringify(c)); await p.shot('doi-sang-tay-cam');
    await p.stick(0, 0, 1, 0); await p.waitForTimeout(400); await p.stick(0, 0, 0, 0); const d = await hud(p); expect(d.aim[0] > c.aim[0] + .3, 'cần phải không đưa điểm ngắm');
    await p.mouse.click(683, 500); await p.waitForTimeout(500); const e = log.toMouse = await hud(p); expect(e.view === 'play' && !e.pad && e.locked && e.keys.includes('WASD'), 'về lại chuột: ' + JSON.stringify(e)); await p.shot('doi-ve-chuot');
    await p.mouse.move(700, 500); await p.mouse.move(760, 500, { steps: 6 }); await p.waitForTimeout(200); expect((await hud(p)).aim[0] !== e.aim[0], 'chuột không đưa điểm ngắm');
    expect(!p.errors.length, 'lỗi trang: ' + p.errors);
  }),
  flow('cảm ứng', async open => {
    const p = await open(phone); await p.locator('.jb-play-entry').tap(); await p.waitForTimeout(400); await p.locator('dialog .jb-match .jb-primary').tap(); await p.view('play'); await p.waitForTimeout(800);
    const a = await hud(p); expect(a.touchButtons > 0 && !a.pad, 'cảm ứng lúc đầu: ' + JSON.stringify(a)); await p.shot('cam-ung-truoc');
    await p.press('y'); await p.waitForTimeout(200); const b = log.touchToPad = await hud(p); expect(b.pad && !b.touchButtons && b.keys.includes('RT') && b.view === 'play', 'cảm ứng sang tay cầm: ' + JSON.stringify(b)); await p.shot('cam-ung-sang-tay-cam');
    await p.press('rt'); await p.waitForFunction(() => __g.flow.state === 'rally', null, { timeout: 8000 }); log.phoneServe = true;
    await p.touchscreen.tap(600, 150); await p.waitForTimeout(300); const c = log.padToTouch = await hud(p); expect(!c.pad && c.touchButtons > 0 && c.view === 'play', 'tay cầm về cảm ứng: ' + JSON.stringify(c)); await p.shot('tay-cam-ve-cam-ung');
    expect(!p.errors.length, 'lỗi trang: ' + p.errors);
  }),
  flow('rút tay cầm', async open => {
    const p = await open({ pad: 'playstation' }); await p.press('down'); await p.choose('.jb-play-entry'); await p.waitForTimeout(400); await p.choose('dialog .jb-match .jb-primary'); await p.view('play'); await p.waitForTimeout(600);
    log.ps = (await hud(p)).keys; expect(log.ps.includes('R2') && log.ps.includes('□'), 'nhãn PlayStation: ' + log.ps); await p.shot('nhan-playstation');
    await p.hold('rt'); await p.waitForTimeout(100); await p.evaluate(() => { __pad.plugged = false; }); await p.view('pause'); await p.waitForTimeout(200); log.unplugged = await p.evaluate(() => [...document.querySelectorAll('.jb-menu:not([hidden]),.jb-pad-note:not([hidden])')].map(e => e.innerText.replace(/\s+/g, ' ')).join(' | ')); expect(/ngắt kết nối/.test(log.unplugged), 'không nói lý do'); await p.shot('rut-tay-cam');
    await p.evaluate(() => { __pad.plugged = true; }); await p.waitForTimeout(300); expect((await hud(p)).view === 'pause', 'nút còn giữ làm trận chạy tiếp'); await p.hold('rt', false); await p.waitForTimeout(100); await p.press('a'); await p.waitForTimeout(100); if ((await hud(p)).view === 'pause') await p.press('a'); await p.view('play');
    await p.waitForTimeout(500); log.afterReplug = await p.evaluate(() => ({ state: __g.flow.state, y: __g.kai.pos.y })); expect(log.afterReplug.state === 'serving' && !log.afterReplug.y, 'nút chọn menu thành lệnh trên sân'); expect(!p.errors.length, 'lỗi trang: ' + p.errors);
  }),
  flow('cửa sổ khác', async open => {
    const p = await open(); await p.press('down'); await p.choose('.jb-play-entry'); await p.waitForTimeout(400); await p.choose('dialog .jb-match .jb-primary'); await p.view('play'); await p.waitForTimeout(500);
    const focus = on => p.evaluate(on => { document.hasFocus = () => on; window.dispatchEvent(new Event(on ? 'focus' : 'blur')); }, on);
    await p.hold('rt'); await focus(false); await p.waitForTimeout(200); await p.hold('rt', false); expect((await hud(p)).view === 'pause', 'sang cửa sổ khác mà không tạm dừng');
    // Bấm trong lúc cửa sổ khác được chọn, và vẫn giữ khi quay lại.
    await p.press('a'); await p.press('b'); await p.waitForTimeout(200); expect((await hud(p)).view === 'pause', 'nhận nút khi cửa sổ không được chọn'); await p.hold('a'); await p.waitForTimeout(100); await focus(true); await p.waitForTimeout(300); log.back = (await hud(p)).view; expect(log.back === 'pause', 'nút giữ từ cửa sổ khác bị tính là vừa bấm');
    await p.hold('a', false); await p.waitForTimeout(80); await p.press('a'); await p.view('play'); await p.waitForTimeout(400); expect(await p.evaluate(() => __g.flow.state === 'serving' && !__g.kai.pos.y), 'còn lệnh cũ khi tiếp tục');
    // Rút tay cầm khi đang ở cửa sổ khác.
    await focus(false); await p.evaluate(() => { __pad.plugged = false; }); await p.waitForTimeout(200); await focus(true); await p.waitForTimeout(200); expect(!(await hud(p)).pad, 'tay cầm đã rút vẫn tính là đang dùng'); expect(!p.errors.length, 'lỗi trang: ' + p.errors);
  }),
  flow('đổi giá trị', async open => {
    const p = await open(); await p.press('down'); log.firstPress = await p.at(); expect(/Chơi ngay/i.test(log.firstPress), 'lần bấm đầu phải chỉ vào nút chính, đang ở ' + log.firstPress);
    // Giữ D-pad hoặc cần trái thì chạy liên tục.
    for (const how of ['nút', 'cần']) { await p.evaluate(() => { window.__moves = 0; addEventListener('focusin', () => __moves++); }); if (how === 'nút') await p.hold('down'); else await p.stick(0, -1, 0, 0); await p.waitForTimeout(800); await p.hold('down', false); await p.stick(0, 0, 0, 0); await p.waitForTimeout(100); const n = await p.evaluate(() => __moves); log['giữ ' + how] = n; expect(n >= 3, `giữ ${how} chỉ dời ${n} lần`); }
    await p.choose('.jb-settings-link'); await p.waitForTimeout(400);
    const read = () => p.evaluate(() => ({ ranges: [...document.querySelectorAll('.jb-config input[type=range]')].map(e => e.value), segments: [...document.querySelectorAll('.jb-config .jb-segment')].map(e => e.querySelector('[aria-pressed=true]')?.textContent.trim() ?? null), checks: [...document.querySelectorAll('.jb-config input[type=checkbox]')].map(e => e.checked) }));
    const before = await read(), tabs = await p.locator('.jb-config nav button').count(), done = new Set(); let sliders = 0, segments = 0, checks = 0;
    const each = async (selector, act) => { const all = p.locator(selector); for (let i = 0; i < await all.count(); i++) if (!done.has(selector + i) && await all.nth(i).evaluate(e => (e.closest('label') ?? e).checkVisibility())) { done.add(selector + i); await act(all.nth(i)); } };
    for (let t = 0; t < tabs; t++) { await p.choose(p.locator('.jb-config nav button').nth(t)); await p.waitForTimeout(150);
      await each('.jb-config input[type=range]', async r => { const v = await r.inputValue(); await p.walk(r); await p.press('right'); if (await r.inputValue() === v) await p.press('left'); expect(await r.inputValue() !== v, 'thanh trượt không đổi'); sliders++; });
      await each('.jb-config .jb-segment', async s => { const other = s.locator('button:not([aria-pressed=true]):not([disabled])').first(); if (!await other.count()) return; await p.choose(s.getByRole('button', { name: (await other.textContent()).trim(), exact: true })); segments++; });
      await each('.jb-config input[type=checkbox]', async c => { const v = await c.isChecked(); await p.choose(c); expect(await c.isChecked() !== v, 'ô chọn không đổi'); checks++; }); await p.shot('cai-dat-the-' + t); }
    const changed = await read(); await p.press('b'); await p.view('main'); await p.reload(); await p.waitForFunction(() => window.__g?.view === 'main'); await p.waitForTimeout(800); await p.press('down'); await p.choose('.jb-settings-link'); await p.waitForTimeout(400); const kept = await read();
    log.settings = { sliders, segments, checks, before, changed, kept }; expect(sliders > 0 && JSON.stringify(before) !== JSON.stringify(changed) && JSON.stringify(changed) === JSON.stringify(kept), 'cài đặt không được lưu');
    await p.press('b'); await p.view('main'); await p.choose('.jb-play-entry'); await p.waitForTimeout(300); const sel = p.locator('dialog select:visible').first(), v = await sel.inputValue(); await p.walk(sel); await p.press('right'); log.select = [v, await sel.inputValue()]; await p.press('a'); log.select.push(await sel.inputValue()); await p.press('b'); await p.waitForTimeout(200);
    // Cần phải cuộn trang.
    await p.choose(p.locator('.jb-dock button', { hasText: 'Tập luyện' })); await p.waitForTimeout(300); await p.choose(p.button('Điều khiển')); await p.view('controls'); await p.waitForTimeout(200); const top = () => p.evaluate(() => { for (let e = document.activeElement; e; e = e.parentElement) if (e.scrollTop) return e.scrollTop; return 0; }), low = await top(); await p.stick(0, 0, 0, -1); await p.waitForTimeout(250); await p.stick(0, 0, 0, 0); log.scroll = [low, await top()]; expect(log.scroll[1] < low, 'cần phải không cuộn: ' + log.scroll);
    expect(log.select[0] !== log.select[1], 'danh sách chọn không đổi'); expect(!p.errors.length, 'lỗi trang: ' + p.errors);
  }),
]); });
if (!only) await writeFile(out('doi-thiet-bi.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log)); if (log.problems.length) process.exitCode = 1;

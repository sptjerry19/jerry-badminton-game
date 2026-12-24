// G01 trong trình duyệt: node g01.mjs [look] [measure] [picker] [preview]. Không tham số: look, measure, picker.
// look: hai tờ ảnh 8 sân × 9 mốc cầu và độ tách của cầu khỏi nền. measure: lần vẽ, tam giác, khung hình, rò rỉ. picker: chọn sân bằng phím và chạm.
// preview: chụp lại public/courts/*.webp của năm sân mới. Khung hình là của GPU máy tính, không phải số liệu điện thoại.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { withGame, phone, desktop } from './harness.mjs';
const out = n => fileURLToPath(new URL(n, import.meta.url)), steps = process.argv.slice(2).length ? process.argv.slice(2) : ['look', 'measure', 'picker'];
const log = JSON.parse(await readFile(out('g01.json'), 'utf8').catch(() => '{}'));
const OLD = ['jerry-outdoor', 'training-center', 'professional-arena'], NEW = ['school-court', 'sunset-park', 'rooftop-court', 'night-stadium', 'championship-arena'], ALL = [...OLD, ...NEW];
const save = async (name, url) => writeFile(out(name), Buffer.from(url.split(',')[1], 'base64'));
// Ba kiểu cầu × ba mốc (đỉnh, qua lưới, trước khi rơi), z tính về phía đối diện máy ảnh.
const SHOTS = { 'cao': [[5.2, 1.2], [4.4, 0], [.5, -5.8]], 'ngang': [[1.95, 1.2], [1.8, 0], [.4, -4.8]], 'sát lưới': [[1.85, .25], [1.62, 0], [.35, -.7]] };

const STEPS = {
  async look(open) {
    const p = await open(desktop); log.contrast = {};
    for (const side of ['near', 'far']) {
      await p.evaluate(rows => { const c = window.__sheet = document.createElement('canvas'); c.width = 9 * 320; c.height = rows * 200; c.getContext('2d').fillStyle = '#111'; c.getContext('2d').fillRect(0, 0, c.width, c.height); }, ALL.length);
      for (const [row, court] of ALL.entries()) {
        await p.stage(court, side);
        (log.contrast[court] ??= {})[side] = await p.evaluate(([row, court, side, shots]) => {
          const g = window.__game, s = side === 'far' ? -1 : 1, view = g.renderer.domElement, w = view.width, h = view.height, sheet = window.__sheet.getContext('2d'), result = {};
          const flat = document.createElement('canvas'); flat.width = w; flat.height = h; const c = flat.getContext('2d', { willReadFrequently: true });
          const shoot = () => { g.renderer.render(g.scene, g.camera); c.drawImage(view, 0, 0); return c.getImageData(0, 0, w, h).data; };
          for (let i = 0; i < 60; i++) g.render(1, 1 / 60);
          let col = 0;
          for (const [name, marks] of Object.entries(shots)) for (const [y, z] of marks) {
            const root = g.shuttleView.root; g.shuttle.hold(g.kai.pos.clone().set(-1.1 * s, y, z * s)); g.render(1, 0);
            root.visible = false; const without = shoot(); root.visible = true; const seen = shoot();
            // contrast = khoảng cách màu trung bình giữa cầu và nền ngay sau nó, 0–1; noise = độ rối của nền trong cùng ô.
            // Chỉ xét ô 28 điểm ảnh quanh cầu, để bóng cầu trên sân không lẫn vào.
            const at = root.position.clone().project(g.camera), cx = Math.round((at.x + 1) / 2 * w), cy = Math.round((1 - at.y) / 2 * h);
            let n = 0, sum = 0; const mean = [0, 0, 0], ground = [];
            for (let y = cy - 14; y < cy + 14; y++) for (let x = cx - 14; x < cx + 14; x++) { const i = (y * w + x) * 4; ground.push(i); for (const k of [0, 1, 2]) mean[k] += without[i + k] / 784; }
            const noise = ground.reduce((t, i) => t + Math.hypot(without[i] - mean[0], without[i + 1] - mean[1], without[i + 2] - mean[2]) / 441.7 / 784, 0);
            for (let y = cy - 14; y < cy + 14; y++) for (let x = cx - 14; x < cx + 14; x++) { const i = (y * w + x) * 4, d = Math.hypot(seen[i] - without[i], seen[i + 1] - without[i + 1], seen[i + 2] - without[i + 2]) / 441.7;
              if (d > .02) { n++; sum += d; } }
            (result[name] ??= []).push({ pixels: n, contrast: +(sum / Math.max(1, n)).toFixed(3), noise: +noise.toFixed(3) });
            const X = col++ * 320, Y = row * 200;
            sheet.drawImage(flat, X, Y, 320, 180);
            // Ô phóng to quanh cầu, để ở góc dưới.
            sheet.drawImage(flat, cx - 14, cy - 14, 28, 28, X + 4, Y + 92, 84, 84); sheet.strokeStyle = '#fff'; sheet.strokeRect(X + 4, Y + 92, 84, 84);
            sheet.fillStyle = '#fff'; sheet.font = '12px Arial'; sheet.fillText(`${court} · ${name} · ${['đỉnh', 'qua lưới', 'trước khi rơi'][(col - 1) % 3]}`, X + 4, Y + 194);
          }
          return result;
        }, [row, court, side, SHOTS]);
      }
      await save(`san-tu-${side === 'near' ? 'dau-gan' : 'dau-xa'}.jpg`, await p.evaluate(() => window.__sheet.toDataURL('image/jpeg', .82)));
    }
    assert.deepEqual(p.errors, []);
    await p.context().close();
  },

  async measure(open) {
    // Lần vẽ và tam giác của một trận thật từ hai đầu sân, không phụ thuộc máy.
    let p = await open(desktop); log.load = {};
    for (const court of ALL) for (const side of ['near', 'far']) { await p.stage(court, side);
      (log.load[court] ??= {})[side] = await p.evaluate(() => { const g = window.__game, { render } = g.renderer.info, r = {};
        for (const preset of ['low', 'medium', 'high']) { g.__config.graphics.preset = preset; g.applyGraphics(); for (let i = 0; i < 3; i++) g.render(1, 1 / 60); r[preset] = [render.calls, render.triangles]; } return r; });
    }
    for (const court of NEW) for (const side of ['near', 'far']) for (const preset of ['low', 'medium', 'high']) for (const k of [0, 1])
      assert.ok(log.load[court][side][preset][k] <= Math.max(log.load['jerry-outdoor'].near[preset][k], log.load['jerry-outdoor'].far[preset][k]), `${court} ${side} ${preset} nặng hơn jerry-outdoor`);
    // Ba vòng qua tám sân: số tài nguyên của từng sân không tăng, luôn một lưới, một mặt sân, một bảng điểm.
    log.switching = await p.evaluate(ids => { const g = window.__game, seen = {};
      for (let round = 0; round < 3; round++) for (const id of ids) { g.courtScene.switchTo(id); g.applyGraphics(); g.renderer.render(g.scene, g.camera);
        const count = name => { let n = 0; g.scene.traverse(o => { n += o.name === name; }); return n; };
        (seen[id] ??= []).push({ geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures, nets: count('court-net'), mats: count('court-mat'), boards: count('court-scoreboard'), venues: ids.filter(i => count(i)).join() }); }
      return seen; }, ALL);
    for (const [id, rounds] of Object.entries(log.switching)) { assert.deepEqual(rounds[1], rounds[2], id);
      assert.deepEqual([rounds[2].nets, rounds[2].mats, rounds[2].boards, rounds[2].venues], [1, 1, 1, id]); }
    assert.deepEqual(p.errors, []); await p.context().close();
    // Khung hình như C03 graphics.mjs: bài Tự do, điện thoại giả lập dpr 3, đổi mức qua Cài đặt.
    p = await open({ ...phone, deviceScaleFactor: 3 }); log.frames = {};
    const press = t => p.tapSelector(`.jb-menu:not([hidden]) button:has-text("${t}")`), view = v => p.waitForFunction(v => window.__game.view === v, v);
    p.tapSelector = s => p.locator(s).first().click();
    await p.evaluate(() => window.__game.enter({ kind: 'training', mode: 'free' }, false)); await view('play');
    // Ba vòng xen kẽ, giữ vòng nhanh nhất của từng sân: máy đo còn chạy việc khác nên một vòng có thể chậm oan.
    for (let round = 0; round < 3; round++) for (const court of ALL) { const kept = log.frames[court] ??= {};
      for (const [preset, label] of [['low', 'Thấp'], ['high', 'Cao']]) {
        await p.evaluate(c => window.__game.enter({ kind: 'training', mode: 'free' }, false, c), court); await view('play');
        await p.evaluate(() => window.__game.openSettings()); await view('settings'); await press('Hình ảnh'); await press(label);
        await p.evaluate(() => window.__game.show('play')); await p.waitForTimeout(1000);
        const run = await p.evaluate(async () => { const g = window.__game, ms = []; let last = performance.now();
          for (let i = 0; i < 240; i++) { await new Promise(requestAnimationFrame); const now = performance.now(); ms.push(now - last); last = now; }
          const gl = g.renderer.getContext(), px = new Uint8Array(4), cost = [];
          // Thời gian vẽ thật của một khung, chờ GPU xong.
          for (let i = 0; i < 40; i++) { const t = performance.now(); g.renderer.render(g.scene, g.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); cost.push(performance.now() - t); }
          ms.sort((a, b) => a - b); cost.sort((a, b) => a - b); const i = g.renderer.info.render, c = g.renderer.domElement;
          return { canvas: [c.width, c.height], calls: i.calls, triangles: i.triangles, frameP95ms: +ms[228].toFixed(1), under34: +(ms.filter(t => t < 34).length / 2.4).toFixed(1), drawMedianMs: +cost[20].toFixed(2) }; });
        const rounds = [...kept[preset]?.drawRoundsMs ?? [], run.drawMedianMs];
        if (!kept[preset] || run.drawMedianMs < kept[preset].drawMedianMs) kept[preset] = run;
        kept[preset].drawRoundsMs = rounds;
      } }
    assert.deepEqual(p.errors, []); await p.context().close();
  },

  async picker(open) {
    log.picker = {};
    for (const [name, size] of [['1280x720', desktop], ['844x390', phone]]) {
      const p = await open(size), r = log.picker[name] = {};
      const opened = () => p.locator('.jb-home dialog[open] .jb-court-picker').waitFor(), closed = () => p.waitForFunction(() => !document.querySelector('.jb-home dialog[open]'));
      const button = p.locator('.jb-dock .jb-court'), choice = () => p.evaluate(() => window.__game.menu.choice().court);
      await button.click(); await opened(); await p.waitForFunction(() => [...document.querySelectorAll('.jb-court-picker img')].every(i => i.complete && i.naturalWidth === 480));
      r.fit = await p.evaluate(() => { const d = document.querySelector('.jb-home dialog[open]'), box = d.getBoundingClientRect(), all = [...d.querySelectorAll('label')].map(l => l.getBoundingClientRect());
        return { courts: all.length, scrolls: d.scrollHeight > d.clientHeight + 1 || d.scrollWidth > d.clientWidth + 1, inside: all.every(b => b.left >= box.left && b.right <= box.right && b.top >= box.top && b.bottom <= innerHeight), smallest: all.map(b => [Math.round(b.width), Math.round(b.height)]).sort((a, b) => a[0] * a[1] - b[0] * b[1])[0] }; });
      assert.deepEqual([r.fit.courts, r.fit.scrolls, r.fit.inside], [8, false, true]);
      await p.screenshot({ path: out(`chon-san-${name}.jpg`), type: 'jpeg', quality: 80 });
      await p.keyboard.press('Escape'); await closed();
      r.reached = [];
      for (const court of [...NEW, ...OLD]) {
        if (size.hasTouch) { await button.tap(); await opened(); await p.locator(`.jb-court-picker label:has([value=${court}])`).tap(); }
        else { // Chỉ bàn phím: Enter mở, mũi tên đi trong lưới, Enter chọn.
          await button.focus(); await p.keyboard.press('Enter'); await opened();
          const at = ALL.indexOf(await p.evaluate(() => document.activeElement.value)), to = ALL.indexOf(court), columns = 4;
          for (let i = at % columns; i !== to % columns; i += Math.sign(to % columns - i)) await p.keyboard.press(to % columns > i ? 'ArrowRight' : 'ArrowLeft');
          if ((at / columns | 0) !== (to / columns | 0)) await p.keyboard.press(to > at ? 'ArrowDown' : 'ArrowUp');
          await p.keyboard.press('Enter'); }
        await closed(); assert.equal(await choice(), court);
        // Vào sân thật, giao một quả, rồi về sảnh.
        r.reached.push(await p.evaluate(async court => { const g = window.__game, m = g.menu.choice(); g.enter({ kind: 'match', difficulty: 'normal', points: 11 }, false, m.court, { near: m.character, far: 'mai' }); g.autopilot = true;
          const until = async f => { for (let n = 0; !f(); n++) { if (n > 300) throw new Error('hết giờ ở ' + court); await new Promise(r => setTimeout(r, 50)); } };
          await until(() => g.view === 'play'); const score = { ...g.flow.rules.score }; await until(() => g.shuttle.inPlay); g.autopilot = false; const played = g.courtScene.id; g.doPause(); g.show('main'); return { played, start: score }; }, court));
        assert.deepEqual(r.reached.at(-1), { played: court, start: { near: 0, far: 0 } });
      }
      // Ảnh sảnh lớn ui/<id>-lobby.webp thuộc MainMenu.ts, ngoài phạm vi G01 này.
      r.errors = p.errors; assert.deepEqual(p.errors.filter(e => !e.includes('-lobby.webp')), []);
      await p.context().close();
    }
  },

  async preview(open) {
    const p = await open(desktop);
    for (const court of NEW) { await p.stage(court, 'near');
      const url = await p.evaluate(() => { const g = window.__game, cam = g.camera, hidden = [g.figure.near.root, g.figure.far.root, g.shuttleView.root]; for (let i = 0; i < 10; i++) g.render(1, 1 / 60);
        for (const o of hidden) o.visible = false;
        cam.fov = 50; cam.aspect = 1.6; cam.updateProjectionMatrix(); cam.position.set(0, 3.1, 10.6); cam.lookAt(0, 1.9, 0);
        g.renderer.setPixelRatio(1); g.renderer.setSize(1440, 900, false); g.renderer.render(g.scene, cam);
        const c = document.createElement('canvas'); c.width = 480; c.height = 300; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(g.renderer.domElement, 0, 0, 480, 300);
        for (const o of hidden) o.visible = true;
        for (let q = .86; ; q -= .04) { const u = c.toDataURL('image/webp', q); if (u.length * .75 < 44000 || q < .4) return u; } });
      await writeFile(`public/courts/${court}.webp`, Buffer.from(url.split(',')[1], 'base64')); }
    assert.deepEqual(p.errors, []); await p.context().close();
  },
};
await withGame(async (open, browser) => { log.browser = browser; for (const step of steps) { await STEPS[step](open); console.log(step, 'xong'); } })
  .catch(e => { console.error(e); process.exitCode = 1; });
if (!steps.every(s => s === 'preview')) await writeFile(out('g01.json'), JSON.stringify(log, null, 1));

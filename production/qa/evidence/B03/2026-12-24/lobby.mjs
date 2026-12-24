// B03-01: logo, thẻ tên, chuyển động chờ, kéo xoay bằng chuột và cảm ứng giả lập.
import { writeFile } from 'node:fs/promises';
import { withGame, out, sha, world } from './harness.mjs';
const hero = p => p.locator('.jb-hero').screenshot();
const rest = p => p.screenshot({ mask: [p.locator('.jb-hero')] });
// Số điểm ảnh lệch quá 24/255: bỏ qua nhiễu ghép lớp của Chrome (đo được tối đa 14 khi ảnh Kai đứng yên).
const changed = (p, a, b) => p.evaluate(async src => { const [x, y] = await Promise.all(src.map(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode();
  const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }));
  let n = 0; for (let k = 0; k < x.length; k += 4) if (Math.max(Math.abs(x[k] - y[k]), Math.abs(x[k + 1] - y[k + 1]), Math.abs(x[k + 2] - y[k + 2])) > 24) n++; return n; }, [a, b].map(v => v.toString('base64')));
const shown = p => p.evaluate(() => ({ canvasHidden: document.querySelector('.jb-hero canvas').hidden, imageHidden: document.querySelector('.jb-hero img').hidden,
  image: new URL(document.querySelector('.jb-hero img').src).pathname, name: document.querySelector('.jb-switch button:nth-child(2)').textContent }));
await withGame(async (open, browser) => {
  const results = [];
  for (const input of ['mouse', 'touch']) {
    const p = await open(input === 'mouse' ? { viewport: { width: 1280, height: 720 } } : { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const cdp = await p.context().newCDPSession(p);
    const send = (type, x, y) => input === 'mouse'
      ? cdp.send('Input.dispatchMouseEvent', { type: { start: 'mousePressed', move: 'mouseMoved', end: 'mouseReleased' }[type], x, y, button: 'left', buttons: type === 'end' ? 0 : 1, clickCount: type === 'move' ? 0 : 1 })
      : cdp.send('Input.dispatchTouchEvent', { type: { start: 'touchStart', move: 'touchMove', end: 'touchEnd' }[type], touchPoints: type === 'end' ? [] : [{ x, y }] });
    const drag = async (points, end = true) => { await send('start', ...points[0]); for (const q of points.slice(1)) { await send('move', ...q); await p.waitForTimeout(40); } if (end) await send('end', ...points.at(-1)); await p.waitForTimeout(150); };
    const press = l => input === 'mouse' ? l.click() : l.tap();
    const idle = async () => { const s = []; for (let i = 0; i < 11; i++) { s.push(sha(await hero(p))); await p.waitForTimeout(500); } return { seconds: 5, samples: s.length, distinctFrames: new Set(s).size }; };
    await p.waitForTimeout(800);
    const box = await p.locator('.jb-hero').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const probe = async name => {
      const row = { input, name, shown: await shown(p) };
      row.shot = `lobby-${input}-${name}.png`; await p.screenshot({ path: out(row.shot) });
      row.idle = await idle();
      if (input === 'mouse') { await p.mouse.move(cx, cy); await p.waitForTimeout(300); }
      const h = await hero(p), r = await rest(p);
      await drag([[cx, cy], [cx + 20, cy], [cx + 40, cy], [cx + 60, cy]]);
      row.heroPixelsChangedByDrag = await changed(p, h, await hero(p)); row.otherPixelsChangedByDrag = await changed(p, r, await rest(p));
      row.dragShot = `lobby-${input}-${name}-dragged.png`; await p.screenshot({ path: out(row.dragShot) });
      return row;
    };
    results.push(await probe('kai'));
    await press(p.locator('.jb-switch button', { hasText: '❯' }));
    await p.waitForFunction(() => !document.querySelector('.jb-hero canvas').hidden); await p.waitForTimeout(400);
    const mai = await probe('mai'); results.push(mai);
    // Thả ngoài: kết thúc kéo trên bảng cấu hình, rồi rê lại vào mẫu mà không nhấn.
    await p.emulateMedia({ reducedMotion: 'reduce' }); await p.waitForTimeout(300); // nhịp thở không được lẫn vào phép đo
    const before = await world(p), ex = box.x + box.width + 120;
    await drag([[cx, cy], [cx + 50, cy], [ex, cy]], true);
    const released = await hero(p);
    if (input === 'mouse') { for (const x of [cx - 40, cx, cx + 40]) await p.mouse.move(x, cy); }
    await p.waitForTimeout(150);
    const after = await world(p);
    mai.releaseOutside = { heroPixelsChangedAfterRelease: await changed(p, released, await hero(p)), selectionsUnchanged: JSON.stringify(before.lobby) === JSON.stringify(after.lobby) && before.name === after.name, view: after.view };
    await press(p.locator('.jb-court')); await p.waitForTimeout(200);
    mai.releaseOutside.nextButtonWorks = (await world(p)).dialogs === 1;
    mai.releaseOutside.shot = `lobby-${input}-after-release.png`; await p.screenshot({ path: out(mai.releaseOutside.shot) });
    results.push({ input, errors: p.errors }); await p.context().close();
  }
  console.log(JSON.stringify(results, null, 1));
  await writeFile(out('lobby.json'), JSON.stringify({ browser, results }, null, 1) + '\n');
});

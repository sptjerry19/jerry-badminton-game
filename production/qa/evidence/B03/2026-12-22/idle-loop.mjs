// Vòng thở chỉ chạy khi mẫu đang hiện: đếm lệnh vẽ của canvas sảnh và canvas Trang bị trong 1 giây ở từng màn.
import { writeFile } from 'node:fs/promises';
import { withGame, out } from './harness.mjs';
await withGame(async (open, browser) => {
  const p = await open({ viewport: { width: 1280, height: 720 } }), rows = [];
  const draws = where => p.evaluate(async where => { const list = [['lobby', '.jb-hero canvas'], ['wardrobe', '.jb-wardrobe canvas']], n = {};
    for (const [k, q] of list) { const c = document.querySelector(q); if (!c || c.hidden && !c.getContext) continue; const gl = c.getContext('webgl2'); if (!gl) continue; n[k] = 0;
      if (!gl.__n) { gl.__n = { v: 0 }; const o = gl.clear.bind(gl); gl.clear = m => { gl.__n.v++; o(m); }; } }
    const g = q => document.querySelector(q)?.getContext('webgl2')?.__n?.v ?? 0, a = list.map(([, q]) => g(q)); await new Promise(r => setTimeout(r, 1000));
    return { where, view: window.__qa.game.view, ...Object.fromEntries(list.map(([k, q], i) => [k, g(q) - a[i]])) }; }, where);
  await p.waitForFunction(() => !document.querySelector('.jb-hero canvas').hidden);
  rows.push(await draws('sảnh'));
  await p.locator('.jb-match .jb-primary').click(); await p.waitForTimeout(1200); rows.push(await draws('trong trận'));
  await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Về menu', exact: true }).and(p.locator(':visible')).click();
  rows.push({ portraitFlash: await p.evaluate(() => document.querySelector('.jb-hero canvas').hidden) }); await p.waitForTimeout(500); rows.push(await draws('về sảnh'));
  await p.getByRole('button', { name: 'Trang bị' }).click(); await p.waitForFunction(() => document.querySelector('.jb-wardrobe').dataset.ready === 'true'); await p.waitForTimeout(400);
  rows.push(await draws('Trang bị')); await p.screenshot({ path: out('wardrobe.png') });
  const q = await open({ viewport: { width: 390, height: 844 } }); await q.waitForFunction(() => !document.querySelector('.jb-hero canvas').hidden); await q.waitForTimeout(400); await q.screenshot({ path: out('portrait.png') });
  for (const r of rows) console.log(JSON.stringify(r)); console.log(p.errors, q.errors);
  await writeFile(out('idle-loop.json'), JSON.stringify({ browser, rows, errors: [...p.errors, ...q.errors] }, null, 1) + '\n');
});

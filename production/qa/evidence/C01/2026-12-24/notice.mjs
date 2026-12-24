// Trận mới không còn thông báo cú đánh của trận trước. node notice.mjs
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, phone } from './harness.mjs';
const log = {};
await withGame(async open => {
  const p = await open(phone);
  const enter = async () => { await p.evaluate(() => window.__game.enter({ kind: 'training', mode: 'free' }, false));
    for (let i = 0; i < 40 && await p.evaluate(() => window.__game.view) !== 'play'; i++) { const go = p.locator('.jb-character-load button:has-text("Vào sân")'); if (await go.isVisible()) await go.click(); await p.waitForTimeout(200); } };
  await enter();
  const run = async keep => {
  await p.evaluate(keep => { const h = window.__game.hud; h.clearNotice = keep ? () => {} : Object.getPrototypeOf(h).clearNotice; }, keep);
  const before = await p.evaluate(() => { window.__game.hud.notifyMiss(); return document.querySelector('.jb-hud .jb-toast').textContent; });
  await p.evaluate(() => window.__game.show('main')); await enter();
  const after = await p.evaluate(() => document.querySelector('.jb-hud .jb-toast').textContent);
  return { before, after }; };
  log.control = await run(true); // tắt phần sửa: thông báo cũ phải còn, chứng tỏ phép đo thấy được lỗi
  log.fixed = await run(false);
  assert.equal(log.control.after, 'TRƯỢT'); assert.equal(log.fixed.before, 'TRƯỢT'); assert.equal(log.fixed.after, ''); assert.deepEqual(p.errors, []);
}).catch(e => { console.error(e); process.exitCode = 1; });
await writeFile(fileURLToPath(new URL('notice.json', import.meta.url)), JSON.stringify(log, null, 1)); console.log(JSON.stringify(log));

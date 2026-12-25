// B08-02, phần sân: sân dựng bằng mã nên không có tệp nào để làm thiếu; ép bước dựng sân ném lỗi rồi khôi phục.
// Phải hiện lỗi, đứng ở sảnh, không mở trận và không tính điểm; sau đó thử lại hoặc đổi sân đều vào được đúng một trận.
import { writeFileSync } from 'node:fs';
import { withGame, world, shot, button, pickCharacter, pickCourt, openPlay, start, toLobby, out } from './common.mjs';
const name = process.env.CHANNEL === 'chrome' ? 'chrome' : 'edge', problems = [], steps = {};
const check = (ok, text) => { if (!ok) problems.push(text); };
const pick = w => ({ view: w.view, sessions: w.sessions, court: w.court, score: w.score, hud: w.hudVisible });
await withGame(async open => {
  const p = await open({ viewport: { width: 1280, height: 720 } });
  await pickCourt(p, 'professional-arena');
  const before = pick(await world(p));
  const breakCourt = () => p.evaluate(() => { const c = __qa.game.courtScene, real = c.switchTo.bind(c); window.__restore = () => { c.switchTo = real; }; c.switchTo = () => { throw new Error('thử: dựng sân lỗi'); }; });
  await breakCourt();
  await openPlay(p); await p.locator('.jb-match .jb-primary').click(); await p.waitForTimeout(3000);
  if (await button(p, 'Vào sân').count()) { await button(p, 'Vào sân').click(); await p.waitForTimeout(1000); }
  const dialog = p.locator('dialog[open]');
  const failed = steps.failed = { ...pick(await world(p)), message: await dialog.count() ? (await dialog.innerText()).replaceAll('\n', ' | ') : '' };
  await shot(p, name + '-san-loi');
  check(failed.message.includes('Professional Arena') && /thử lại/i.test(failed.message), 'Không báo lỗi sân kèm cách làm tiếp');
  check(failed.view === 'main' && !failed.hud, 'Không đứng ở sảnh');
  check(failed.sessions === before.sessions && failed.court === before.court, 'Đã mở trận hoặc đổi dở sân');
  if (await dialog.count()) await button(p, 'Đóng').click();
  await p.evaluate(() => __restore());
  await start(p); const retried = steps.retried = pick(await world(p)); await shot(p, name + '-san-thu-lai');
  check(retried.view === 'play' && retried.court === 'professional-arena' && retried.sessions === before.sessions + 1, 'Thử lại không mở đúng một trận trên sân đã chọn');
  await toLobby(p); await pickCourt(p, 'jerry-outdoor');
  await start(p); const changed = steps.changed = pick(await world(p));
  check(changed.view === 'play' && changed.court === 'jerry-outdoor' && changed.sessions === before.sessions + 2, 'Đổi sân không mở đúng một trận');
  // Lần hỏng thứ hai đi qua màn tải nhân vật.
  await toLobby(p); await pickCharacter(p, 'bona'); await pickCourt(p, 'training-center'); await breakCourt();
  await openPlay(p); await p.locator('.jb-match .jb-primary').click();
  await p.waitForSelector('.jb-character-load:not([hidden])[data-stage=ready]'); await button(p, 'Vào sân').click(); await p.waitForTimeout(500);
  const loaded = steps.afterLoad = { ...pick(await world(p)), message: await dialog.count() ? (await dialog.innerText()).replaceAll('\n', ' | ') : '', loadScreen: await p.locator('.jb-character-load').isVisible() };
  check(loaded.message.includes('Training Center') && loaded.view === 'main' && !loaded.loadScreen && loaded.sessions === before.sessions + 2, 'Hỏng sau màn tải nhân vật không báo lỗi ở sảnh');
  // Game tự ghi một dòng nhật ký cho mỗi lần hỏng; ngoài ra không được có lỗi nào.
  steps.errors = p.errors.map(e => e.split('\n')[0]);
  check(p.errors.length === 2 && p.errors.every(e => e.startsWith('console: Court failed to open')), 'Có lỗi trang ngoài hai lần cố ý');
});
writeFileSync(out(`san-loi-${name}.json`), JSON.stringify({ problems, ...steps }, null, 1) + '\n');
console.log(name, problems.length ? 'TRƯỢT ' + problems.join('; ') : 'ĐẠT', JSON.stringify(steps)); process.exitCode = problems.length ? 1 : 0;

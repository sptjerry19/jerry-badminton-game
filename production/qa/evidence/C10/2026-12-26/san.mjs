// C10-02: tám sân ở màn hình dọc. node san.mjs [sân ...]
import { files, match, setAssist, swiper, upright, withBrowser } from './chung.mjs';
const out = files(import.meta.url), only = process.argv.slice(2);
await withBrowser(async open => {
  const p = await open(upright); p.touchy = true; await setAssist(p, true);
  const courts = only.length ? only : ['jerry-outdoor', 'professional-arena', 'school-court', 'training-center', 'championship-arena', 'sunset-park', 'rooftop-court', 'night-stadium'];
  for (const c of courts) { await match(p, c); await p.waitForTimeout(1600); await p.screenshot({ path: out('san-' + c + '.jpg'), type: 'jpeg', quality: 78, scale: 'css' }); console.log(c, await p.evaluate(() => ({ court: __g.courtScene.id, upright: __g.pad.rotate.hidden, phase: __g.getTouchFrame().phase, body: document.body.className }))); }
  console.log(p.errors);
});

// Bài 1–6 bằng ngón chạm giả lập 844x390. Chạy từ gốc repo: node .../play.mjs 1 2 … | doi-bai
// Người chơi tự động chỉ làm đúng điều câu gợi ý trên sân nói; mỗi bài đủ 10 lượt chính thức.
import { writeFile } from 'node:fs/promises';
import { withGame, phone, guest, outFor } from '../../C04/2026-12-24/harness.mjs';
import { begin, play } from '../../C04/2026-12-24/touchPlayer.mjs';
import { playFirst, playLesson, saved, shot, prepare } from '../../C04/2026-12-24/lessons.mjs';
const out = outFor(import.meta.url), stars = Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [n, 1]));
await withGame(async (open, browser) => {
  for (const arg of process.argv.slice(2)) {
    const p = await open(phone, guest(arg === 'doi-bai' ? stars : Object.fromEntries(Object.entries(stars).filter(([n]) => +n < +arg)))), seen = { browser, gpu: p.gpu };
    await p.academy(); await prepare(p);
    if (arg === 'doi-bai') {
      // C05-01: phông xong, cầu còn bay thì tạm dừng, về menu, đổi sang bài 4.
      const state = () => p.evaluate(() => { const l = window.__qa.game.lessons, s = l.snapshot(); return { lesson: s.lesson ?? l.current, results: l.run.snapshot().results.length, inPlay: window.__qa.game.shuttle.inPlay, zone: l.step?.zone ?? null }; });
      await p.choose(3); await p.press1('Bắt đầu bài chính thức'); await p.view('play'); await begin(p);
      const mid = await play(p, { until: s => s.hits.length > 0 && s.shuttle.inPlay }); seen.giuaLuot3 = { hits: mid.hits, lands: mid.lands, ...await state() }; await shot(p, out('01-bai-3-cau-dang-bay.png'));
      await p.tapOn('.jb-pause'); await p.view('pause'); await p.press1('Về menu'); await p.view('main'); await p.academy(); await p.choose(4); seen.moBai4 = { ...await state(), panel: await p.panel() };
      await p.press1('Bắt đầu bài chính thức'); await p.view('play'); await begin(p);
      const start = await play(p, { until: s => s.shuttle.inPlay }); seen.luotBai4 = { ...await state(), hint: start.text }; await shot(p, out('02-bai-4-vung-moi.png'));
      const done = await play(p); seen.xongLuot4 = { hits: done.hits, panel: await p.panel(), ...await state() };
      await p.choose(3); seen.moLaiBai3 = { panel: await p.panel(), ...await state() }; seen.luu = await saved(p); await shot(p, out('03-mo-lai-bai-3.png'));
    } else {
      const n = +arg, id = String(n).padStart(2, '0');
      Object.assign(seen, n === 1 ? await playFirst(p, { file: out(`bai-${id}.png`) }) : await playLesson(p, n, { file: out(`bai-${id}.png`) }), { saved: await saved(p) });
    }
    seen.errors = p.errors; await writeFile(out(`${arg === 'doi-bai' ? arg : 'bai-' + arg.padStart(2, '0')}.json`), JSON.stringify(seen, null, 1) + '\n');
    console.log(arg, JSON.stringify(seen.log ? { panels: seen.log.map(x => x.panel), last: seen.panel, saved: seen.saved, e: seen.errors } : seen)); await p.context().close();
  }
});

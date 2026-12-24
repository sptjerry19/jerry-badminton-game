// Bài 7–12 bằng ngón chạm giả lập 844x390. Chạy từ gốc repo: node .../play.mjs 7 8 … 12
// Người chơi tự động chỉ làm đúng điều câu gợi ý trên sân nói; mỗi bài đủ 10 lượt chính thức.
import { writeFile } from 'node:fs/promises';
import { withGame, phone, guest, outFor } from '../../C04/2026-12-24/harness.mjs';
import { playLesson, saved, prepare } from '../../C04/2026-12-24/lessons.mjs';
const out = outFor(import.meta.url);
await withGame(async (open, browser) => { for (const arg of process.argv.slice(2)) {
  const p = await open(phone, guest(Object.fromEntries(Array.from({ length: +arg - 1 }, (_, i) => [i + 1, 1])))), id = arg.padStart(2, '0');
  await p.academy(); await prepare(p);
  const seen = { browser, gpu: p.gpu, ...await playLesson(p, +arg, { file: out(`bai-${id}.png`) }), saved: await saved(p), errors: p.errors };
  await writeFile(out(`bai-${id}.json`), JSON.stringify(seen, null, 1) + '\n');
  console.log(arg, seen.correct + '/10', seen.panel, JSON.stringify(seen.log.slice(0, 2).map(x => x.hits)), seen.errors); await p.context().close();
} });

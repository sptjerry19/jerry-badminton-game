// node tools/phone-qa/check.mjs
// Proves that the normal build has nothing of the phone test kit, and that the kit measures that same build.
import assert from 'node:assert/strict';
import { readdir, readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildGame, MARK } from './build.mjs';

const work = await mkdtemp(path.join(tmpdir(), 'phone-qa-check-')), files = async dir => new Map(await Promise.all((await readdir(dir, { recursive: true, withFileTypes: true })).filter(e => e.isFile()).map(async e => { const file = path.join(e.parentPath, e.name); return [path.relative(dir, file).replaceAll('\\', '/'), await readFile(file)]; })));
try {
  await buildGame(path.join(work, 'normal'), { plain: true }); await buildGame(path.join(work, 'kit'));
  const normal = await files(path.join(work, 'normal')), kit = await files(path.join(work, 'kit'));
  for (const [name, bytes] of normal) for (const word of [MARK, 'phoneqa', 'qa-api', 'qa/layer']) assert.ok(!name.includes('qa') && !bytes.includes(word), `bản thường có "${word}" trong ${name}`);
  const main = [...normal.keys()].find(n => /^assets\/index-.*\.js$/.test(n)), kitMain = [...kit.keys()].find(n => /^assets\/index-.*\.js$/.test(n));
  // Chunk names hold hashes, and a chunk that imports the main one names it: compare after giving both the same name.
  const same = bytes => bytes.toString('latin1').replaceAll(path.basename(kitMain), path.basename(main));
  const own = [...kit.keys()].filter(n => ['qa/layer.js', 'qa/layer.css'].includes(n)), byBody = new Map([...normal].map(([n, b]) => [b.toString('latin1'), n])), left = new Set(normal.keys()); let equal = 0; const renamed = [];
  for (const [name, bytes] of kit) { if (own.includes(name) || ['index.html', 'sw.js', kitMain].includes(name)) continue; const twin = byBody.get(same(bytes)); assert.ok(twin, `${name} khác bản thường`); equal++; if (twin !== name) renamed.push(name); left.delete(twin); }
  assert.deepEqual([...left].sort(), [main, 'index.html', 'sw.js'].sort());
  // The main chunk may differ only where the game is handed over.
  const [a, b] = [normal.get(main).toString(), kit.get(kitMain).toString()]; let from = 0; while (a[from] === b[from]) from++; let end = 0; while (end < a.length - from && a.at(-1 - end) === b.at(-1 - end)) end++;
  const [was, is] = [a.slice(from, a.length - end), b.slice(from, b.length - end)];
  assert.ok(was.length < 200 && is.length < 260, `đoạn khác nhau quá dài: ${was.length} và ${is.length} ký tự`); assert.ok(b.slice(from - 200, b.length - end + 200).includes(MARK));
  console.log(JSON.stringify({ filesInNormalBuild: normal.size, identicalFiles: equal, renamed, onlyInKit: own, changedInMainChunk: { normal: was, kit: is } }, null, 1)); console.log('ĐẠT: bản thường không có gì của bộ kiểm thử; bản kiểm thử chỉ thêm lớp thử và một chỗ giao biến.');
} finally { await rm(work, { recursive: true, force: true }); }

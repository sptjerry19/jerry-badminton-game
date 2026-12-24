// Dựng bản A và bản B từ mã hiện tại (node build.mjs <thư mục đích>). B đổi manifest, athlete.glb, bona.glb và JS.
// SRC: cây mã cần dựng, mặc định repo này. Bản dựng có thêm window.__qa để đọc trạng thái, ngoài ra dùng đúng vite.config.ts.
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const out = path.resolve(process.argv[2]), root = path.resolve(process.env.SRC ?? '.');
const { build } = await import(pathToFileURL(path.join(root, 'node_modules/vite/dist/node/index.js')).href);

function markGlb(data) {
  const length = data.readUInt32LE(12), json = JSON.parse(data.subarray(20, 20 + length));
  json.asset.extras = { release: 'B' };
  let text = JSON.stringify(json); while (Buffer.byteLength(text) % 4) text += ' ';
  const chunk = Buffer.from(text), rest = data.subarray(20 + length), head = Buffer.from(data.subarray(0, 20));
  head.writeUInt32LE(20 + chunk.length + rest.length, 8); head.writeUInt32LE(chunk.length, 12);
  return Buffer.concat([head, chunk, rest]);
}
const publicB = path.join(out, 'public-B');
await cp(path.join(root, 'public'), publicB, { recursive: true });
for (const name of ['models/athlete.glb', 'models/roster/bona.glb'])
  await writeFile(path.join(publicB, name), markGlb(await readFile(path.join(publicB, name))));
const manifest = path.join(publicB, 'manifest.webmanifest');
await writeFile(manifest, (await readFile(manifest, 'utf8')).replace('#218ab0', '#1f86ab'));

for (const [release, publicDir] of [['A', path.join(root, 'public')], ['B', publicB]]) {
  const probe = { name: 'c03-observer', enforce: 'pre', transform(source, id) {
  const code = source.replaceAll('\r\n', '\n');
    if (!id.endsWith('/src/game/Game.ts')) return;
    const mark = ' start():void{';
    if (!code.includes(mark)) throw new Error('Game.start not found');
    return code.replace(mark, `${mark}(window as any).__qa={game:this,release:'${release}'};`);
  } };
  await build({ root, publicDir, plugins: [probe], logLevel: 'error', build: { outDir: path.join(out, release), emptyOutDir: true } });
}

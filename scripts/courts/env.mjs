// Rebuild public/env/<court>.hdr from the CC0 HDRIs on polyhaven.com: node scripts/courts/env.mjs <empty download folder>
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { DataUtils } from 'three';

/** Court: HDRI, azimuth its sun is turned to (the key light's x and z in Lighting.ts; none indoors), share of its colour to keep, whether to look for a glow instead of a sun. */
const COURTS = {
  'jerry-outdoor': ['green_point_park', [10, 7]], 'school-court': ['quadrangle_sunny', [-6, -9]],
  'sunset-park': ['rosendal_park_sunset', [-6, -12], 1, true], 'rooftop-court': ['sunset_jhbcentral', [7, 5]],
  'night-stadium': ['shanghai_bund', null, .3], 'training-center': ['wrestling_gym'],
  'professional-arena': ['school_hall'], 'championship-arena': ['events_hall_interior'],
};
const W = 512, H = 256;
/** The key light draws the sun and its shadow, so it may not shine a second time from the picture. */
const SUN_LIMIT = 12;
const down = process.argv[2];
if (!down) throw new Error('missing download folder');
await mkdir(down, { recursive: true });
await mkdir('public/env', { recursive: true });
/** Radiance's own run-length packing, row by row and channel by channel. HDRLoader and outdoor.py read it. */
function pack(px) {
  const out = [];
  for (let y = 0; y < H; y++) {
    out.push(2, 2, W >> 8, W & 255);
    for (let c = 0; c < 4; c++) for (let x = 0, plain = 0, n; x < W; x += n) {
      const at = i => px[(y * W + i) * 4 + c];
      for (n = 1; n < 127 && x + n < W && at(x + n) === at(x);) n++;
      if (n > 2) { out.push(128 + n, at(x)); plain = 0; continue; }
      n = 1; if (!plain || out[plain] === 128) plain = out.push(0) - 1;
      out[plain]++; out.push(at(x));
    }
  }
  return Buffer.from(out);
}
const get = async url => { const r = await fetch(url, { headers: { 'User-Agent': 'asset-fetch/1.0' } }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; };

for (const [court, [id, sun, colour = 1, glow = false]] of Object.entries(COURTS)) {
  const file = path.join(down, id + '_1k.hdr');
  let raw = await readFile(file).catch(() => null);
  if (!raw) {
    const { url } = (await (await get('https://api.polyhaven.com/files/' + id)).json()).hdri['1k'].hdr;
    raw = Buffer.from(await (await get(url)).arrayBuffer());
    await writeFile(file, raw);
  }
  const { data, width, height } = new HDRLoader().parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const step = width / W, px = new Float32Array(W * H * 3);
  if (step !== height / H || step % 1) throw new Error(`${id}: ${width}x${height}`);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++)
    px[(Math.floor(y / step) * W + Math.floor(x / step)) * 3 + c] += DataUtils.fromHalfFloat(data[(y * width + x) * 4 + c]) / step ** 2;
  const lum = i => .2126 * px[i * 3] + .7152 * px[i * 3 + 1] + .0722 * px[i * 3 + 2];
  // Floodlights are white: the coloured signs of a city may not stain the mat.
  if (colour < 1) for (let i = 0; i < W * H; i++) { const l = lum(i); for (let c = 0; c < 3; c++) px[i * 3 + c] = l + (px[i * 3 + c] - l) * colour; }
  // White ground lit by the picture alone gets radiance 1, so the strengths in Lighting.ts compare across courts.
  const ground = () => { let sum = 0; for (let y = 0; y < H / 2; y++) { const t = (y + .5) / H * Math.PI; for (let x = 0; x < W; x++) sum += lum(y * W + x) * Math.cos(t) * Math.sin(t); } return sum * (Math.PI / H) * (2 * Math.PI / W) / Math.PI; };
  let top = 0;
  for (let i = 0; i < W * H; i++) if (lum(i) > lum(top)) top = i;
  const peak = lum(top) / ground();
  // After sunset the brightest point can be a lamp: the brightest strip of sky, 1/16 of the way round, is where the light comes from.
  if (glow) {
    const column = Array.from({ length: W }, (_, x) => { let sum = 0; for (let y = 0; y < H / 2; y++) sum += lum(y * W + x); return sum; });
    const strip = column.map((_, x) => { let sum = 0; for (let d = -16; d <= 16; d++) sum += column[(x + d + W) % W]; return sum; });
    top = strip.indexOf(Math.max(...strip)) + Math.floor(top / W) * W;
  }
  for (let pass = 0; pass < 4; pass++) {
    const limit = SUN_LIMIT * ground();
    for (let i = 0; i < W * H; i++) { const l = lum(i); if (l > limit) for (let c = 0; c < 3; c++) px[i * 3 + c] *= limit / l; }
  }
  const scale = 1 / ground();
  const turn = sun ? Math.round((Math.atan2(sun[1], sun[0]) / (2 * Math.PI) + .5) * W - top % W + W) % W : 0;
  const head = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`), out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const from = (y * W + (x - turn + W) % W) * 3, to = (y * W + x) * 4, rgb = [0, 1, 2].map(c => px[from + c] * scale), max = Math.max(...rgb);
    if (max < 1e-6) continue;
    const e = Math.floor(Math.log2(max)) + 1;
    rgb.forEach((v, c) => { out[to + c] = Math.min(255, Math.floor(v * 256 / 2 ** e)); });
    out[to + 3] = e + 128;
  }
  const packed = pack(out);
  await writeFile(`public/env/${court}.hdr`, Buffer.concat([head, packed]));
  console.log(court, id, `peak ${peak.toFixed(0)}`, `sun height ${(90 - (Math.floor(top / W) + .5) / H * 180).toFixed(0)} deg`, `turned ${turn}`, `${((head.length + packed.length) / 1024).toFixed(0)} KB`);
}

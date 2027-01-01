/**
 * Writes the GPU-compressed twins (.ktx2, ETC1S) of the large athlete pictures, which phones use instead of WebP.
 * Usage: KTX2_ENCODER=<folder with node_modules/ktx2-encoder 0.6.0> node scripts/characters/human/ktx.mjs [name…]
 * The encoder (MIT) is no dependency of the game; python with Pillow decodes the WebP files.
 */
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import names from '../../../src/player/phonePictures.json' with { type: 'json' };

const run = promisify(execFile), self = fileURLToPath(import.meta.url), dir = join(import.meta.dirname, '../../../public/models/human');
/** A phone shows a head close up in the lobby; everything else is never larger on its screen than the smaller size. */
const LARGEST = name => /^head-(?!normal|rough)/.test(name) ? 1024 : 512, QUALITY = 128;
const READ = `import sys; from PIL import Image
i=Image.open(sys.argv[1]).convert('RGBA'); n=min(i.width,int(sys.argv[2])); i=i if i.width==n else i.resize((n,n),Image.LANCZOS); sys.stdout.buffer.write(i.tobytes())`;

async function encode(name) {
  const { encodeToKTX2 } = await import(pathToFileURL(join(process.env.KTX2_ENCODER, 'node_modules/ktx2-encoder/dist/node/index.js')).href);
  const { stdout } = await run('python', ['-c', READ, join(dir, name + '.webp'), String(LARGEST(name))], { encoding: 'buffer', maxBuffer: 1 << 26 });
  const data = new Uint8Array(stdout), size = Math.sqrt(data.length / 4), plain = /-(normal|ao|rough)$/.test(name);
  const file = await encodeToKTX2(data, { isUASTC: false, enableDebug: false, generateMipmap: true, isKTX2File: true, isNormalMap: /-normal$/.test(name), isPerceptual: !plain, isSetKTX2SRGBTransferFunc: !plain, qualityLevel: QUALITY, compressionLevel: 3, needSupercompression: true, imageDecoder: async () => ({ data, width: size, height: size }) });
  writeFileSync(join(dir, name + '.ktx2'), file);
}

if (process.env.KTX2_ONE) await encode(process.env.KTX2_ONE);
else {
  const left = process.argv.length > 2 ? process.argv.slice(2) : [...names];
  // The encoder keeps one thread busy and prints a lot, so each picture gets its own quiet process.
  await Promise.all(Array.from({ length: Math.max(1, cpus().length >> 1) }, async () => {
    for (let name; (name = left.shift());) { await run(process.execPath, [self], { env: { ...process.env, KTX2_ONE: name }, maxBuffer: 1 << 26 }); console.log(name); }
  }));
}

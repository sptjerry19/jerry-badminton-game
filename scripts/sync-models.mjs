// Chép các file .glb mới xuất từ Blender (thư mục cha) vào assets/reference-models (không đóng gói vào game).
// Chạy: npm run sync-models
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = process.env.MODELS_SRC ?? 'D:/jerry/game_cau_long'; // nơi Blender xuất .glb
const dst = resolve(here, '..', 'assets', 'reference-models');
mkdirSync(dst, { recursive: true });

const MAP = {
  'Kai-Chibi.glb': 'kai.glb',
  'Mai-Chibi.glb': 'mai.glb',
};

for (const [from, to] of Object.entries(MAP)) {
  const a = join(src, from);
  if (!existsSync(a)) { console.warn(`bỏ qua: không thấy ${a}`); continue; }
  copyFileSync(a, join(dst, to));
  console.log(`${from} -> assets/reference-models/${to} (${(statSync(a).size / 1e6).toFixed(1)} MB)`);
}

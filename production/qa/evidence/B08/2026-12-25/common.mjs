// Phần dùng chung cho B08. Chạy từ gốc repo; biến môi trường như ../../B03/2026-12-24/harness.mjs.
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { openPlay, world } from '../../B03/2026-12-24/harness.mjs';
export { withGame, world, openPlay } from '../../B03/2026-12-24/harness.mjs';
export const out = name => fileURLToPath(new URL(name, import.meta.url));
export const NAMES = { jerry: 'Jerry', bona: 'Bona', kai: 'Kai', mai: 'Mai' };
export const COURTS = { 'jerry-outdoor': 'Jerry Outdoor', 'training-center': 'Training Center', 'professional-arena': 'Professional Arena' };
export const SETS = { A: { racket: 'racket-a', shoes: 'shoes-a', pants: 'pants-a', shirt: 'shirt-a' }, B: { racket: 'racket-b', shoes: 'shoes-b', pants: 'pants-b', shirt: 'shirt-b' } };
export const button = (p, name) => p.getByRole('button', { name, exact: true }).and(p.locator(':visible'));
// Ảnh từng ô để ngoài repo, mỗi trình duyệt một thư mục; repo chỉ giữ bảng ghép.
const shots = path.resolve(process.env.SHOTS); mkdirSync(shots, { recursive: true });
export const shot = async (p, name) => { await p.screenshot({ path: path.join(shots, name + '.jpg'), type: 'jpeg', quality: 82 }); return name + '.jpg'; };

/** Mở Trang bị từ sảnh, làm việc bên trong rồi quay lại. */
export async function wardrobe(p, act) {
  await p.getByRole('button', { name: 'Trang bị', exact: true }).first().click();
  await p.waitForSelector('.jb-wardrobe[data-ready=true]'); const r = await act(p.locator('.jb-wardrobe'));
  await p.locator('.jb-wardrobe .jb-return').click(); await p.waitForTimeout(200); return r;
}
/** Bấm từng món của bộ B, áp dụng rồi lưu thành "Bộ B". */
export const saveB = p => wardrobe(p, async w => {
  for (const [slot, id] of Object.entries(SETS.B)) { await w.locator(`[data-slot=${slot}]`).click(); await w.locator(`[data-item=${id}]`).click(); }
  await w.locator('[data-action=apply]').click(); await w.getByLabel('Tên bộ mới').fill('Bộ B'); await w.locator('[data-action=save]').click();
});
export const wear = (p, set) => wardrobe(p, async w => {
  const presets = w.getByLabel('Bộ đã lưu'); await presets.selectOption({ label: set === 'A' ? 'Bộ A · Mặc định' : 'Bộ B' });
  await w.locator('[data-action=restore]').click(); return presets.locator('option').allTextContents();
});
export async function pickCharacter(p, id) {
  const label = p.locator('.jb-switch button').nth(1);
  for (let i = 0; i < 4 && (await label.textContent()) !== NAMES[id]; i++) { await p.locator('.jb-switch button').nth(2).click(); await p.waitForTimeout(80); }
  if ((await label.textContent()) !== NAMES[id]) throw new Error('Không chọn được ' + id);
}
export async function pickCourt(p, id) { await p.locator('.jb-court').click(); await p.locator('dialog label', { hasText: COURTS[id] }).click(); await p.waitForTimeout(150);
  if (await button(p, 'Đóng').count()) await button(p, 'Đóng').click(); } // chọn lại đúng sân cũ thì hộp thoại không tự đóng
export async function start(p, rival) {
  await openPlay(p); if (rival) await p.getByLabel('Đối thủ máy', { exact: true }).selectOption(rival); await p.locator('.jb-match .jb-primary').click(); await enter(p);
}
/** Đổi nhân vật thì có màn tải chờ bấm Vào sân; giữ nguyên thì vào thẳng. */
export async function enter(p) {
  await p.waitForFunction(() => __dev.state().view === 'play' || document.querySelector('.jb-character-load:not([hidden])')?.dataset.stage === 'ready');
  if (await button(p, 'Vào sân').count()) await button(p, 'Vào sân').click();
  await p.waitForFunction(() => __dev.state().view === 'play'); await p.waitForTimeout(250);
}
export async function toLobby(p) { await p.keyboard.press('Escape'); await button(p, 'Về menu').click(); await p.waitForFunction(() => __dev.state().view === 'main'); await p.waitForTimeout(150); }

/** Đo đồ thật trên mẫu trong sân: màu áo, màu trung bình của quần và giày, cỡ mặt vợt. */
export const dressed = p => p.evaluate(() => { const g = __qa.game, { THREE } = __qa;
  const read = root => { const meshes = o => { const a = []; o?.traverse(m => m.isMesh && a.push(m)); return a; };
    const mean = name => { let n = 0; const s = [0, 0, 0]; for (const m of meshes(root.getObjectByName(name))) { const c = m.geometry.getAttribute('color'); if (!c) continue; for (let i = 0; i < c.count; i++, n++) { s[0] += c.getX(i); s[1] += c.getY(i); s[2] += c.getZ(i); } } return s.map(v => +(v / n).toFixed(3)); };
    const strings = meshes(root.getObjectByName('Strings'))[0].geometry; strings.computeBoundingBox();
    return { character: root.userData.characterId, shirt: '#' + meshes(root).find(m => m.material.name === 'Jacket').material.color.getHexString(), pants: mean('ShortsHip'), shoes: mean('Shoe_L'), racket: +strings.boundingBox.getSize(new THREE.Vector3()).length().toFixed(4) }; };
  return { near: read(g.figure.near.root), far: read(g.figure.far.root) }; });
export const equipped = p => p.evaluate(() => { const g = __qa.game; return g.wardrobeStore.open(g.profiles.current().profile.id).equipped; });

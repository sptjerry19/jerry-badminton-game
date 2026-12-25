// Phần dùng chung cho F05. Chạy từ gốc repo với PLAYWRIGHT_CORE; ROOT, CHANNEL, CHROME_ARGS như ../../../B03/2026-12-24/harness.mjs.
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
export { withGame } from '../../../B03/2026-12-24/harness.mjs';
export const out = name => fileURLToPath(new URL(name, import.meta.url));
export const NAMES = { kai: 'Kai', mai: 'Mai', jerry: 'Jerry', bona: 'Bona' };
export const BASIC = { racket: 'racket-a', shoes: 'shoes-a', pants: 'pants-a', shirt: 'shirt-a' };
export const ACCESSORIES = { ...BASIC, wristband: 'wristband-a', headband: 'headband-a', socks: 'socks-a', trail: 'trail-a' };
export const EVERYTHING = { ...ACCESSORIES, racket: 'racket-b', shoes: 'shoes-c', pants: 'pants-c', shirt: 'shirt-c' };

/** Lưu nhân vật, sân, đồ đã mua và cài đặt trước khi mở game, như một lần chơi trước để lại. Cửa hàng phụ kiện thuộc nhánh khác. */
export const saved = ({ character = 'kai', outfit = BASIC, court = 'jerry-outdoor', settings = {}, id = 'default' }) => p => p.addInitScript(({ character, outfit, court, settings, id }) => {
  if (sessionStorage.getItem('qa-saved')) return; sessionStorage.setItem('qa-saved', '1');
  localStorage.setItem('badminton.wardrobe.' + id, JSON.stringify({ version: 1, equipped: outfit, purchased: Object.values(outfit), presets: [] }));
  localStorage.setItem('badminton.profile.' + id, JSON.stringify({ version: 1, id, name: 'Khách', appearance: { avatar: character, character, outfit: 'default', court },
    settings: { sensitivity: .0022, invertY: false, volume: 0, showLanding: null, ...settings }, academy: {}, recent: [] }));
}, { character, outfit, court, settings, id });

/** Script điều khiển nhịp mô phỏng: __sim(n) chạy n tích tắc, giữa các lần gọi trận đứng yên nhưng vẫn vẽ. */
export const control = p => p.evaluate(() => { const g = __qa.game, real = g.step.bind(g); window.__free = true; g.step = dt => { if (window.__free) real(dt); };
  window.__sim = n => { for (let i = 0; i < n; i++) real(1 / 120); };
  window.__frames = n => new Promise(done => { const next = () => n-- > 0 ? requestAnimationFrame(next) : done(); next(); });
  /** Những gì hiệu ứng đang vẽ thật trong cảnh. */
  window.__effects = () => { const t = g.trail, pos = g.particles.points.geometry.drawRange.count; return { line: t.line.visible, ribbon: Boolean(t.ribbon?.visible), swoosh: g.swoosh.line.line.visible, particles: pos }; }; });

/** Ghép ảnh PNG thành một bảng JPEG có nhãn. */
export async function sheet(p, name, cells, columns, width, height) {
  const data = await p.evaluate(async ([cells, columns, w, h]) => { const c = document.createElement('canvas'); c.width = w * columns; c.height = (h + 20) * Math.ceil(cells.length / columns); const x = c.getContext('2d'); x.fillStyle = '#10243d'; x.fillRect(0, 0, c.width, c.height); x.font = '13px sans-serif';
    for (const [i, { label, png }] of cells.entries()) { const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode(); const X = i % columns * w, Y = Math.floor(i / columns) * (h + 20); x.fillStyle = '#fff'; x.fillText(label, X + 5, Y + 14);
      const k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, X, Y + 20, w, h); }
    return c.toDataURL('image/jpeg', .85); }, [cells, columns, width, height]);
  await writeFile(out(name), Buffer.from(data.split(',')[1], 'base64')); return name;
}
export const png = async (p, clip) => (await p.screenshot({ clip })).toString('base64');

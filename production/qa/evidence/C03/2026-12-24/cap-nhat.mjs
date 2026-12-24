// Tách riêng bước cuối của C03-05: bản B đã chờ sẵn, tải lại trang có lên B không. node cap-nhat.mjs
import { run, says, ready } from './harness.mjs';
const update = p => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); const w = r.installing; if (w) await new Promise(f => { const c = () => ['installed', 'redundant'].includes(w.state) && f(); w.addEventListener('statechange', c); c(); }); return Boolean(r.waiting); });
await run('cap-nhat', async t => {
  let p = await t.open(); await says(p, 'Đã lưu xong'); await ready(p);
  for (const [n, second] of [[1, false], [2, true], [3, false], [4, true]]) {
    const want = t.s.release === 'A' ? 'B' : 'A'; t.s.release = want; const waiting = await update(p);
    if (second) { const q = await t.open(); await q.close(); }
    const at = Date.now(); await p.reload(); const seen = [];
    let got; for (let i = 0; i < 3 && got !== want; i++) { if (i) await p.reload(); await p.waitForFunction(() => window.__qa, null, { timeout: 15000 }); await p.waitForTimeout(1500); got = await p.evaluate(() => window.__qa?.release); seen.push(got); }
    t.check(`lượt ${n}${second ? ', vừa đóng thẻ thứ hai' : ''}: tải lại một lần là lên ${want}`, seen[0] === want, { waiting, seen, ms: Date.now() - at });
    await ready(p);
  }
});

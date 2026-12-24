// Người chơi cảm ứng tự động: ngón chạm thật qua CDP, chỉ làm đúng điều câu gợi ý trên sân yêu cầu.
// Vòng lặp khung hình được dừng; giữa hai lần chạm, trò chơi chạy bằng chính hàm step/render của nó.
const TICKS = 4;
/** Trạng thái người chơi nhìn thấy: chỗ đứng, cầu, gợi ý, tâm ngắm. */
const look = p => p.evaluate(ticks => { const g = window.__qa.game;
  for (let i = 0; i < ticks && g.view === 'play'; i++) window.__dev.runSimulation(1 / 240);
  if (g.view === 'play') g.render(1, ticks / 120);
  const s = g.lessons.step, part = g.lessons.part, v = g.shuttle.state, answered = g.events.recent.some(e => e.seq > window.__from && e.type === 'shuttleHit' && e.data.owner === 'far');
  const play = answered && s?.finish || s, land = answered && g.shuttle.inPlay && window.__predict(v);
  return { view: g.view, text: g.lessons.status.textContent, step: s && { technique: s.technique, service: s.service, stroke: play.stroke, aim: play.aim, zone: s.zone }, part, answered,
    goal: land ? { x: land.x - .35, z: land.z + .45 } : s?.route?.[part] ?? s?.stand, route: Boolean(s?.route), me: { x: g.kai.pos.x, y: g.kai.pos.y, z: g.kai.pos.z }, bot: g.mai.pos.z,
    aim: { x: g.courtAim.x, z: g.courtAim.z }, shuttle: { x: v.pos.x, y: v.pos.y, z: v.pos.z, vy: v.vel.y, inPlay: g.shuttle.inPlay, held: g.shuttle.held },
    hits: g.events.recent.filter(e => e.seq > window.__from && e.type === 'shuttleHit').map(e => `${e.data.owner} ${e.data.shot} ${Math.round(e.data.speed * 3.6)}km/h`),
    lands: g.events.recent.filter(e => e.seq > window.__from && e.type === 'shuttleLanded').map(e => [e.data.pos.x, e.data.pos.z].map(n => +n.toFixed(2))) }; }, TICKS);
export async function prepare(p) {
  await p.evaluate(async () => { const [{ predictLanding }, { config }] = await Promise.all([import('/badminton/src/shuttle/ShuttlePhysics.ts'), import('/badminton/src/game/GameConfig.ts')]);
    window.__predict = s => predictLanding(s, config.shuttle)?.pos; });
}
/** Bắt đầu một lượt: dừng vòng lặp và nhớ mốc sự kiện. */
export const begin = p => p.evaluate(() => { const g = window.__qa.game; g.loop.stop(); g.runtime.forceRun = true; window.__from = g.events.lastSeq; g.render(1, 1 / 60); });
const centre = async (p, role) => { const r = await p.locator(`.jb-pad [data-role=${role}]`).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
/** Nơi câu gợi ý bảo đưa vòng ngắm tới: giữa vùng sáng (hoặc vòng xanh), chỉ kéo ngang, hoặc chỉ kéo lên. */
export function ringGoal(text, { aim, zone }, now) {
  if (/vòng ngắm vào vòng xanh/.test(text)) return aim;
  if (/vùng sáng|kéo nút Đập lên/.test(text)) return { x: (zone.minX + zone.maxX) / 2, z: (zone.minZ + zone.maxZ) / 2 };
  if (/kéo nút (Đánh|Đập) sang/.test(text)) return { x: aim.x, z: now.z };
  if (/kéo nút Đánh lên/.test(text)) return { x: now.x, z: now.z - 2.4 };
  return now;
}
/**
 * Chơi một lượt. `wrong`: 'far' đứng lệch, 'net' kéo xuống sát lưới khi phải trả sâu, 'late' kéo xuống sát lưới và vào vị trí trễ, 'idle' không làm gì, 'ground' đập khi đã đáp đất.
 * `until`: hàm nhận trạng thái, trả true thì dừng giữa lượt để chụp.
 */
export async function play(p, { wrong, until, onState, late = {} } = {}) {
  let stick = null, struck = null, count = 0, flown = 0, s, last = null, key = '';
  const texts = new Set(), points = () => stick ? [[1, stick.x, stick.y]] : [], anchor = p.leftHanded ? [844 - 150, 250] : [150, 250], open = p.leftHanded ? [230, 170] : [600, 170];
  // CDP: touchEnd liệt kê ngón được nhấc, các ngón khác vẫn giữ.
  const dropStick = async () => { if (stick) { const at = [1, stick.x, stick.y]; stick = null; await p.touch('touchEnd', at); } };
  const walk = async (x, z, near) => {
    const dx = x - s.me.x, dz = z - s.me.z, d = Math.hypot(dx, dz);
    if (d < near) { await dropStick(); return true; }
    const pull = Math.min(48, 14 + d * 60), to = { x: anchor[0] + dx / d * pull, y: anchor[1] + dz / d * pull };
    if (!stick) await p.touch('touchStart', [1, ...anchor]);
    stick = to; await p.touch('touchMove', [1, to.x, to.y]); return d < .2;
  };
  const slide = async (base, dx, dy) => {
    await p.touch('touchStart', ...points(), [2, ...base]); await look(p); let at = base;
    if (Math.hypot(dx, dy) > 1) for (const f of [.5, 1]) { at = [base[0] + dx * f, base[1] + dy * f]; await p.touch('touchMove', ...points(), [2, ...at]); await look(p); }
    last = await p.evaluate(() => ({ x: +window.__qa.game.courtAim.x.toFixed(2), z: +window.__qa.game.courtAim.z.toFixed(2) }));
    await p.touch('touchEnd', [2, ...at]);
  };
  /** Kéo nút: 62,4 px ứng với nửa bề ngang sân đơn, hoặc 3,3 m chiều sâu. */
  const drag = async (role, to) => { const now = await p.evaluate(() => ({ x: window.__qa.game.courtAim.x, z: window.__qa.game.courtAim.z }));
    await slide(await centre(p, role), to ? (to.x - now.x) / 2.59 * 62.4 : 0, to ? (to.z - now.z) / 3.3 * 62.4 : 0); };
  /** Vuốt vùng trống bên các nút: .017 m và .024 m cho mỗi px. */
  const swipe = to => slide(open, (to.x - s.aim.x) / .017, (to.z - s.aim.z) / .024);
  for (; count < 900; count++) {
    s = await look(p); if (s.view !== 'play') break;
    if (s.text) texts.add(s.text); await onState?.(s);
    if (until?.(s)) { await dropStick(); return { ...s, aimed: last, stopped: true, texts: [...texts] }; }
    const id = s.part + '/' + s.answered; if (id !== key) { key = id; struck = null; }
    if (wrong === 'idle' || !s.step) continue;
    if (s.route) { await walk(s.goal.x, s.goal.z, .25); continue; }
    const { button, jump } = s.step.stroke;
    if (s.step.service) {
      if (struck || count < 6) continue; struck = true;
      await swipe({ x: s.step.aim.x, z: s.step.aim.z }); await drag('serve'); continue;
    }
    if (wrong === 'late') { // Đứng lệch, kéo nút Đánh xuống sát lưới từ sớm rồi mới chạy vào: vợt gặp cầu trễ nhịp.
      const { dx = .6, dz = -1, go = 12 } = late; if (s.shuttle.inPlay) flown++;
      if (flown && !struck) { struck = true; await drag('hit', { x: s.aim.x, z: -1.5 }); }
      await walk(s.goal.x + (flown < go ? dx : 0), s.goal.z + (flown < go ? dz : 0), .08); continue;
    }
    const there = await walk(s.goal.x + (wrong === 'far' ? 1.9 : 0), s.goal.z, .12);
    if (struck || !s.shuttle.inPlay) continue;
    if (button === 'save') { if (s.shuttle.z > 0) { struck = true; await drag('save'); } continue; }
    if (!(there || wrong === 'far') || s.shuttle.vy >= 0) continue;
    if (jump) { // Gợi ý: cầu rơi được nửa đường tới đầu (từ khoảng 5,6 m xuống 1,8 m) thì chạm Nhảy rồi Đập. 'ground': không nhảy, đập khi cầu đã xuống thấp.
      if (s.shuttle.y > (wrong === 'ground' ? 2.4 : 3.7)) continue; struck = true; if (wrong !== 'ground') await drag('jump'); await drag('smash'); continue;
    }
    struck = true; await drag(button === 'smash' ? 'smash' : 'hit', wrong === 'net' ? { x: s.aim.x, z: -.5 } : ringGoal(s.text, s.step, s.aim));
  }
  await dropStick();
  return { view: s.view, hits: s.hits, lands: s.lands, aimed: last, texts: [...texts] };
}

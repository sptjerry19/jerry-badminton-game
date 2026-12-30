import type { Vector3 } from 'three';
import { emptyIntent, other, type Side } from '../../../src/game/types';
import { MatchRoster, type MatchRosterConfig, type MatchSeat } from '../../../src/game/MatchRoster';
import { Feeder } from '../../../src/training/Feeder';
import { COURTS, DRILLS, MARKS, SERVES, SHOTS, limits, type Data } from '../judge';
import { freshGuest, note, wait, type Kit } from './kit';

/** Numbers of the hands-on cases; what counts as passed is in judge.ts. */
const setup = {
  /** Low shuttle within reach, and one that only a dive reaches: where it starts and how it flies (metres, m/s). */
  low: [.45, 1.7, .4, 0, -.5, 5.6], far: [2.1, 1.7, .4, 0, -.5, 5.6], stand: [0, 3], cueMs: 1200, settleMs: 5000,
  /** Shuttle heights and depths of G01-03, as in production/qa/evidence/G01/2026-12-24/g01.mjs: top, over the net, before the floor. */
  marks: { 'cao': [[5.2, 1.2], [4.4, 0], [.5, -5.8]], 'ngang': [[1.95, 1.2], [1.8, 0], [.4, -4.8]], 'sát lưới': [[1.85, .25], [1.62, 0], [.35, -.7]] } as Record<string, number[][]>,
  watch: [1.295, 4.34], markSpread: 2, clip: { corner: [2.1, 5.9], runMs: 1500, showMs: 5200 },
  offMs: 4000, idleMs: 700, awayMs: 1000,
};
const seconds = (ms: number, fast: boolean) => fast ? Math.min(ms, 1500) : ms;
type Run = (kit: Kit, data: Data) => Promise<void>;
export interface PlayCase { id: string; how: string; run: Run }

const landscape = () => matchMedia('(orientation: landscape)').matches;
const angle = (): number => screen.orientation?.angle ?? Number(window.orientation ?? 0);
const own = (kit: Kit, type: string, seen: (e: any) => void): (() => void) => kit.game.events.on(type, (e: any) => { if (type === 'shuttleLanded' || e.owner === 'near') seen(e); });
const speed = (kit: Kit) => Math.hypot(kit.game.kai.vel.x, kit.game.kai.vel.z);
const vec = (kit: Kit, x: number, y: number, z: number): Vector3 => kit.game.kai.pos.clone().set(x, y, z);
/** Choose graphics as the settings screen does. */
export function graphics(kit: Kit, preset: 'low' | 'medium' | 'high', fps: 30 | 60 = 60): void {
  const { profiles, settingsMenu } = kit.game; profiles.settings({ ...profiles.current().profile.settings, graphics: preset, fps }); settingsMenu.reloadProfile();
}
/** The lobby is open and the tester may leave it only by touch. */
const inLobby = async (kit: Kit) => { kit.lobby(); await kit.pause(200); };

/** Aim scheme B of the touch lab: a small court map that sets the target where the finger is. */
function aimMap(kit: Kit): () => void {
  const { pad } = kit.game, input = pad.input, map = document.createElement('div'), dot = document.createElement('i');
  map.className = 'pq-map'; map.append(dot); kit.game.hud.el.append(map); document.body.classList.add('pq-mapped'); input.setAimMode('map');
  map.onpointerdown = e => { input.sync(kit.game.getTouchFrame()); if (input.pointerDown(e.pointerId, 'aim', e.clientX, e.clientY, map.getBoundingClientRect())) map.setPointerCapture(e.pointerId); e.preventDefault(); };
  map.onpointermove = e => input.pointerMove(e.pointerId, e.clientX, e.clientY);
  map.onpointerup = e => input.pointerUp(e.pointerId); map.onpointercancel = map.onlostpointercapture = e => input.pointerCancel(e.pointerId);
  const timer = setInterval(() => { const { x, z } = kit.game.courtAim; dot.style.left = `${(x / 2.59 + 1) * 50}%`; dot.style.top = `${(z + 6.7) / 6.2 * 100}%`; }, 50);
  return () => { clearInterval(timer); map.remove(); document.body.classList.remove('pq-mapped'); input.setAimMode('relative'); };
}

async function lobbyMatch(kit: Kit, d: Data): Promise<void> {
  if (note.get('fresh') !== 'B01-01') { note.set('fresh', 'B01-01'); freshGuest(); location.reload(); await new Promise(() => {}); }
  const g = kit.game; await inLobby(kit); note.set('fresh', null);
  let taps = 0, typed = false; const tap = (e: Event) => { if (e.isTrusted && !(e.target as Element).closest('.pq')) taps++; }, write = () => { typed = true; };
  addEventListener('pointerdown', tap, true); addEventListener('beforeinput', write, true);
  try {
    kit.say('Vào một trận với lựa chọn có sẵn: chạm Vào sân.');
    await kit.until(() => {
      const facts = document.querySelector('.jb-night:not([hidden]) .meta')?.textContent ?? '', difficulty = { 'Dễ': 'easy', 'Vừa': 'normal', 'Khó': 'hard' }[/Dễ|Vừa|Khó/.exec(facts)?.[0] ?? ''], points = /(\d+) điểm/.exec(facts)?.[1];
      if (difficulty && points) d.shown = { difficulty, points: Number(points) }; return g.view !== 'main';
    });
    d.taps = taps; d.typed = typed;
    await kit.until(() => g.view === 'play'); const { kind, difficulty, points, doubles = false } = g.mode; d.started = { kind, difficulty, points, doubles };
  } finally { removeEventListener('pointerdown', tap, true); removeEventListener('beforeinput', write, true); }
}

async function tutorial(kit: Kit, d: Data): Promise<void> {
  const g = kit.game, kind = () => g.lessons.tutorial?.step as string | undefined; Object.assign(d, { wrong: {}, done: {}, skipped: [], texts: [] });
  const mark = (step: string) => { d.wrong[step] = true; kit.touch('C04-01'); };
  const next = async (step: string, how: string) => { kit.say(how); await kit.until(() => kind() !== step); if (d.wrong[step]) d.done[step] = true; else d.skipped.push(step); kit.touch('C04-01'); };
  const read = kit.each(() => { const t = g.lessons.status; if (!t.hidden && t.textContent && !d.texts.includes(t.textContent)) d.texts.push(t.textContent); });
  await kit.enter({ kind: 'training', mode: 'free', academy: 'tutorial' });
  const from = g.kai.pos.clone(); kit.say('Bước 1, làm SAI trước: kéo cần sang trái, ra xa vòng vàng rồi thả.');
  await kit.until(() => kind() !== 'move' || g.kai.pos.distanceTo(from) > .8 && speed(kit) < .1); if (kind() === 'move') mark('move'); await next('move', 'Giờ làm ĐÚNG: kéo cần vào vòng vàng.');
  const aim = g.aimPoint.clone(); kit.say('Bước 2, làm SAI trước: vuốt nửa phải để chấm ngắm ra ngoài vùng xanh rồi nhấc tay.');
  await kit.until(() => kind() !== 'aim' || g.aimPoint.distanceTo(aim) > .5 && !kit.roles().length); if (kind() === 'aim') mark('aim'); await next('aim', 'Giờ làm ĐÚNG: vuốt đưa chấm ngắm vào vùng xanh.');
  // The serve drill sets its own target first; only the tester's swipe after that is their mistake.
  await kit.until(() => g.training.mode === 'serve' && g.figure.near.serve.state === 'holding' && !kit.roles().length); await kit.pause(150);
  const serveAim = g.courtAim.clone(), touches = kit.input.touch; kit.say('Bước 3, làm SAI trước: chỉ vuốt để ngắm, chưa chạm Giao cầu.');
  await kit.until(() => kind() !== 'serve' || kit.input.touch > touches && g.courtAim.distanceTo(serveAim) > .15 && !kit.roles().length); if (kind() === 'serve') mark('serve'); await next('serve', 'Giờ làm ĐÚNG: chạm Giao cầu.');
  kit.say('Bước 4, làm SAI trước: đứng yên cho cầu rơi, đừng chạm gì.'); let fell = false;
  // The next shuttle comes within the step that ended the last one, so only the landing itself tells.
  const fall = own(kit, 'shuttleLanded', e => { fell ||= e.pos.z > 0; }); try { await kit.until(() => kind() !== 'return' || fell); } finally { fall(); } if (kind() === 'return') mark('return'); await next('return', 'Giờ làm ĐÚNG: chạm Đánh khi cầu rơi tới.');
  kit.say('Chạm Vào trận đầu.'); await kit.until(() => g.view === 'play' && g.mode.kind === 'match'); read(); await kit.pause(300);
  d.match = { kind: g.mode.kind, served: false, lessonShown: !g.lessons.status.hidden }; kit.say('Chạm Giao cầu.');
  // The serve is good when the opponent plays it or the referee calls it in.
  await kit.until(() => { const s = g.shuttle.lastHitter === 'far' && g.flow.state === 'rally', r = g.flow.state === 'pointEnd' && g.flow.lastResult; if (r && r.call === 'serveFault') kit.say('Chưa vào ô. Chờ tới lượt rồi giao lại.'); return s || r && r.call === 'in' && r.winner === 'near'; });
  d.match.served = true; d.match.lessonShown ||= !g.lessons.status.hidden;
}

async function serves(kit: Kit, d: Data): Promise<void> {
  const g = kit.game; d.tries ??= []; const left = (scheme?: string) => SERVES.filter(s => (!scheme || s.scheme === scheme) && !d.tries.some((t: any) => t.key === s.key && t.good));
  for (const scheme of ['A', 'B']) {
    if (!left(scheme).length) continue;
    await kit.card({ title: `Cách ngắm ${scheme}`, text: scheme === 'A' ? 'Kéo ở nửa phải màn hình để đưa chấm ngắm. Lên trên là sâu, xuống dưới là gần lưới.' : 'Chạm thẳng vào sơ đồ sân nhỏ ở giữa để đặt điểm ngắm. Cách này chỉ dùng để so sánh.', buttons: { go: 'Bắt đầu' } });
    await kit.enter({ kind: 'training', mode: 'serve' }); const drop = scheme === 'B' ? aimMap(kit) : () => {};
    let aims = 0; const down = g.pad.input.pointerDown.bind(g.pad.input); g.pad.input.pointerDown = (id: number, role: string, ...rest: unknown[]) => { const ok = down(id, role, ...rest); if (ok && role === 'aim') aims++; return ok; };
    let shot: string | undefined, landed: any; const offs = [own(kit, 'shuttleHit', e => { shot = e.shot; }), own(kit, 'shuttleLanded', e => { landed = { x: +e.pos.x.toFixed(2), z: +e.pos.z.toFixed(2) }; }), own(kit, 'swingMissed', () => { shot ??= 'miss'; })];
    try {
      for (let want; (want = left(scheme)[0]);) {
        await kit.until(() => g.getPracticeServeCourt()?.selectable); g.setPracticeServeCourt(want.box); await kit.pause(60); aims = 0; shot = landed = undefined;
        kit.say(`Cách ${scheme} · ô ${want.box === 'right' ? 'phải' : 'trái'} · giao ${want.depth === 'short' ? 'NGẮN: ngắm sát vạch gần lưới' : 'DÀI: ngắm gần cuối sân'} rồi chạm Giao cầu`, `${4 - left(scheme).length}/4`);
        await kit.until(() => landed || shot === 'miss'); await kit.pause(120);
        const inBox = g.getPracticeServeCourt()?.lastCall === 'in', good = inBox && shot === (want.depth === 'short' ? 'serveShort' : 'serveLong');
        d.tries.push({ ...want, aims, shot, in: inBox, good, landed }); d.scrolled = scrollX + scrollY > 0; d.locked = Boolean(document.pointerLockElement); d.input = kit.input; kit.touch('C01-02');
        kit.say(good ? 'Đúng ô!' : !inBox ? 'Chưa vào ô, thử lại.' : want.depth === 'short' ? 'Đó là giao dài. Ngắm gần lưới hơn.' : 'Đó là giao ngắn. Ngắm sâu hơn.'); await kit.pause(900);
      }
    } finally { for (const off of offs) off(); delete g.pad.input.pointerDown; drop(); }
  }
}

async function jumpSmash(kit: Kit, d: Data): Promise<void> {
  const g = kit.game; d.tries ??= [];
  await kit.enter({ kind: 'training', mode: 'smash' }); kit.config.training.autoFeed = true;
  let now: any = null; const fresh = () => ({ shots: [], fingers: 0, ran: 0, peak: 0 });
  const fire = g.training.fire; g.training.fire = function (this: any, ...args: unknown[]) { g.kai.stamina.reset(); now = fresh(); return fire.apply(this, args); };
  const offs = [own(kit, 'shuttleHit', e => now?.shots.push(e.shot)), kit.each(() => {
    if (!now) return; const roles = kit.roles(), stroke = roles.some(r => r === 'hit' || r === 'smash');
    if (roles.includes('move')) { now.ran = Math.max(now.ran, speed(kit)); if (stroke) now.fingers = Math.max(now.fingers, roles.length); } now.peak = Math.max(now.peak, g.kai.pos.y);
  })];
  try {
    for (;;) {
      kit.say('Ngón trái kéo chạy tới cầu, ngón phải GIỮ Đập, ngón khác chạm Nhảy. Cầu ngay trên đầu thì nhả Đập.', d.tries.length ? `đã thử ${d.tries.length}` : '');
      await kit.until(() => now && (now.shots.length || now.peak > 0 && !g.shuttle.inPlay)); kit.config.training.autoFeed = false;
      kit.say('Thả hết các ngón.'); await kit.until(() => !kit.roles().length && g.kai.grounded && speed(kit) < limits.still && g.figure.near.swing.state === 'ready', setup.settleMs);
      const t = { ...now, ran: +now.ran.toFixed(2), peak: +now.peak.toFixed(2), end: { speed: +speed(kit).toFixed(3), swing: g.figure.near.swing.state, fingers: kit.roles().length } }; now = null;
      d.tries = [...d.tries, t].slice(-30); d.input = kit.input; kit.touch('C01-03');
      if (kit.verdict('C01-03').state !== 'open') return;
      kit.say(t.shots[0] !== 'jumpSmash' ? t.shots.length ? 'Đánh được nhưng chưa phải nhảy đập: nhảy sớm hơn một chút.' : 'Hụt cầu, thử lại.' : t.fingers < 2 ? 'Nhảy đập rồi! Lần nữa, vẫn giữ cần chạy trong lúc giữ Đập.' : 'Lần nữa: chạy tới cầu rồi thả hết tay sau cú đập.');
      await kit.pause(1500); kit.config.training.autoFeed = true;
    }
  } finally { for (const off of offs) off(); delete g.training.fire; kit.config.training.autoFeed = true; }
}

async function lowAndDive(kit: Kit, d: Data): Promise<void> {
  const g = kit.game; d.low ??= []; d.save ??= []; await kit.enter({ kind: 'training', mode: 'free' });
  for (const kind of ['low', 'save'] as const) for (;;) {
    const good = () => kit.verdict('C01-04').why.every(w => !w.includes(kind === 'low' ? 'quả thấp' : 'nhoài chạm cầu')); if (good()) break;
    kit.say(kind === 'low' ? 'Đứng yên. Cầu tới thấp trước mặt: chạm Đánh một cái.' : 'Cầu sẽ rơi xa bên PHẢI: kéo cần sang phải và chạm Cứu cầu.'); await kit.until(() => !kit.roles().length); await kit.pause(setup.cueMs);
    g.kai.stamina.reset(); g.figure.near.swing.reset(); g.place(g.kai, ...setup.stand); g.courtAim.set(0, 0, -5.4);
    const t: any = { shots: [], over: false, spent: [], dived: false, recovered: false, movedAfter: false }; let last = g.kai.stamina.value, down = false;
    const offs = [own(kit, 'shuttleHit', e => { t.shots.push(e.shot); t.contactY = +e.pos.y.toFixed(2); }), own(kit, 'shuttleLanded', e => { down = true; t.over = e.lastHitter === 'near' && e.pos.z < 0; }), kit.each(() => {
      const { value } = g.kai.stamina; if (last - value > 5) t.spent.push(+(last - value).toFixed(1)); last = value; if (g.kai.lungeDive.state === 'dive') t.dived = true;
    })];
    try {
      const [x, y, z, vx, vy, vz] = kind === 'low' ? setup.low : setup.far; g.shuttle.launch(vec(kit, x, y, z), vec(kit, vx, vy, vz), 'far');
      await kit.until(() => down || !g.shuttle.inPlay, 6000);
      if (kind === 'save') { await kit.until(() => g.kai.lungeDive.state === 'none', setup.settleMs); t.recovered = g.kai.lungeDive.state === 'none'; if (t.dived && t.recovered) { await kit.until(() => !kit.roles().length, 1500); kit.say('Đứng dậy rồi: kéo cần để đi lại.'); t.movedAfter = Boolean(await kit.until(() => kit.roles().includes('move') && speed(kit) > limits.running, 15_000)); } }
      d[kind] = [...d[kind], t].slice(-30); d.input = kit.input; kit.touch('C01-04');
      kit.say(good() ? 'Được rồi!' : t.shots.length ? kind === 'low' ? 'Chạm cầu rồi, thử lại để cầu qua lưới.' : 'Đánh trúng rồi, lần này nhớ chạm Cứu cầu.' : 'Hụt cầu, thử lại.'); await kit.pause(900);
    } finally { for (const off of offs) off(); }
  }
}

/** Buttons and panels that lie under a notch or outside the screen, by their label. */
function coveredControls(): { inset: number; covered: string[] } {
  const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);visibility:hidden'; document.body.append(probe);
  const safe = probe.getBoundingClientRect(); probe.remove();
  const parts = [...document.querySelectorAll<HTMLElement>('.jb-pad button:not([data-role=move],[data-role=aim]),.jb-pad [data-role=move] b,.jb-pause,.jb-score,.jb-energy')].filter(e => e.offsetParent !== null && e.getBoundingClientRect().width > 0);
  const covered = parts.filter(e => { const b = e.getBoundingClientRect(); return b.left < safe.left - 1 || b.right > safe.right + 1 || b.top < safe.top - 1 || b.bottom > safe.bottom + 1; }).map(e => e.ariaLabel || e.className || e.tagName);
  return { inset: Math.round(Math.max(safe.left, innerWidth - safe.right, safe.top, innerHeight - safe.bottom)), covered };
}

async function interruptions(kit: Kit, d: Data): Promise<void> {
  const g = kit.game; if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  /** A live rally of a real bot match whose shuttle hangs in the air, so there is time to hold and turn. */
  const rally = async () => {
    kit.say('Đang vào trận…'); g.autopilot = true; await kit.enter({ kind: 'match', difficulty: 'easy', points: 11 }); await kit.until(() => g.flow.state === 'rally'); g.autopilot = false;
    g.shuttle.hold(vec(kit, 0, 3, -3)); g.figure.near.swing.reset(); await kit.pause(100);
  };
  let swings = 0; const count = () => { swings++; }, offs = [own(kit, 'shuttleHit', count), own(kit, 'swingMissed', count)], charging = () => kit.roles().some(r => r === 'hit' || r === 'smash');
  /** What an old finger would leave behind once play goes on: movement, a charge or a stroke nobody asked for. */
  const resume = async (r: Data) => {
    kit.say('Chạm Tiếp tục, rồi nhấc hết ngón tay.'); await kit.until(() => g.view === 'play' && !document.hidden && landscape()); swings = 0; await kit.pause(setup.idleMs);
    const stuck: string[] = []; if (!kit.roles().length) { if (speed(kit) > limits.still) stuck.push('vẫn chạy'); if (g.figure.near.swing.state === 'charging') stuck.push('vẫn giữ lực'); } r.stuck = stuck.join(', '); r.swings = swings;
    let answered = false; const watch = kit.each(() => { answered ||= charging() && g.figure.near.swing.state === 'charging'; });
    // With the shuttle out of reach a tap only winds up and lets go, so the wind-up is the answer to a new touch.
    kit.say('Chạm Đánh một cái.'); await kit.until(() => answered || swings > r.swings); watch(); r.resumed = true; await kit.pause(600);
  };
  try {
    if (!(d.rotate?.resumed)) {
      const r: Data = d.rotate = { angles: [angle()], covered: [], inset: 0 }; await rally();
      const look = () => { const { inset, covered } = coveredControls(); r.inset = Math.max(r.inset, inset); r.covered = [...new Set([...r.covered, ...covered])]; }; look();
      kit.say('Giữ cần chạy bằng tay trái và giữ nút Đánh bằng tay phải.'); await kit.until(() => kit.roles().includes('move') && charging()); r.held = true;
      kit.say('Vẫn giữ, xoay máy DỌC.'); await kit.until(() => !landscape()); await kit.pause(400); r.portrait = true;
      r.hint = [...document.querySelectorAll<HTMLElement>('.jb-rotate')].some(e => getComputedStyle(e).display !== 'none');
      if (g.pad.input.contacts.size) r.stuck = 'nút vẫn giữ ở màn dọc';
      const turned = new Set<number>(); const seen = () => { if (landscape()) turned.add(angle()); return turned; };
      kit.say('Xoay ngang theo chiều NGƯỢC lại với lúc đầu.'); await kit.until(() => [...seen()].some(a => a !== r.angles[0])); r.angles = [...new Set([...r.angles, ...turned])]; const early = r.stuck;
      await resume(r); r.stuck = [early, r.stuck].filter(Boolean).join(', '); look(); kit.touch('C02-02');
    }
    const a: Data = d.away = {}; await rally(); kit.say('Giữ nút Đánh và đừng nhấc tay.'); await kit.until(charging); a.held = true;
    let left = 0; const away = () => { if (document.hidden) left = Date.now(); else if (left) a.hiddenMs = Math.max(a.hiddenMs ?? 0, Date.now() - left); }; document.addEventListener('visibilitychange', away); swings = 0;
    try { kit.say('Vẫn giữ nút, về màn hình chính của điện thoại, chờ hai giây rồi mở lại trang này.'); await kit.until(() => a.hiddenMs >= setup.awayMs && !document.hidden); } finally { document.removeEventListener('visibilitychange', away); }
    if (g.view === 'play' && g.flow.state !== 'gameOver' && g.pad.input.contacts.size) a.stuck = 'nút vẫn giữ sau khi quay lại'; const early = a.stuck;
    await resume(a); a.stuck = [early, a.stuck].filter(Boolean).join(', ');
  } finally { for (const off of offs) off(); g.autopilot = false; }
}

async function drillsAndMatch(kit: Kit, d: Data): Promise<void> {
  const g = kit.game, { training } = kit.config; let feeds = 0, resets = 0, before = 0;
  if (!d.drills?.reset) {
    const t: Data = d.drills = { opened: [] }; await kit.enter({ kind: 'training', mode: 'free' }); training.autoFeed = true;
    const fire = g.training.fire, reset = g.training.stats.reset, stats = () => { const s = g.training.stats.snapshot(); return s.hits + s.misses; };
    g.training.fire = function (this: any, ...a: unknown[]) { feeds++; return fire.apply(this, a); }; g.training.stats.reset = function (this: any) { before = stats(); resets++; return reset.apply(this); };
    let mode = 'free'; const follow = kit.each(() => { if (g.training.mode !== mode) { mode = g.training.mode; if (!t.opened.includes(mode)) t.opened.push(mode); } });
    try {
      const names: Record<string, string> = { smash: 'Đập', defense: 'Phòng thủ', net: 'Bỏ nhỏ', serve: 'Giao', free: 'Tự do' };
      for (const drill of DRILLS) { if (t.opened.includes(drill)) continue; kit.say(`Hàng nút phía trên: chạm ${names[drill]}.`, `${t.opened.length}/5`); await kit.until(() => t.opened.includes(drill)); }
      kit.say('Hàng nút phía trên: chạm Đập, rồi Tự bắn để TẮT.'); await kit.until(() => g.training.mode === 'smash' && !training.autoFeed); feeds = 0;
      kit.say('Đợi vài giây, đừng chạm gì…'); await kit.pause(setup.offMs); t.offFeeds = feeds; t.off = feeds === 0;
      feeds = 0; kit.say('Chạm Bắn cầu một lần.'); await kit.until(() => feeds > 0); kit.say('Đợi một chút…'); await kit.pause(setup.offMs / 2); t.manualFeeds = feeds; t.manual = feeds === 1;
      feeds = 0; kit.say('Chạm Tự bắn để BẬT lại.'); await kit.until(() => training.autoFeed); await kit.until(() => feeds > 0, 8000); t.on = feeds > 0;
      kit.say('Đánh trúng một quả để có số liệu.'); await kit.until(() => stats() > 0); resets = 0; kit.say('Chạm Đặt lại.'); await kit.until(() => resets > 0); await kit.pause(50); t.reset = before > 0 && stats() === 0;
    } finally { follow(); delete g.training.fire; delete g.training.stats.reset; }
    d.input = { ...kit.input }; kit.touch('C02-04');
  }
  const m: Data = d.match = { points: limits.points }; await kit.enter({ kind: 'match', difficulty: 'easy', points: limits.points });
  const auto = kit.each(() => { if (g.autopilot) m.auto = true; });
  kit.say('Chơi hết trận 11 điểm với máy mức Dễ. Thắng hay thua đều được.'); setTimeout(() => { if (g.view === 'play') kit.say(''); }, 5000);
  await kit.until(() => g.view === 'result'); auto(); m.score = { ...g.flow.rules.score }; m.over = true; d.input = kit.input; kit.touch('C02-04');
  kit.say('Chạm nút về sảnh.'); await kit.until(() => g.view === 'main'); m.lobby = true; d.input = kit.input;
}

/** Swipes on request, in mixed order and without telling how the game read them, then a match held upright. */
async function swipes(kit: Kit, d: Data): Promise<void> {
  const g = kit.game, { swipe } = g.pad, { profiles, settingsMenu } = g, before = profiles.current().profile.settings.moveAssist;
  const assist = (moveAssist: boolean) => { profiles.settings({ ...profiles.current().profile.settings, moveAssist }); settingsMenu.reloadProfile(); };
  const m: Data = d.match ??= {}; let playing = false; const gone = () => { if (playing) { m.left = (m.left ?? 0) + 1; kit.touch('C10-05'); } }; addEventListener('pagehide', gone);
  try {
    assist(true); d.swipes ??= []; kit.say('Cầm máy DỌC, một tay.'); await kit.until(() => !landscape());
    if (d.swipes.length < limits.swipes) {
      await kit.enter({ kind: 'training', mode: 'free' }); kit.frozen = true; let last: Data | null = null; const read = swipe.up, clear = swipe.clear;
      // The order is noted here and goes no further, so nothing on screen tells the tester where the threshold lies.
      swipe.up = function (this: any, ...a: unknown[]) { this.lastSpeed = 0; const held = this.id === a[0], got = read.apply(this, a); if (held) last = { got, speed: Math.round(this.lastSpeed * 100) / 100 }; return null; };
      try {
        // Every four swipes hold each stroke and side once, so stopping early keeps both halves even.
        const four = ['drop', 'clear'].flatMap(stroke => ['left', 'right'].map(side => ({ stroke, side }))); let round: typeof four = [];
        while (d.swipes.length < limits.swipes) {
          if (!round.length) round = [...four].sort(() => Math.random() - .5); const want = round.pop()!; last = null;
          kit.say(`Vuốt ${want.stroke === 'drop' ? 'NHẸ' : 'MẠNH'} sang ${want.side === 'left' ? 'TRÁI' : 'PHẢI'}`, `${d.swipes.length}/${limits.swipes}`); await kit.until(() => last); d.swipes.push({ want, ...last! }); d.input = { ...kit.input }; kit.touch('C10-05');
          kit.say('…', `${d.swipes.length}/${limits.swipes}`); await kit.pause(350);
        }
      } finally { delete swipe.up; kit.frozen = false; clear.call(swipe); }
    }
    Object.assign(m, { over: false, points: limits.points, upright: true }); await kit.enter({ kind: 'match', difficulty: 'easy', points: limits.points }); playing = true;
    kit.say('Chơi hết trận 11 điểm. Vuốt nhẹ là bỏ nhỏ, vuốt mạnh là phông. Thắng hay thua đều được.'); setTimeout(() => { if (g.view === 'play') kit.say(''); }, 6000);
    let frames = 0, ms = 0, at = performance.now(), on = true; const draw = () => { const t = performance.now(), gap = t - at; at = t; if (g.view === 'play' && gap < 1000) { frames++; ms += gap; if (landscape()) m.upright = false; } if (on) requestAnimationFrame(draw); }; requestAnimationFrame(draw);
    try { await kit.until(() => g.view === 'result'); } finally { on = false; }
    playing = false; Object.assign(m, { score: { ...g.flow.rules.score }, fps: Math.round(frames * 1000 / ms), over: true }); d.input = { ...kit.input }; kit.touch('C10-05');
    const body = document.createElement('div'); body.className = 'pq-form';
    const pick = (title: string, options: string[]) => { const l = document.createElement('label'), s = document.createElement('select'); l.textContent = title; s.append(...options.map(t => new Option(t, t))); l.append(s); body.append(l); return s; };
    const feel = pick('Trận vừa rồi', ['vừa', 'quá dễ', 'dễ', 'khó', 'quá khó']), misread = pick('Số lần game hiểu nhầm cú vuốt', ['0', '1', '2', '3', '4', '5 trở lên']);
    await kit.card({ title: 'Cảm nhận', text: 'Chọn theo cảm giác của bạn.', body, buttons: { ok: 'Lưu' } }); d.feel = feel.value; d.misread = misread.value;
  } finally { removeEventListener('pagehide', gone); assist(before); }
}

async function sameCourt(kit: Kit, d: Data): Promise<void> {
  const g = kit.game, name = (id: string) => ({ 'jerry-outdoor': 'Jerry Outdoor', 'school-court': 'School Court' })[id]!; d.first = COURTS[0];
  const start = async (court: string, how: string) => { await inLobby(kit); kit.say(how); await kit.until(() => { if (g.view === 'play' && g.courtScene.id !== court) { kit.say(`Đó là sân khác. ${how}`); g.show('main'); } return g.view === 'play' && g.courtScene.id === court; }); };
  await kit.enter({ kind: 'match', difficulty: 'easy', points: 11 }, d.first); kit.say('Chạm Giao cầu.'); await kit.until(() => g.flow.rules.score.near + g.flow.rules.score.far > 0); await kit.pause(500);
  await start('school-court', `Chạm Chọn map → ${name('school-court')}, rồi Chơi ngay → Vào sân.`); d.other = g.courtScene.id; kit.say('Chạm Giao cầu.'); await kit.until(() => g.flow.rules.score.near + g.flow.rules.score.far > 0); await kit.pause(500);
  await start(d.first, `Chọn lại ${name(d.first)}, rồi Chơi ngay → Vào sân.`); await kit.pause(300);
  const count = (is: (o: any) => boolean) => { let n = 0; g.scene.traverse((o: any) => { n += Number(is(o)); }); return n; }, { near, far } = g.flow.rules.score;
  d.again = { court: g.courtScene.id, near, far, nets: count(o => o.name === 'court-net'), mats: count(o => o.name === 'court-mat'), boards: count(o => o.name === 'court-scoreboard'), venues: COURTS.filter(id => count(o => o.name === id)) };
}

/** Bot match seen from one end, with everything on court standing still until `frozen` is lifted. */
async function stage(kit: Kit, court: string, cam: Side): Promise<void> {
  const g = kit.game, seat = (id: string, side: Side, characterId: string) => ({ id, teamId: side === 'near' ? 'A' : 'B', side, characterId, displayName: characterId, inputSource: 'bot' }) as MatchSeat;
  const roster: MatchRosterConfig = { localControllerSeatId: null, viewerSeatId: cam === 'near' ? 's1' : 's2', seats: [seat('s1', 'near', 'kai'), seat('s2', 'far', 'mai')] };
  g.nextRoster = new MatchRoster(roster);
  kit.frozen = false; await kit.enter({ kind: 'match', difficulty: 'normal', points: 21 }, court); kit.frozen = true;
  g.renderer.localClippingEnabled = cam === 'far'; g.courtScene.openFarEnd(cam === 'far'); g.applyGraphics();
  // Both ends look from the same depth. Closer to the net the top of a high shuttle leaves the picture, on every court.
  g.place(g.player(cam), ...(cam === 'near' ? setup.watch : [-setup.watch[0], -setup.watch[1]]));
}
async function seeShuttle(kit: Kit, d: Data): Promise<void> {
  const g = kit.game, pane = document.createElement('div'), blind = document.createElement('button'); d.taps ??= {}; d.clear ??= {};
  pane.className = 'pq-pane'; blind.className = 'pq-blind'; blind.textContent = 'Không thấy cầu';
  const views = COURTS.flatMap(court => (['near', 'far'] as const).map(cam => ({ court, cam, key: [court, cam].join(' · ') })));
  try {
    for (const [n, { court, cam, key }] of views.entries()) {
      const marks = SHOTS.flatMap(shot => MARKS.map((mark, i) => ({ key: [key, shot, mark].join(' · '), at: setup.marks[shot][i] }))), todo = marks.filter(m => d.taps[m.key] === undefined); if (!todo.length && d.clear[key] !== undefined) continue;
      graphics(kit, 'medium'); await stage(kit, court, cam); const s = cam === 'near' ? 1 : -1; await kit.pause(300);
      if (todo.length) {
        g.hud.hide(); document.body.append(pane, blind);
        for (const mark of todo) {
          g.shuttle.hold(vec(kit, (Math.random() * 2 - 1) * setup.markSpread, mark.at[0], mark.at[1] * s)); await wait(60);
          kit.say(`Sân ${n + 1}/16 · chạm vào quả cầu`, `${marks.filter(m => d.taps[m.key] !== undefined).length}/9`);
          let hit: number | null = null; pane.onpointerdown = e => { const p = g.shuttleView.root.position.clone().project(g.camera); hit = Math.round(Math.hypot((p.x + 1) / 2 * innerWidth - e.clientX, (1 - p.y) / 2 * innerHeight - e.clientY)); }; blind.onclick = () => { hit = 999; };
          await kit.until(() => hit !== null); d.taps[mark.key] = hit!; if (hit! > limits.pointAtPx) await kit.photo(`cau-${mark.key}`); kit.touch('G01-03');
        }
        pane.remove(); blind.remove(); g.hud.show();
      }
      // Shadows on, a run back to the corner and a jump smash, filmed from behind that player.
      graphics(kit, 'high'); const me = g.player(cam), end = performance.now() + seconds(setup.clip.showMs, kit.hello.fast), started = performance.now(); let fed = false, struck = false;
      g.flow.onServeOutcome('served'); g.flow.referee.onHit(other(g.flow.rules.server)); g.kai.restrictTo(null); g.mai.restrictTo(null); g.place(me, 0, 2.6 * s); g.shuttle.hold(vec(kit, 0, 1.2, -5.5 * s));
      const bot = g.bot; g.bot = (_dt: number, side: Side) => {
        const i = emptyIntent(); i.facingYaw = side === 'near' ? 0 : Math.PI; if (side !== cam) return i;
        const [cx, cz] = setup.clip.corner, dx = cx * s - me.pos.x, dz = cz * s - me.pos.z, far = Math.hypot(dx, dz), go = far > .06 ? Math.min(1, far * 4) / far : 0; i.moveX = s * dx * go; i.moveY = -s * dz * go; i.aim.set(.5 * s, 0, -4.8 * s);
        if (!fed && performance.now() - started > setup.clip.runMs) { fed = true; new Feeder({ launch: (p: Vector3, v: Vector3) => g.shuttle.launch(vec(kit, p.x * s, p.y, p.z * s), vec(kit, v.x * s, v.y, v.z * s), other(cam)) }).feed('lift', vec(kit, cx + .35, 0, cz - .45)); }
        if (fed && !struck && far < .2 && g.shuttle.state.vel.y < 0) { struck = true; i.jumpPressed = i.smashPressed = true; } return i;
      };
      try { kit.say('Xem đoạn này: người chơi chạy lùi rồi nhảy đập.'); kit.frozen = false; await kit.until(() => performance.now() > end); } finally { g.bot = bot; kit.frozen = true; }
      d.clear[key] = await kit.ask(`Sân ${n + 1}/16`, 'Có nhìn rõ người chơi, chấm ngắm và quả cầu suốt đoạn vừa rồi, không bị khán đài, mái hay tường che, và mỗi người chỉ có một bóng?', 'Rõ', 'Bị che hoặc bóng đôi'); if (!d.clear[key]) await kit.photo(`che-${key}`); kit.touch('G01-03');
    }
  } finally { pane.remove(); blind.remove(); kit.frozen = false; graphics(kit, 'high'); }
}

/** Files of the running version, and how many of them the service worker keeps. */
async function savedFiles(): Promise<{ files: number; saved: number }> {
  try {
    const text = await (await fetch(import.meta.env.BASE_URL + 'sw.js')).text(), version = JSON.parse(/VERSION = (".*?")/.exec(text)![1]), files = Object.keys(JSON.parse(/ASSETS = (\{[\s\S]*?\n\})/.exec(text)![1]));
    const cache = await caches.open('jerry-badminton-' + version), found = await Promise.all(files.map(f => cache.match(f, { ignoreVary: true }))); return { files: files.length, saved: found.filter(Boolean).length };
  } catch { return { files: 0, saved: 0 }; }
}
const installed = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement || (navigator as any).standalone === true;
async function install(kit: Kit, d: Data): Promise<void> {
  const g = kit.game, online = async () => Boolean(await kit.call('GET', '/ping')), iphone = kit.platform === 'iphone';
  if (!isSecureContext) { await kit.card({ title: 'Cần kết nối an toàn', text: ['Cài và chơi khi mất mạng chỉ chạy trên địa chỉ an toàn. Làm bước "Cài lên màn hình chính" trong HUONG-DAN.md rồi mở lại trang.'], buttons: { ok: 'Đã hiểu' } }); throw new Error('trang chưa ở địa chỉ an toàn'); }
  if (!d.installed?.named) {
    if (!installed()) {
      const { files, saved } = await savedFiles(); if (!files || saved < files) { kit.say('Đang tải trước dữ liệu…'); await kit.until(() => navigator.serviceWorker?.controller, 60_000); for (let i = 0; i < 120; i++) { const s = await savedFiles(); kit.say(`Đang tải trước dữ liệu: ${s.saved}/${s.files} tệp`); if (s.files && s.saved === s.files) break; await kit.pause(1000); } }
      await kit.flush(); note.set('install', true);
      await kit.card({ title: 'Thêm vào màn hình chính', text: iphone ? ['Chạm nút Chia sẻ của Safari → Thêm vào MH chính → Thêm.', 'Đóng Safari rồi mở game từ biểu tượng vừa tạo.'] : ['Chạm ⋮ của Chrome → Thêm vào màn hình chính → Cài đặt.', 'Đóng Chrome rồi mở game từ biểu tượng vừa tạo.'], buttons: { wait: 'Tôi sẽ mở từ biểu tượng' } });
      await kit.pause(24 * 3600_000);
    }
    const i: Data = d.installed = { standalone: true }; kit.say('Đang lưu dữ liệu…');
    for (let n = 0; n < 120; n++) { Object.assign(i, await savedFiles()); if (i.files && i.files === i.saved) break; await kit.pause(1000); }
    await kit.until(() => note.get('ready'), 15_000); d.ready = note.get('ready') === true; i.named = await kit.ask('Biểu tượng', 'Biểu tượng ngoài màn hình chính có đúng hình và tên "Jerry Badminton" không?'); kit.touch('C03-03'); await kit.flush();
  }
  if (await online() || !d.offline?.booted) {
    note.set('offline', true); while (await online()) await kit.card({ title: 'Tắt mạng', text: ['1. Đóng hẳn game (vuốt khỏi danh sách ứng dụng).', '2. Bật chế độ máy bay và tắt cả Wi-Fi.', '3. Mở lại game từ biểu tượng.'], note: 'Bộ kiểm thử tự nhận ra khi trang được mở lúc không có mạng.', buttons: { ok: 'Kiểm tra lại' } });
    // Only a page that was itself opened without a network proves the saved copy works.
    if (!kit.bornOffline) { await kit.card({ title: 'Mở lại game', text: 'Đã mất mạng. Giờ đóng hẳn game rồi mở lại từ biểu tượng.', buttons: { ok: 'Tôi sẽ mở lại' } }); await kit.pause(24 * 3600_000); }
  }
  const o: Data = d.offline = { ...d.offline, standalone: installed(), booted: kit.bornOffline }; note.set('offline', null); note.set('install', null); kit.touch('C03-03');
  await kit.enter({ kind: 'training', mode: 'smash' }, 'jerry-outdoor', { near: 'kai', far: 'mai' }); o.character = g.roster.picks?.near; o.court = g.courtScene.id; kit.config.training.autoFeed = true;
  let hit = false; const fire = g.training.fire; g.training.fire = function (this: any, ...a: unknown[]) { o.fed = true; return fire.apply(this, a); }; const off = own(kit, 'shuttleHit', () => { hit = true; });
  try { kit.say('Không có mạng: đánh trúng một quả của máy bắn.'); await kit.until(() => o.fed && hit); o.hit = true; } finally { off(); delete g.training.fire; } kit.touch('C03-03');
  await kit.enter({ kind: 'match', difficulty: 'easy', points: 11 }, 'jerry-outdoor', { near: 'kai', far: 'mai' }); kit.say('Giao cầu và chơi tới khi có điểm.');
  await kit.until(() => { if (['.jb-login-form', '.jb-online:not([hidden])'].some(s => document.querySelector<HTMLElement>(s)?.offsetParent)) o.asked = true; return g.flow.rules.score.near + g.flow.rules.score.far > 0; }); o.scored = true; kit.touch('C03-03');
  await kit.card({ title: 'Xong phần không có mạng', text: 'Tắt chế độ máy bay, bật lại Wi-Fi. Kết quả tự gửi về máy tính.', buttons: { ok: 'Đã bật mạng' } });
}

/** Three graphics presets, held still for a look and their real numbers. */
async function presets(kit: Kit, d: Data): Promise<void> {
  const g = kit.game, names = { low: 'Thấp', medium: 'Vừa', high: 'Cao' } as const; d.presets ??= {};
  try {
    for (const preset of ['low', 'medium', 'high'] as const) {
      if (d.presets[preset]?.clear !== undefined) continue; graphics(kit, preset); await stage(kit, COURTS[0], 'near'); g.shuttle.hold(vec(kit, -1, 2.4, -1)); await kit.pause(1200);
      const info = g.renderer.info.render, canvas = g.renderer.domElement, p: Data = d.presets[preset] = { dpr: devicePixelRatio, pixelRatio: g.renderer.getPixelRatio(), canvas: [canvas.width, canvas.height], calls: info.calls, triangles: info.triangles };
      g.courtScene.root.traverse((o: any) => { if (o.isDirectionalLight) p.shadows = o.castShadow; if (o.name === 'Spectators') p.spectators = o.visible; }); await kit.photo(`do-hoa-${preset}`);
      kit.say(`Đồ họa ${names[preset]}: nhìn quả cầu, lưới và các vạch.`); await kit.pause(seconds(2500, kit.hello.fast)); p.clear = await kit.ask(`Đồ họa ${names[preset]}`, 'Quả cầu, lưới và vạch biên có nhìn rõ không?', 'Rõ', 'Không rõ'); kit.touch('C03-02');
    }
  } finally { kit.frozen = false; }
}

/** Hands-on cases in the order that saves the most time. */
export const PLAY_CASES: readonly PlayCase[] = [
  { id: 'B01-01', how: 'Trang sẽ tải lại như người mới. Từ sảnh, vào một trận với lựa chọn có sẵn.', run: lobbyMatch },
  { id: 'C04-01', how: 'Học bốn thao tác. Mỗi bước làm sai một lần trước, rồi làm đúng.', run: tutorial },
  { id: 'C01-02', how: 'Giao tám quả: hai cách ngắm, hai ô, ngắn và dài.', run: serves },
  { id: 'C01-03', how: 'Cầu bắn cao liên tục. Chạy tới, giữ Đập, chạm Nhảy rồi nhả Đập.', run: jumpSmash },
  { id: 'C01-04', how: 'Đỡ một quả thấp, rồi nhoài cứu một quả xa.', run: lowAndDive },
  { id: 'C02-02', how: 'Tắt khóa xoay màn hình trước. Đang giữ nút thì xoay máy, rồi chuyển ứng dụng.', run: interruptions },
  { id: 'C02-04', how: 'Đi qua năm bài tập, rồi chơi trọn một trận 11 điểm.', run: drillsAndMatch },
  { id: 'C10-05', how: 'Cầm máy dọc, một tay. Vuốt 40 lần nhẹ hoặc mạnh theo lời nhắc, rồi chơi một trận 11 điểm chỉ bằng vuốt.', run: swipes },
  { id: 'G01-01', how: 'Đổi sang sân khác rồi quay lại sân đầu, tất cả từ sảnh.', run: sameCourt },
  { id: 'C03-02', how: 'Nhìn ba mức đồ họa. Phần đo 10 phút chạy cùng lượt đo tự động.', run: presets },
  { id: 'G01-03', how: 'Tám sân, hai phía: chạm vào quả cầu mỗi lần nó hiện ra. Khoảng năm phút.', run: seeShuttle },
  { id: 'C03-03', how: 'Cài game lên màn hình chính, rồi mở lại khi đã tắt mạng.', run: install },
];

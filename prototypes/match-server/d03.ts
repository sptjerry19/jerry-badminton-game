import type { Vector3 } from 'three';
import { COURT } from '../../src/court/CourtGeometry';
import { config } from '../../src/game/GameConfig';
import { NetClient } from '../../src/net/NetClient';
import { netConfig } from '../../src/net/NetConfig';
import { NetworkSim } from '../../src/net/NetworkSim';
import { BUTTON, PROTOCOL_VERSION, type ClientPacket, type Snapshot } from '../../src/net/Protocol';
import type { Side } from '../../src/game/types';
import { predictLanding } from '../../src/shuttle/ShuttlePhysics';
import { AutoPlayer } from './AutoPlayer';
import { online } from './online';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = document.querySelector('canvas')!, ctx = canvas.getContext('2d')!;
const status = $('status'), scoreText = $('score'), debug = $('debug'), menu = $<HTMLDialogElement>('menu'), network = $<HTMLSelectElement>('network');
const query = new URLSearchParams(location.search);
// A token means d03-server.mjs; without one the page plays through the real service (npm run server).
const hot = query.has('token') ? import.meta.hot! : online(query.get('room'));
const SCALE = 48, TICK_MS = 1000 / netConfig.tickRate, MAX_CATCH_UP_TICKS = 1200;

if (query.has('net')) network.value = query.get('net')!;
const profile = () => {
  const [rttMs, jitterMs, lossPercent] = network.value.split('/').map(Number);
  return { rttMs, jitterMs, lossPercent, duplicatePercent: lossPercent, reorderPercent: lossPercent };
};
const up = new NetworkSim<ClientPacket>(profile(), 42), down = new NetworkSim<Snapshot>(profile(), 43);
network.addEventListener('change', () => { up.profile = down.profile = profile(); network.blur(); });

let client: NetClient | null = null, bot: AutoPlayer | null = null, side: Side = 'near', sign = 1;
let begun = 0, ticks = 0, closed = false, note = '', noteUntil = 0;
const keys = new Set<string>();

hot.on('d03:waiting', () => { status.textContent = 'Bạn là A. Đang chờ cửa sổ thứ hai…'; });
hot.on('d03:refused', (m: { why: string }) => { status.textContent = m.why; });
hot.on('d03:start', (m: { side: Side; match: string }) => {
  side = m.side; sign = side === 'near' ? 1 : -1;
  client = new NetClient({ match: m.match, side, send: p => up.send(performance.now(), p) });
  client.set({ aimZ: -sign * 5 });
  if (query.get('auto') === '1') bot = new AutoPlayer(client, side, side === 'near' ? 42 : 43);
  begun = performance.now(); ticks = 0;
  Object.assign(window, { d03: client });
});
hot.on('d03:snapshot', (s: Snapshot) => down.send(performance.now(), s));
hot.on('d03:closed', (m: { why: string; report: unknown }) => {
  closed = true; if (menu.open) menu.close();
  Object.assign(window, { d03Report: m.report });
  const winner = client?.latest?.winner;
  status.textContent = m.why === 'finished' && winner ? (winner === side ? 'Bạn thắng.' : 'Bạn thua.') + ' Tải lại cả hai trang để đấu tiếp.'
    : m.why === 'left' ? 'Một bên đã rời trận. Tải lại cả hai trang để đấu lại.' : 'Trận đã dừng: ' + m.why;
});
hot.send('d03:join', { version: PROTOCOL_VERSION, token: query.get('token'), room: query.get('room') ?? 'local' });

function pump() {
  if (!client || closed) return;
  const now = performance.now();
  for (const s of down.poll(now)) client.receive(s);
  let due = Math.floor((now - begun) / TICK_MS) - ticks;
  if (due > MAX_CATCH_UP_TICKS) { ticks += due - MAX_CATCH_UP_TICKS; due = MAX_CATCH_UP_TICKS; }
  for (; due > 0; due--, ticks++) { if (bot) bot.think(); else move(); client.advance(); }
  for (const p of up.poll(now)) hot.send('d03:input', p);
}
function move() {
  const held = (code: string) => keys.has(code) ? 1 : 0;
  client!.set({ moveX: held('KeyD') - held('KeyA'), moveY: held('KeyW') - held('KeyS'),
    buttons: (held('ShiftLeft') || held('ShiftRight') ? BUTTON.sprint : 0) | (held('KeyS') ? BUTTON.backHeld : 0) });
}
setInterval(pump, 4);

/** Own half is always at the bottom, so both players steer the same way. */
const px = (x: number) => canvas.width / 2 + x * sign * SCALE, py = (z: number) => canvas.height / 2 + z * sign * SCALE;
function dot(p: Vector3, r: number, color: string, label = '') {
  ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(px(p.x), py(p.z), r, r * 0.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px(p.x), py(p.z) - p.y * 26, r, 0, 7); ctx.fill();
  if (label) { ctx.fillStyle = '#0b1620'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, px(p.x), py(p.z) - p.y * 26 + 5); }
}
function draw() {
  requestAnimationFrame(draw);
  if (!client?.latest) return;
  const v = client.view(), w = COURT.singlesHalfWidth, l = COURT.halfLength;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  const line = (x0: number, z0: number, x1: number, z1: number) => { ctx.beginPath(); ctx.moveTo(px(x0), py(z0)); ctx.lineTo(px(x1), py(z1)); ctx.stroke(); };
  ctx.strokeRect(canvas.width / 2 - w * SCALE, canvas.height / 2 - l * SCALE, w * 2 * SCALE, l * 2 * SCALE);
  for (const s of [1, -1]) { line(-w, s * COURT.shortService, w, s * COURT.shortService); line(0, s * COURT.shortService, 0, s * l); }
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 4; line(-COURT.postX, 0, COURT.postX, 0);
  const { shuttle } = client, landing = !client.menuOpen && shuttle.inPlay && shuttle.lastHitter && shuttle.lastHitter !== side
    ? predictLanding(shuttle.state, config.shuttle) : null;
  if (landing) { ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px(landing.pos.x), py(landing.pos.z), config.swing.receiveLandingRadius * SCALE, 0, 7); ctx.stroke(); }
  dot(v.foe, 15, '#ffbf72', side === 'near' ? 'B' : 'A'); dot(v.me, 15, '#50ddfe', side === 'near' ? 'A' : 'B'); dot(v.shuttle, 6, '#fff');
  for (const e of client.effects.splice(0)) {
    if (e.type === 'hit' && e.owner === side) { note = { perfect: 'Hoàn hảo', good: 'Tốt', poor: 'Lệch nhịp' }[e.grade]; noteUntil = performance.now() + 900; }
    if (e.type === 'rally') { note = (e.winner === side ? 'Bạn được điểm' : 'Đối thủ được điểm') + ' · ' + e.call; noteUntil = performance.now() + 1800; }
  }
  if (performance.now() < noteUntil) { ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center'; ctx.fillText(note, canvas.width / 2, canvas.height / 2 - 14); }
  scoreText.textContent = `Bạn ${v.score[side]} – ${v.score[side === 'near' ? 'far' : 'near']} Đối thủ`;
  if (!closed) status.textContent = `Bạn là ${side === 'near' ? 'A' : 'B'} · ${v.server === side ? 'Bạn giao' : 'Đối thủ giao'} · Pha ${v.rally + 1}`;
  const q = client.stats();
  debug.textContent = `Tick máy chủ ${client.latest.tick}, đi trước ${q.leadTicks} tick\nXác nhận lệnh p95 ${q.inputAckP95Ms.toFixed(0)} ms`
    + `\nSửa vị trí ${q.corrections} lần, p95 ${(q.correctionP95Metres * 100).toFixed(1)} cm\nLệnh chờ ${client.pending.length}`;
}
draw();

window.addEventListener('keydown', e => {
  if (e.repeat || !client || closed || menu.open) return;
  if (e.code === 'Escape') { e.preventDefault(); openMenu(); return; }
  keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); client.press('jumpPressed'); }
  if (e.code === 'KeyQ') client.press('lungePressed');
  if (e.code === 'KeyE') client.press('smashPressed');
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect();
  client?.set({ aimX: ((e.clientX - r.left) - canvas.width / 2) / SCALE * sign, aimZ: ((e.clientY - r.top) - canvas.height / 2) / SCALE * sign });
});
canvas.addEventListener('pointerdown', e => { if (e.button !== 1) client?.press(e.button === 2 ? 'softPressed' : 'powerPressed'); });
window.addEventListener('pointerup', e => { if (e.button !== 1) client?.press(e.button === 2 ? 'softReleased' : 'powerReleased'); });
canvas.addEventListener('contextmenu', e => e.preventDefault());

function openMenu() {
  keys.clear(); client!.openMenu();
  $('menuText').textContent = 'Trận vẫn đang chạy trên máy chủ.'; $('leave').textContent = 'Rời trận';
  menu.showModal();
}
menu.addEventListener('close', () => client?.closeMenu());
$('resume').addEventListener('click', () => menu.close());
$('leave').addEventListener('click', () => {
  if (client!.leaveNeedsWarning && $('leave').textContent === 'Rời trận') {
    $('menuText').textContent = 'Trận chưa kết thúc. Rời bây giờ sẽ dừng trận của cả hai người.'; $('leave').textContent = 'Vẫn rời';
    return;
  }
  hot.send('d03:leave', {}); menu.close();
});

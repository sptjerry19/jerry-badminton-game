import '../../src/ui/match.css';
import { TouchInput, touchDefaults, type TouchAimMode, type TouchPhase, type TouchRole, type TouchFrame } from '../../src/core/TouchInput';
import { COURT } from '../../src/court/CourtGeometry';
import type { PlayerIntent, Side } from '../../src/game/types';

const touch = new TouchInput();
const phase = document.querySelector<HTMLSelectElement>('#phase')!;
const side = document.querySelector<HTMLSelectElement>('#side')!;
const mode = document.querySelector<HTMLSelectElement>('#mode')!;
const pause = document.querySelector<HTMLButtonElement>('#pause')!;
const serveCourt = document.querySelector<HTMLSelectElement>('#practice-serve-court')!;
const serveCourtLabel = document.querySelector<HTMLElement>('#practice-serve-label')!;
const serveCall = document.querySelector<HTMLElement>('#practice-serve-call')!;
const marker = document.querySelector<HTMLElement>('#marker')!;
const readout = document.querySelector<HTMLOutputElement>('#readout')!;
const landscape = matchMedia('(orientation: landscape)');
const journal: PlayerIntent[] = [];
let session = 0, suspended = false, facingYaw = 0;
let point = { x: 0, z: -3 };
const owners = new Map<number, HTMLElement>();
const controls = document.querySelector<HTMLElement>('.play')!;

interface TouchMatch {
  setTouchInput(input: TouchInput): void;
  getTouchFrame(): TouchFrame;
  getPracticeServeCourt(): { court:'left'|'right'; selectable:boolean; lastCall:'in'|'serveFault'|null } | null;
  setPracticeServeCourt(court:'left'|'right'): boolean;
  pauseTouch(): void;
  start(): void;
}
let match: TouchMatch | null = null;
let mountPending = false;
const lab = document.querySelector<HTMLElement>('#lab')!;

function sync(): void {
  const local = match?.getTouchFrame() ?? {
    phase: phase.value as TouchPhase, session, side: side.value as Side, facingYaw, halfWidth: COURT.singlesHalfWidth, courtAim: point,
  };
  touch.sync(suspended || !landscape.matches ? { ...local, phase: 'inactive' } : local);
}

function stopMatch(): void {
  stopContacts();
  match?.pauseTouch();
}

function stopContacts(): void {
  controls.classList.remove('aiming');
  touch.clear();
  for (const [id, owner] of owners) {
    owners.delete(id);
    if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id);
  }
  session++;
  sync();
}

function closeTouch(id: number, canceled: boolean): void {
  const owner = owners.get(id);
  if (!owner) return;
  if (owner.dataset.touch === 'hit') controls.classList.remove('aiming');
  owners.delete(id);
  sync();
  if (canceled) touch.pointerCancel(id);
  else touch.pointerUp(id);
  if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id);
}

for (const el of document.querySelectorAll<HTMLElement>('[data-touch]')) {
  el.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    sync();
    const role = el.dataset.touch as TouchRole;
    const bounds = role === 'hit' ? document.documentElement.getBoundingClientRect() : role === 'aim' ? el.getBoundingClientRect() : undefined;
    if (!touch.pointerDown(e.pointerId, role, e.clientX, e.clientY, bounds)) return;
    try { el.setPointerCapture(e.pointerId); }
    catch { touch.pointerCancel(e.pointerId); return; }
    owners.set(e.pointerId, el);
    if (role === 'hit') controls.classList.add('aiming');
    e.preventDefault();
  });
  el.addEventListener('pointermove', e => {
    if (owners.get(e.pointerId) !== el) return;
    sync();
    touch.pointerMove(e.pointerId, e.clientX, e.clientY);
  });
  el.addEventListener('pointerup', e => {
    if (owners.get(e.pointerId) === el && el.dataset.touch === 'hit') touch.pointerMove(e.pointerId, e.clientX, e.clientY);
    closeTouch(e.pointerId, false);
  });
  el.addEventListener('pointercancel', e => closeTouch(e.pointerId, true));
  el.addEventListener('lostpointercapture', e => closeTouch(e.pointerId, true));
  // Never dispatch an action from the compatibility click or mouse events.
  el.addEventListener('contextmenu', e => e.preventDefault());
}

function resetStage(): void {
  point = { x: 0, z: side.value === 'near' ? -3 : 3 };
  facingYaw = side.value === 'near' ? 0 : Math.PI;
  for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-touch]')) {
    b.hidden = phase.value === 'serve' ? b.dataset.touch !== 'serve' : b.dataset.touch === 'serve';
  }
  stopContacts();
}
phase.addEventListener('change', resetStage);
side.addEventListener('change', resetStage);
mode.addEventListener('change', () => {
  controls.classList.toggle('map-mode', mode.value === 'map');
  touch.setAimMode(mode.value as TouchAimMode);
  stopContacts();
});
serveCourt.addEventListener('change', () => {
  const court = serveCourt.value === 'left' ? 'left' : 'right';
  if (match?.setPracticeServeCourt(court)) stopContacts();
});
pause.addEventListener('click', () => {
  if (match) { stopMatch(); return; }
  suspended = !suspended;
  pause.textContent = suspended ? 'Tiếp tục' : 'Tạm dừng';
  stopContacts();
});
landscape.addEventListener('change', stopMatch);
window.addEventListener('blur', stopMatch);
window.addEventListener('pagehide', stopMatch);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopMatch(); });

function step(): PlayerIntent {
  sync();
  const intent = touch.sampleIntent();
  point = { x: intent.aim.x, z: intent.aim.z };
  const sign = side.value === 'near' ? 1 : -1;
  marker.style.left = `${(sign * point.x / COURT.singlesHalfWidth + 1) * 50}%`;
  marker.style.top = `${(sign * point.z + COURT.halfLength) / (COURT.halfLength - touchDefaults.netMargin) * 100}%`;
  const edges = [intent.powerPressed && 'đánh+', intent.powerReleased && 'đánh−', intent.softPressed && 'đỡ+',
    intent.softReleased && 'đỡ−', intent.jumpPressed && 'nhảy', intent.lungePressed && 'cứu', intent.smashPressed && 'đập',
    intent.cancel && 'hủy'].filter(Boolean).join(' ');
  readout.value = `X/Z ${point.x.toFixed(2)} / ${point.z.toFixed(2)} · ${intent.sprint ? 'chạy' : 'đi'} ${intent.moveX.toFixed(2)} / ${intent.moveY.toFixed(2)} · ${edges || 'không lệnh mới'}`;
  journal.push(intent);
  if (journal.length > 300) journal.shift();
  return intent;
}

resetStage();
let raf = requestAnimationFrame(function tick() {
  if (match) {
    const frame = match.getTouchFrame();
    const practice = match.getPracticeServeCourt();
    serveCourtLabel.hidden = !practice;
    serveCall.hidden = !practice;
    if (practice) {
      serveCourt.value = practice.court;
      serveCourt.disabled = !practice.selectable;
      const call = practice.lastCall === 'in' ? 'Đúng ô' : practice.lastCall === 'serveFault' ? 'Lỗi ô giao' : '';
      if (serveCall.textContent !== call) serveCall.textContent = call;
    }
    const hidden = frame.phase === 'inactive';
    lab.querySelector<HTMLElement>('nav')!.dataset.hidden = hidden ? 'yes' : 'no';
    controls.dataset.hidden = hidden ? 'yes' : 'no';
    controls.dataset.phase = frame.phase;
    for (const b of lab.querySelectorAll<HTMLButtonElement>('button[data-touch]')) {
      b.hidden = frame.phase === 'waiting' || (frame.phase === 'serve' ? b.dataset.touch !== 'serve' : b.dataset.touch === 'serve');
    }
    const sign = frame.side === 'near' ? 1 : -1;
    marker.style.left = `${(sign * frame.courtAim.x / COURT.singlesHalfWidth + 1) * 50}%`;
    marker.style.top = `${(sign * frame.courtAim.z + COURT.halfLength) / (COURT.halfLength - touchDefaults.netMargin) * 100}%`;
    if (!landscape.matches && !hidden) stopMatch();
  } else if (!mountPending) step();
  raf = requestAnimationFrame(tick);
});
void mountMatch();
if (import.meta.env.DEV) Object.assign(window, { __touchLab: {
  manual: () => cancelAnimationFrame(raf), step, history: () => journal, aim: () => point,
  turn: (yaw: number) => { facingYaw = yaw; }, interrupt: stopContacts,
} });
async function mountMatch(): Promise<void> {
  const params = new URLSearchParams(location.search);
  if (params.get('play') !== '1') return;
  mountPending = true;
  const notice = document.querySelector<HTMLElement>('header span')!;
  notice.textContent = 'Đang kết nối sân tập…';
  try {
    const [THREE, { Game }] = await Promise.all([import('three'), import('../../src/game/Game')]);
    if (!('setTouchInput' in Game.prototype) || !('getTouchFrame' in Game.prototype) || !('pauseTouch' in Game.prototype) || !('getPracticeServeCourt' in Game.prototype) || !('setPracticeServeCourt' in Game.prototype)) {
      notice.textContent = 'Chưa nối game; bảng thử đầu vào vẫn dùng được.';
      return;
    }
    const drills = ['free','serve','smash','defense','net'] as const;
    const drill = drills.find(d => d === params.get('drill')) ?? 'free';
    const canvas = document.createElement('canvas');
    canvas.id = 'game';
    canvas.setAttribute('aria-label','Sân tập Jerry Outdoor');
    document.body.prepend(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const game = new Game(canvas, renderer, { kind:'training', mode:drill });
    // This route is opt-in; it never changes the normal desktop launch or B01 lobby.
    match = game as unknown as TouchMatch;
    match.setTouchInput(touch);
    document.body.classList.add('touch-match');
    notice.textContent = 'Sân tập cảm ứng · mẫu thử';
    if (import.meta.env.DEV && params.get('qa') === '1') Object.assign(window, { __touchGame:game });
    else match.start();
  } catch {
    notice.textContent = 'Không mở được sân 3D; bảng thử đầu vào vẫn dùng được.';
  } finally {
    mountPending = false;
  }
}

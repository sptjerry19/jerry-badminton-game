import { afterEach, expect, it, vi } from 'vitest';
import { TouchInput } from '../../src/core/TouchInput';
import { InputState } from '../../src/core/InputState';
import { config } from '../../src/game/GameConfig';
import { COURT } from '../../src/court/CourtGeometry';
import { GuestProfileSession } from '../../src/profile/GuestProfileSession';
import { GuestProfileStore, defaultSettings } from '../../src/profile/GuestProfileStore';
import { practiceCommands } from '../../src/ui/TouchPad';
import { TrainingManager } from '../../src/training/TrainingManager';
import { TrainingStats } from '../../src/training/TrainingStats';
import { TargetZones } from '../../src/training/TargetZones';
import { GameEvents } from '../../src/game/GameEvents';

const camera = { ...config.camera }, training = { ...config.training };
afterEach(() => { Object.assign(config.camera, camera); Object.assign(config.training, training); });

const frame = { phase: 'rally', session: 0, side: 'near', facingYaw: 0, halfWidth: COURT.singlesHalfWidth, courtAim: { x: 0, z: -3 } } as const;
function rally() { const touch = new TouchInput(); touch.sync(frame); return touch; }
function storage(records: Record<string, string>) {
  const map = new Map(Object.entries(records));
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); },
    key: (i: number) => [...map.keys()][i] ?? null, get length() { return map.size; } };
}

it('C02-01 · hủy ngón tích lực rồi nhấc muộn không đánh, joystick vẫn chạy', () => {
  const touch = rally();
  touch.pointerDown(1, 'move', 0, 0); touch.pointerMove(1, 40, 0);
  touch.pointerDown(2, 'hit', 300, 200);
  expect(touch.sampleIntent()).toMatchObject({ powerHeld: true, powerPressed: true });
  touch.pointerCancel(2); touch.pointerUp(2);
  const canceled = touch.sampleIntent();
  expect(canceled).toMatchObject({ cancel: true, powerHeld: false, powerReleased: false });
  expect(canceled.moveX).toBeGreaterThan(.5);
  touch.pointerUp(1);
  expect(touch.sampleIntent()).toMatchObject({ moveX: 0, powerReleased: false, cancel: false });
  touch.pointerDown(7, 'hit', 300, 200); touch.pointerUp(7);
  const strokes = [0, 1, 2].map(() => touch.sampleIntent().powerReleased);
  expect(strokes).toEqual([true, false, false]);
});

it('C01-01 · kéo hết cần vẫn đi bộ, không bật chạy nhanh', () => {
  const touch = rally();
  touch.pointerDown(1, 'move', 0, 0); touch.pointerMove(1, 90, 0);
  const full = touch.sampleIntent();
  expect(full.sprint).toBe(false);
  expect(Math.hypot(full.moveX, full.moveY)).toBeCloseTo(1, 5);
});

it('C01-01 · kéo nút Đập dời chấm ngắm, thả ra mới đập', () => {
  const touch = rally();
  touch.pointerDown(1, 'smash', 300, 200); touch.pointerMove(1, 330, 180);
  const held = touch.sampleIntent();
  expect(held.smashPressed).toBe(false);
  expect(held.aim.x).toBeGreaterThan(.5);
  expect(held.aim.z).toBeLessThan(-3.2);
  touch.pointerUp(1);
  const hit = touch.sampleIntent();
  expect(hit.smashPressed).toBe(true);
  expect(hit.aim.x).toBeCloseTo(held.aim.x, 5);
});

it('C01-01 · vuốt màn hình xoay tâm ngắm, ngón khác vẫn đánh được và chấm ngắm không nhảy', () => {
  const touch = rally();
  touch.pointerDown(1, 'aim', 600, 200); touch.pointerMove(1, 700, 180);
  const looked = { ...touch.target() };
  expect(looked.x).toBeGreaterThan(1);
  expect(looked.z).toBeLessThan(-3);
  expect(touch.pointerDown(2, 'hit', 780, 330)).toBe(true);
  touch.pointerMove(2, 787, 330);
  expect(Math.abs(touch.target().x - looked.x)).toBeLessThan(.5);
  const dragged = { ...touch.target() };
  touch.pointerMove(1, 500, 300);
  expect(touch.target()).toEqual(dragged);
  touch.pointerUp(2);
  expect(touch.sampleIntent().powerReleased).toBe(true);
  touch.pointerMove(1, 490, 300);
  expect(touch.target().x).toBeCloseTo(dragged.x - .17, 5);
});

it('C02-02 · ngắt giữa lúc giữ chạy và tích lực không để lại lệnh nào', () => {
  const touch = rally();
  touch.pointerDown(1, 'move', 0, 0); touch.pointerMove(1, 48, 0); touch.pointerDown(2, 'hit', 300, 200);
  touch.clear();
  touch.pointerMove(1, 90, 0); touch.pointerUp(1); touch.pointerUp(2);
  touch.sync({ ...frame, session: 1 });
  expect(touch.sampleIntent()).toMatchObject({ moveX: 0, powerHeld: false, powerReleased: false });
  expect(touch.pointerDown(2, 'hit', 300, 200)).toBe(true);
  touch.pointerUp(2);
  expect(touch.sampleIntent().powerReleased).toBe(true);
});

it('C02-03 · độ nhạy cao dời tâm ngắm nhiều hơn với cùng độ dài vuốt', () => {
  const [low, high] = [.0011, .0033].map(sensitivity => {
    config.camera.sensitivity = sensitivity;
    const touch = rally();
    touch.pointerDown(1, 'hit', 300, 200); touch.pointerMove(1, 320, 200);
    return touch.target().x;
  });
  expect(low).toBeGreaterThan(0);
  expect(high).toBeCloseTo(low * 3, 5);
});

it('C02-03 · lưu bố trí vào hồ sơ và đọc lại sau khi tải trang', () => {
  const disk = storage({}), first = new GuestProfileStore(() => disk);
  const chosen = { ...defaultSettings, leftHanded: true, buttonSize: 1.3, hitX: .5, hitY: .25, practiceAssist: false, graphics: 'low' as const, fps: 30 as const };
  first.save({ ...first.open('default').profile, settings: chosen });
  expect(new GuestProfileStore(() => disk).open('default')).toMatchObject({ persisted: true, profile: { settings: chosen } });
});

it('C02-03 · hồ sơ cũ thiếu trường mới vẫn mở được, giữ tên, sao và tay thuận cũ', () => {
  const old = { version: 1, id: 'default', name: 'Linh', appearance: { avatar: 'kai', character: 'mai', outfit: 'default', court: 'default' },
    settings: { sensitivity: .004, invertY: true, volume: .2, showLanding: false }, academy: { 1: 3 }, recent: [] };
  const load = (settings: object) => new GuestProfileStore(() => storage({
    'badminton.profile.default': JSON.stringify({ ...old, settings }), 'badminton.hand.default': 'true' })).open('default');
  const migrated = load(old.settings);
  expect(migrated.warning).toBeUndefined();
  expect(migrated.profile).toEqual({ ...old, settings: { ...defaultSettings, ...old.settings, leftHanded: true } });
  const odd = load({ ...old.settings, buttonSize: 90, graphics: 'ultra', fps: 144, leftHanded: false }).profile;
  expect(odd).toMatchObject({ name: 'Linh', settings: { buttonSize: 1, graphics: 'high', fps: 60, leftHanded: false } });
});

it('C02-04 · mỗi nút cảm ứng gửi đúng lệnh của phím tương ứng', () => {
  const feed = vi.fn(), manager = new TrainingManager({ feed }, new TrainingStats(), new TargetZones(), new GameEvents(), () => .5);
  config.training.autoFeed = true;
  const at = { x: 0, y: 0, z: 3 } as never;
  const tap = (label: string) => manager.command(practiceCommands.find(c => c[1] === label)![0], at);
  for (const [, label, mode] of practiceCommands) if (mode) { tap(label); expect(manager.mode).toBe(mode); }
  tap('Đập'); tap('Tự bắn'); manager.update(10, at);
  expect(feed).not.toHaveBeenCalled();
  tap('Bắn cầu');
  expect(feed).toHaveBeenCalledTimes(1);
  tap('Tự bắn'); manager.update(config.training.feedInterval, at);
  expect(feed).toHaveBeenCalledTimes(2);
  manager.stats.miss(); tap('Đặt lại');
  expect(manager.stats.snapshot().misses).toBe(0);
});

it('C02-05 · bàn phím và chuột giữ nguyên lệnh cũ', () => {
  const pc = new InputState();
  for (const key of ['KeyW', 'KeyD', 'Space', 'KeyE', 'KeyQ']) pc.keyDown(key, false);
  pc.mouseDown(0); pc.mouseDown(2);
  expect(pc.sampleFrame(0, 0)).toMatchObject({ moveX: 1, moveY: 1, jumpPressed: true, smashPressed: true, lungePressed: true,
    powerPressed: true, softPressed: true });
  pc.mouseUp(0); pc.mouseUp(2);
  expect(pc.sampleFrame(0, 0)).toMatchObject({ powerReleased: true, softReleased: true });
});

it('đánh đôi trên điện thoại ngắm được tới biên đôi, đánh đơn dừng ở biên đơn', () => {
  const reach = (halfWidth: number) => {
    const touch = new TouchInput(); touch.sync({ ...frame, halfWidth });
    touch.pointerDown(1, 'hit', 300, 200); touch.pointerMove(1, 900, 200); touch.pointerUp(1);
    const hit = touch.target().x;
    touch.sync({ ...frame, halfWidth, phase: 'serve' });
    touch.pointerDown(2, 'aim', 300, 200); touch.pointerMove(2, 3000, 200);
    return [hit, touch.target().x];
  };
  for (const width of [COURT.singlesHalfWidth, COURT.doublesHalfWidth]) for (const x of reach(width)) expect(x).toBeCloseTo(width, 5);
});

it('mở hai tab: đổi âm lượng ở tab sau không xóa sao vừa đạt ở tab trước', () => {
  const disk = storage({}), tab = () => new GuestProfileSession(new GuestProfileStore(() => disk));
  const a = tab(), b = tab();
  a.rename('Linh'); b.current();
  a.recordLesson('default', 1, { snapshot: () => ({ stars: 3, correct: 10 }) });
  b.settings({ ...b.current().profile.settings, volume: .4 });
  expect(tab().current().profile).toMatchObject({ name: 'Linh', academy: { 1: 3 }, settings: { volume: .4 } });
});

it('bản lưu biến mất hoặc hỏng giữa phiên không làm mất hồ sơ đang dùng', () => {
  const records = new Map<string, string>(), disk = { getItem: (k: string) => records.get(k) ?? null,
    setItem: (k: string, v: string) => { records.set(k, v); }, key: () => null, length: 0 };
  const session = new GuestProfileSession(new GuestProfileStore(() => disk));
  session.rename('Linh');
  records.clear(); expect(session.current().profile.name).toBe('Linh');
  records.set('badminton.profile.default', '{'); expect(session.current().profile.name).toBe('Linh');
});

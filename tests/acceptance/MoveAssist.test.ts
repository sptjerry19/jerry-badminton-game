import modelUrl from '../../public/models/athlete.glb?url&inline';
import { describe, expect, it } from 'vitest';
import { AssistControl } from '../../src/assist/AssistControl';
import { assistOffText } from '../../src/assist/assistRules';
import { SwipeInput } from '../../src/core/SwipeInput';
import { config } from '../../src/game/GameConfig';
import { emptyIntent } from '../../src/game/types';
import { GuestProfileStore, defaultSettings } from '../../src/profile/GuestProfileStore';
import { assistPrompts, assistServeHint } from '../../src/ui/HUD';
import { padLabels } from '../../src/ui/padLabels';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';
import { playAssisted } from '../assist/assistedMatch';

function storage(data: Record<string, string>) {
  return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } } as Storage;
}
const old = { version: 1, id: 'default', name: 'Linh', appearance: { avatar: 'kai', character: 'mai', outfit: 'default', court: 'default' },
  settings: { sensitivity: .004, invertY: true, volume: .2, showLanding: false }, academy: { 1: 3 }, recent: [] };
const load = (settings: object) => new GuestProfileStore(() => storage({ 'badminton.profile.default': JSON.stringify({ ...old, settings }) })).open('default');

describe('C09-04 · lưu setting Hỗ trợ di chuyển', () => {
  it('hồ sơ cũ mở ra với hỗ trợ tắt, giữ cài đặt cũ', () => {
    const { warning, profile } = load(old.settings);
    expect(warning).toBeUndefined();
    expect(profile).toMatchObject({ name: 'Linh', settings: { ...old.settings, moveAssist: false } });
    expect(defaultSettings.moveAssist).toBe(false);
  });

  it('lưu riêng theo hồ sơ và đọc lại sau khi tải trang', () => {
    const disk = storage({}), store = new GuestProfileStore(() => disk), first = store.open('default').profile;
    store.save({ ...first, settings: { ...first.settings, moveAssist: true } });
    const again = new GuestProfileStore(() => disk);
    expect(again.open('default')).toMatchObject({ persisted: true, profile: { settings: { moveAssist: true } } });
    expect(again.open('khac').profile.settings.moveAssist).toBe(false);
  });

  it.each(['yes', 1, null])('giá trị hỏng %o trở về tắt, không mất hồ sơ', bad => {
    expect(load({ ...old.settings, moveAssist: bad })).toMatchObject({ profile: { name: 'Linh', settings: { volume: .2, moveAssist: false } } });
  });
});

it('C09-02 · gợi ý trên HUD chỉ còn hai cú khi bật hỗ trợ', () => {
  expect(assistPrompts(null)).toEqual([['Chuột phải', 'Bỏ nhỏ'], ['Chuột trái', 'Phông']]);
  expect(assistPrompts(padLabels.playstation)).toEqual([['L2', 'Bỏ nhỏ'], ['R2', 'Phông']]);
  expect(assistServeHint(null, false)).toBe('Chuột phải giao ngắn · Chuột trái giao dài');
  expect(assistServeHint(padLabels.xbox, false)).toBe('LT giao ngắn · RT giao dài');
  expect(assistServeHint(null, true)).toBe('Vuốt nhẹ giao ngắn · Vuốt mạnh giao dài');
});

it('C09-03 · nói rõ vì sao hỗ trợ không chạy', () => {
  const c = { setting: true, doubles: false, ranked: false, lesson: false };
  expect(assistOffText(c)).toBeNull();
  expect(assistOffText({ ...c, ranked: true, doubles: true })).toBe('Hỗ trợ di chuyển tắt trong xếp hạng');
  expect(assistOffText({ ...c, doubles: true })).toBe('Hỗ trợ di chuyển chưa có trong đánh đôi');
  expect(assistOffText({ ...c, lesson: true })).toBe('Hỗ trợ di chuyển tắt trong bài học');
  expect(assistOffText({ ...c, setting: false, ranked: true })).toBeNull();
});

it('C09-05 · đón được ít nhất 75% cầu trong sân của bot Vừa và không có cú tạt', async () => {
  const template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]!), c => c.charCodeAt(0)).buffer);
  const run = await playAssisted(template, { seed: 24, difficulty: 'normal', delay: .35, seconds: 200 });
  expect(run.faced).toBeGreaterThan(50);
  expect(run.returned / run.faced).toBeGreaterThanOrEqual(.75);
  expect(Object.keys(run.shots).filter(s => !['drop', 'clear', 'lift'].includes(s))).toEqual([]);
}, 30_000);

/** Swipes on a phone all the way to the simulated match; both strokes serve, then the rally goes on. */
async function swiping(stop = false) {
  const template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]!), c => c.charCodeAt(0)).buffer);
  const match = await HeadlessSingles.create(template, { seed: 5, points: 11, difficulty: 'easy' }), dt = config.physics.fixedDt;
  const swipe = new SwipeInput(), control = new AssistControl(), hits: string[] = [];
  let ms = 0, since = 0, due = true, light = false;
  match.events.on('shuttleHit', e => { hits.push(`${e.owner}:${e.shot}`); since = 0; due = e.owner === 'far'; });
  match.events.on('rallyEnded', () => { due = true; since = 0; });
  match.start();
  for (let t = 0; t < 60 / dt && match.stage === 'play'; t++) {
    ms += dt * 1000; since += dt;
    const { flow, players, figures, shuttle } = match, serve = flow.state === 'serving' && flow.rules.server === 'near';
    if (due && since > (serve ? 1 : .35) && (serve ? figures.near.serve.state === 'holding' : flow.state === 'rally' && shuttle.lastHitter === 'far')) {
      due = serve; since = 0; light = !light;
      swipe.down(1, 195, 700, ms, { width: 390, height: 844 }); swipe.move(1, 230, 600, ms + 20);
      if (stop) swipe.clear();
      const o = swipe.up(1, 265, 500, light ? ms + 300 : ms + 60);
      if (o) control.order(o);
    }
    const i = emptyIntent();
    control.apply(dt, { phase: serve ? 'serve' : flow.state === 'rally' ? 'rally' : 'waiting', player: players.near, shuttle, racketReady: figures.near.swing.state === 'ready' }, i);
    match.step(dt, { near: i });
  }
  return hits;
}
it('C10-03 · vuốt nhẹ và mạnh giao đúng loại rồi trả được cầu', async () => {
  const own = (await swiping()).filter(h => h.startsWith('near:')).map(h => h.slice(5));
  expect(own).toContain('serveShort'); expect(own).toContain('serveLong');
  expect(own).toContain('drop'); expect(own.some(s => s === 'clear' || s === 'lift')).toBe(true);
  expect(own.filter(s => !['serveShort', 'serveLong', 'drop', 'clear', 'lift'].includes(s))).toEqual([]);
}, 30_000);
it('C10-04 · clear giữa lần vuốt không để lại cú đánh', async () => {
  expect((await swiping(true)).filter(h => h.startsWith('near:'))).toEqual([]);
}, 30_000);

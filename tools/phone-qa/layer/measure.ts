import { FrameMeter } from '../../../src/ui/FrameMeter';
import { COURTS, heaviestCourt, limits, type Data, type Run } from '../judge';
import { graphics } from './cases';
import { note, type Kit } from './kit';

/** Lengths of the unattended runs, in seconds, and how often a court is started over before it is left out. */
const times = { survey: 45, run: limits.minutes * 60, fastSurvey: 2, fastRun: 4, tries: 3 };
/** Matches played while measuring, bots on both sides as in production/qa/evidence/C03/2026-12-24-graphics/ten-minutes.mjs. */
const match = { kind: 'match', difficulty: 'normal', points: 21 } as const;
/** At 30 pictures a second the screen, not the game, sets the pace: iPhone and Android do that to save power. */
const capped = (r: Run) => r.p95 >= 32 && r.p95 <= 36 && r.under17 < .05;

type Step = { kind: 'survey' | 'run' | 'replay'; court: string };
const survey = (kit: Kit): Record<string, Run> => kit.entry('C03-01').data.survey ??= {};
const runs = (kit: Kit): Record<string, Run> => kit.entry('G01-04').data.runs ??= {};
const stepKey = (s: Step) => `${s.kind} ${s.court}`;

/** What is left, in this order: a short look at every court, ten minutes on the heaviest, its replay, then the other courts. */
export function steps(kit: Kit): Step[] {
  const looked = survey(kit), done = runs(kit), left: Step[] = COURTS.filter(c => !looked[c]).map(court => ({ kind: 'survey', court }));
  const top = heaviestCourt(looked) ?? COURTS[0];
  if (!done[top]) left.push({ kind: 'run', court: top });
  if (!kit.entry('C03-02').data.replay?.fps30) left.push({ kind: 'replay', court: top });
  for (const court of COURTS) if (court !== top && !done[court]) left.push({ kind: 'run', court });
  return left;
}
/** Minutes the remaining steps take; a replay counts as one. */
export const minutesLeft = (kit: Kit): number => Math.ceil(steps(kit).reduce((n, s) => n + (s.kind === 'survey' ? times.survey + 10 : s.kind === 'run' ? times.run + 10 : 60), 0) / 60);

/** Bot against bot, match after match, counting everything the replay has to repeat. `limit`: stop after this many steps. */
async function play(kit: Kit, court: string, limit = Infinity): Promise<{ steps: number; read(): Data }> {
  const g = kit.game, q = { steps: 0, hits: 0, finished: [] as Data[], read: (): Data => ({ steps: q.steps, simulated: +g.time.toFixed(4), hits: q.hits, finished: q.finished, score: { ...g.flow.rules.score }, shuttle: g.shuttle.state.pos.toArray() }) };
  g.events.on('shuttleHit', () => { q.hits++; }); g.autopilot = true;
  const step = g.step.bind(g);
  // The next match begins within the step that ended the last one, so every run joins them at the same step.
  g.step = (dt: number) => { if (g.view !== 'play' || q.steps >= limit) return; q.steps++; step(dt); if (g.view === 'result') { q.finished.push({ ...g.flow.rules.score }); g.enter(match, false, court); } };
  await kit.enter(match, court);
  return q;
}

/** Measure one court at Low and 60 FPS. Null when something interrupted it: the numbers would not be those of uninterrupted play. */
async function measure(kit: Kit, court: string, seconds: number, title: string): Promise<{ run: Run; live: Data } | null> {
  const g = kit.game, canvas = g.renderer.domElement as HTMLCanvasElement, meter = new FrameMeter(), minute = new FrameMeter(), minutes: Data[] = [];
  let contextLost = 0, hudLost = 0, hudGone = false, played = 0, longest = 0, draws = 0, drawMs = 0, minuteAt = 60, broken = '';
  graphics(kit, 'low', 60); const from = performance.now(), q = await play(kit, court), loadMs = Math.round(performance.now() - from);
  const lost = () => { contextLost++; }, stop = () => { if (document.hidden) broken = 'màn hình tắt hoặc chuyển ứng dụng'; };
  canvas.addEventListener('webglcontextlost', lost); document.addEventListener('visibilitychange', stop);
  const heap = () => { const m = (performance as { memory?: { usedJSHeapSize: number } }).memory; return m ? Math.round(m.usedJSHeapSize / 1048576) : null; }, battery = await power();
  const render = g.render.bind(g), draw = g.renderer.render.bind(g.renderer);
  g.renderer.render = (...a: unknown[]) => { const t = performance.now(); draw(...a); drawMs += performance.now() - t; draws++; };
  let warm = 1; g.render = (alpha: number, dt: number) => {
    meter.add(dt * 1000); minute.add(dt * 1000);
    if (warm > 0) warm -= dt; else { played += dt; longest = Math.max(longest, dt * 1000); if (played >= minuteAt) { const { p95, under34, under17 } = minute.report(); minutes.push({ p95, under34, under17 }); minute.reset(); minuteAt += 60; } }
    render(alpha, dt);
  };
  const say = () => { const left = Math.max(0, seconds - played); kit.say(`${title} · còn ${left >= 90 ? Math.ceil(left / 60) + ' phút' : Math.ceil(left) + ' giây'} · đừng chạm vào máy`); };
  say(); const timer = setInterval(() => {
    say(); const score = document.querySelector<HTMLElement>('.jb-score'), gone = !score?.offsetParent; if (gone && !hudGone && g.view === 'play') hudLost++; hudGone = gone;
    if (g.view !== 'play' && g.view !== 'modelLoad') broken = `trận dừng ở màn "${g.view}"`; else if (!matchMedia('(orientation: landscape)').matches) broken = 'máy bị xoay dọc';
  }, 1000);
  try { await kit.until(() => played >= seconds || broken); } finally { clearInterval(timer); canvas.removeEventListener('webglcontextlost', lost); document.removeEventListener('visibilitychange', stop); }
  const live = q.read(), { frames, p95, under34, under17 } = meter.report(), info = g.renderer.info.render, after = await power(); g.render = render; g.renderer.render = draw;
  if (broken) { kit.say(`Bị ngắt: ${broken}. Sẽ đo lại sân này.`); return null; }
  return { live, run: { seconds: +played.toFixed(1), frames, p95, under34, under17, longestMs: Math.round(longest), preset: kit.config.graphics.preset, fps: kit.config.graphics.fps, pixelRatio: g.renderer.getPixelRatio(), canvas: [canvas.width, canvas.height],
    interrupted: 0, contextLost, hudLost, loadMs, calls: info.calls, triangles: info.triangles, drawMs: +(drawMs / Math.max(1, draws)).toFixed(2), memoryMb: heap(), battery: battery === null ? null : [battery, after], minutes, standalone: kit.run.facts.standalone, at: new Date().toISOString() } };
}
async function power(): Promise<number | null> { try { const b = await (navigator as any).getBattery(); return Math.round(b.level * 100); } catch { return null; } }

/** Play the measured match again from the same seed through the game's own loop at 30 FPS, without drawing it. */
async function replay(kit: Kit, court: string, live: Data): Promise<Data> {
  const g = kit.game; g.loop.stop(); g.renderer.render = () => {}; const q = await play(kit, court, live.steps);
  while (q.steps < live.steps) {
    const until = performance.now() + 100; while (q.steps < live.steps && performance.now() < until) { g.loop.advance(1 / 30); g.render(g.loop.alpha, 1 / 30); }
    kit.say(`Phát lại trận vừa đo ở 30 FPS: ${Math.floor(q.steps / live.steps * 100)}%`); await kit.pause(0);
  }
  return q.read();
}

/** Do the next step, then load the page again: every court gets its own load time and the same start of the random numbers. */
export async function nextMeasure(kit: Kit): Promise<void> {
  const tries: Record<string, number> = note.get('tries') ?? {}, left = steps(kit).filter(s => (tries[stepKey(s)] ?? 0) < times.tries), step = left[0], { fast } = kit.hello;
  if (!step) { note.set('measure', null); note.set('tries', null); return location.reload(); }
  let lock: { release(): Promise<void> } | null = null; try { lock = await (navigator as any).wakeLock.request('screen'); } catch { /* The guide asks for a screen that stays on. */ }
  tries[stepKey(step)] = (tries[stepKey(step)] ?? 0) + 1; note.set('tries', tries);
  const { court } = step, all = COURTS.length;
  if (step.kind === 'replay') {
    const { live } = kit.entry('C03-02').data.replay ?? {}; if (live) { kit.entry('C03-02').data.replay = { live, fps30: await replay(kit, court, live) }; kit.touch('C03-02'); }
  } else {
    const looked = Object.keys(survey(kit)).length, measured = Object.keys(runs(kit)).length;
    const got = step.kind === 'survey' ? await measure(kit, court, fast ? times.fastSurvey : times.survey, `Đo nhanh sân ${looked + 1}/${all}`) : await measure(kit, court, fast ? times.fastRun : times.run, `Đo 10 phút, sân ${measured + 1}/${all}`);
    if (got && step.kind === 'survey') { survey(kit)[court] = got.run; if (capped(got.run)) kit.entry('C03-01').data.capped = true; kit.touch('C03-01'); }
    else if (got) {
      const heaviest = court === (heaviestCourt(survey(kit)) ?? COURTS[0]); runs(kit)[court] = got.run; kit.entry('C03-01').data.runs = runs(kit); kit.touch('G01-04'); kit.touch('C03-01');
      if (heaviest) { Object.assign(kit.entry('C03-02').data, { run: got.run, court, replay: { live: got.live } }); kit.touch('C03-02'); }
    }
  }
  await kit.flush(); await lock?.release().catch(() => {});
  // A page that is not on screen starts badly; wait for the tester to come back.
  await kit.until(() => !document.hidden && matchMedia('(orientation: landscape)').matches); location.reload(); await new Promise(() => {});
}

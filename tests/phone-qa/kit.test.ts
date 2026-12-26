import { X509Certificate } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as judge from '../../tools/phone-qa/judge';
// @ts-expect-error Plain Node modules of the kit.
import { makeCert } from '../../tools/phone-qa/cert.mjs';
// @ts-expect-error Plain Node modules of the kit.
import { isOwnAddress, Results } from '../../tools/phone-qa/server.mjs';

const { CASES, COURTS, DRILLS, MARKS, SERVES, SHOTS, emulationSigns, heaviestCourt, label, overallSummary, phoneSummary, totals, verdictOf } = judge;
type Data = judge.Data;
const ANDROID: judge.Facts = { ua: 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36', platform: 'Linux armv81', touchPoints: 5, webdriver: false, gpu: 'Adreno (TM) 740', screen: [844, 390], dpr: 3, secure: true, standalone: false, model: 'Máy A' };
const IPHONE: judge.Facts = { ...ANDROID, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1', platform: 'iPhone', gpu: 'Apple GPU', model: 'Máy B' };
const touch = { touch: 9, mouse: 0, pen: 0, key: 0 };
const run = (more: Partial<judge.Run> = {}): judge.Run => ({ seconds: 600, frames: 36_000, p95: 16.8, under34: .99, under17: .97, longestMs: 90, preset: 'low', fps: 60, pixelRatio: 1, interrupted: 0, contextLost: 0, hudLost: 0, loadMs: 900, calls: 80, triangles: 40_000, drawMs: 2, ...more });
const each = <T>(make: (court: string, i: number) => T): Record<string, T> => Object.fromEntries(COURTS.map((c, i) => [c, make(c, i)]));
const duel = (n: number, kind: 'private' | 'quick', base = 0) => { const match = `${kind}-${base + n}`, near = n % 2 === 0; return { n, points: kind === 'quick' || n % 2 ? 11 : 21, ...kind === 'quick' && n === 5 && { cut: true, returned: true },
  pc: { match, for: 3, against: 11, won: false, user: 1, copies: 1, side: near ? 'near' : 'far', driver: 'auto' }, phone: { match, for: 11, against: 3, won: true, user: 2, copies: 1, side: near ? 'far' : 'near', driver: 'person' },
  server: { match, kind, points: kind === 'quick' || n % 2 ? 11 : 21, end: 'score', winner: 2, players: [{ id: 1, score: 3 }, { id: 2, score: 11 }], copies: 1 } }; };
const duels = (kind: 'private' | 'quick'): Data => { const matches = Array.from({ length: 10 }, (_, i) => duel(i + 1, kind)), ids = matches.map(m => m.server.match); return { matches, history: { pc: ids, phone: ids } }; };
/** What a phone sends when everything went well. */
const passing = (kind: 'private' | 'quick' = 'private'): Record<string, Data> => ({
  'B01-01': { taps: 2, typed: false, shown: { difficulty: 'normal', points: 11 }, started: { kind: 'match', difficulty: 'normal', points: 11, doubles: false } },
  'C04-01': { wrong: { move: true, aim: true, serve: true, return: true }, done: { move: true, aim: true, serve: true, return: true }, texts: ['Kéo cần di chuyển để vào vòng vàng.'], match: { kind: 'match', served: true, lessonShown: false } },
  'C01-02': { input: touch, tries: SERVES.map(s => ({ ...s, in: true, aims: 2, shot: s.depth === 'short' ? 'serveShort' : 'serveLong' })), scrolled: false, locked: false },
  'C01-03': { input: touch, tries: [{ shots: ['jumpSmash'], fingers: 2, ran: 2, peak: .5, end: { speed: 0, swing: 'ready', fingers: 0 } }] },
  'C01-04': { input: touch, low: [{ shots: ['lift'], over: true, contactY: .5 }], save: [{ shots: ['lift'], dived: true, spent: [35], recovered: true, movedAfter: true }] },
  'C02-02': { rotate: { held: true, portrait: true, hint: true, angles: [90, 270], covered: [], inset: 47, stuck: '', swings: 0, resumed: true }, away: { held: true, hiddenMs: 2000, stuck: '', swings: 0, resumed: true } },
  'C02-04': { input: touch, match: { over: true, lobby: true, points: 11, score: { near: 11, far: 7 } }, drills: { opened: [...DRILLS], off: true, offFeeds: 0, manual: true, manualFeeds: 1, on: true, reset: true } },
  'C10-05': { input: touch, swipes: Array.from({ length: 40 }, (_, n) => { const got = { stroke: n % 2 ? 'clear' : 'drop', side: n % 4 < 2 ? 'left' : 'right' }; return { want: got, got: n < 4 ? null : got, speed: n % 2 ? 3.1 : 1.2 }; }), match: { over: true, points: 11, score: { near: 11, far: 7 }, fps: 58, upright: true, left: 0 }, feel: 'vừa', misread: 1 },
  'G01-01': { first: 'jerry-outdoor', other: 'school-court', again: { court: 'jerry-outdoor', near: 0, far: 0, nets: 1, mats: 1, boards: 1, venues: ['jerry-outdoor'] } },
  'G01-03': { taps: Object.fromEntries(COURTS.flatMap(c => ['near', 'far'].flatMap(v => SHOTS.flatMap(s => MARKS.map(m => [[c, v, s, m].join(' · '), 12]))))), clear: Object.fromEntries(COURTS.flatMap(c => ['near', 'far'].map(v => [[c, v].join(' · '), true]))) },
  'C03-03': { ready: true, installed: { standalone: true, named: true, files: 40, saved: 40 }, offline: { standalone: true, booted: true, fed: true, hit: true, scored: true, character: 'kai', court: 'jerry-outdoor' } },
  'C03-02': { presets: { low: { dpr: 3, pixelRatio: 1, shadows: false, spectators: false, clear: true }, medium: { dpr: 3, pixelRatio: 1.5, shadows: true, spectators: false, clear: true }, high: { dpr: 3, pixelRatio: 2, shadows: true, spectators: true, clear: true } }, run: run(), replay: { live: { steps: 72_000, score: { near: 3, far: 4 } }, fps30: { steps: 72_000, score: { near: 3, far: 4 } } } },
  'C03-01': { survey: each((_, i) => run({ seconds: 45, p95: 16 + i })), runs: each(() => run()) },
  'G01-04': { runs: each(() => run()) },
  'D08-01': duels(kind),
});
const phone = (facts: judge.Facts = ANDROID, emulated: string[] | null = [], cases = passing(facts === IPHONE ? 'quick' : 'private')): judge.PhoneRun =>
  ({ id: facts.model + '-' + (emulated?.length ?? 'x'), kit: 1, build: 'abc', started: '2026-12-25T03:00:00Z', updated: '2026-12-25T04:00:00Z', emulated, facts, cases: Object.fromEntries(Object.entries(cases).map(([id, data]) => [id, { data }])), errors: [] });
const verdict = (id: string, change: (data: Data) => void, facts = ANDROID) => { const data = structuredClone(passing(facts === IPHONE ? 'quick' : 'private')[id]); change(data); return verdictOf({ facts, cases: { [id]: { data } } }, id); };

describe('real or emulated', () => {
  it('takes only a phone that shows no sign of emulation for a real one', () => {
    expect(emulationSigns(ANDROID, false)).toEqual([]);
    expect(emulationSigns(IPHONE, false)).toEqual([]);
  });
  it.each<[string, Partial<judge.Facts>, boolean]>([
    ['the PC itself', {}, true], ['an automated browser', { webdriver: true }, false], ['a desktop graphics card', { gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)' }, false], ['software drawing', { gpu: 'SwiftShader' }, false],
    ['no graphics name', { gpu: '' }, false], ['a Windows platform behind a phone name', { platform: 'Win32' }, false], ['one finger', { touchPoints: 1 }, false], ['a desktop browser', { ua: 'Mozilla/5.0 (Windows NT 10.0)' }, false], ['an unknown automation state', { webdriver: undefined }, false],
  ])('counts %s as emulated', (_, facts, own) => { expect(emulationSigns({ ...ANDROID, ...facts }, own)).not.toEqual([]); });
  it('counts a page that tells nothing as emulated', () => { expect(emulationSigns(undefined, false).length).toBeGreaterThan(3); });
  it('knows every address of this computer', () => {
    expect(['127.0.0.1', '::1', '::ffff:127.0.0.1', '192.168.1.5', '::ffff:192.168.1.5'].map(a => isOwnAddress(a, ['192.168.1.5']))).toEqual([true, true, true, true, true]);
    expect(isOwnAddress('192.168.1.77', ['192.168.1.5'])).toBe(false);
  });
});

describe('summaries', () => {
  it('closes everything with one Android and one iPhone that passed', () => {
    expect(CASES.map(c => [c.id, verdictOf(phone(), c.id)]).filter(([, v]) => (v as judge.Verdict).state !== 'pass')).toEqual([]);
    expect(totals([phone(), phone(IPHONE)]).filter(c => !c.closed)).toEqual([]);
  });
  it.each<[string, string[] | null]>([['with signs', ['chế độ thử nhanh']], ['never checked', null]])('never shows an emulated run as passed (%s)', (_, signs) => {
    const runs = [phone(ANDROID, signs), phone(IPHONE, signs)];
    for (const text of runs.map(phoneSummary)) { expect(text).toContain('GIẢ LẬP'); expect(text).not.toMatch(/ĐẠT/); }
    expect(totals(runs).some(c => c.closed)).toBe(false);
    const all = overallSummary(runs); expect(all).toContain('Chưa có điện thoại thật nào'); expect(all).not.toMatch(/ĐẠT|Đủ điều kiện|đã xong/);
    for (const state of ['pass', 'fail', 'open'] as const) expect(label(state, false)).toMatch(/^giả lập/);
  });
  it('lets an emulated pass add nothing to a real phone', () => { expect(totals([phone(), phone(IPHONE, ['x'])]).find(c => c.id === 'C01-02')).toMatchObject({ closed: false, missing: ['iPhone'] }); });
  it('C02-02 also needs one phone with a notch', () => {
    const flat = [ANDROID, IPHONE].map(f => { const r = phone(f); r.cases['C02-02'].data = structuredClone(r.cases['C02-02'].data); r.cases['C02-02'].data.rotate.inset = 0; return r; });
    expect(totals(flat).find(c => c.id === 'C02-02')).toMatchObject({ closed: false, missing: ['một máy có vùng khuyết'] });
  });
  it('keeps the reasons of earlier attempts', () => { const r = phone(); r.cases['C01-03'].past = ['1 lần thử, chưa có cú nhảy đập trọn vẹn']; expect(phoneSummary(r)).toContain('lần 1 trước đó: 1 lần thử'); });
  it('does not pass what the tester gave up', () => { const r = phone(); r.cases['C01-02'].gaveUp = 'không bấm được'; expect(verdictOf(r, 'C01-02').state).toBe('fail'); });
});

describe('rules', () => {
  it.each<[string, string, (d: Data) => void, judge.State]>([
    ['B01-01', 'four taps', d => { d.taps = 4; }, 'fail'], ['B01-01', 'another match than shown', d => { d.started.points = 21; }, 'fail'],
    ['C04-01', 'a step without its mistake', d => { delete d.wrong.aim; }, 'open'], ['C04-01', 'a hint that asks for a key', d => { d.texts.push('Dùng W/A/S/D để vào vòng vàng.'); }, 'fail'],
    ['C01-02', 'one serve in the wrong box', d => { d.tries[3].in = false; }, 'open'], ['C01-02', 'a mouse', d => { d.input = { ...touch, mouse: 1 }; }, 'fail'], ['C01-02', 'a scrolled page', d => { d.scrolled = true; }, 'fail'],
    ['C01-03', 'an ordinary smash', d => { d.tries[0].shots = ['smash']; }, 'open'], ['C01-03', 'two strokes from one release', d => { d.tries.push({ shots: ['jumpSmash', 'jumpSmash'] }); }, 'fail'], ['C01-03', 'a finger left behind', d => { d.tries[0].end.fingers = 1; }, 'open'],
    ['C01-04', 'a dive that costs twice', d => { d.save[0].spent = [35, 35]; }, 'fail'], ['C01-04', 'a dive at another price', d => { d.save[0].spent = [30]; }, 'open'], ['C01-04', 'a high contact', d => { d.low[0].contactY = 1.4; }, 'open'],
    ['C02-02', 'only one way round', d => { d.rotate.angles = [90]; }, 'open'], ['C02-02', 'a button under the notch', d => { d.rotate.covered = ['Đánh']; }, 'fail'], ['C02-02', 'an old command', d => { d.away.stuck = 'vẫn chạy'; }, 'fail'], ['C02-02', 'a stroke nobody asked for', d => { d.rotate.swings = 1; }, 'fail'],
    ['C10-05', 'too few swipes', d => { d.swipes.pop(); }, 'open'], ['C10-05', 'five of forty misread', d => { d.swipes[4].got = { stroke: 'clear', side: 'left' }; }, 'fail'], ['C10-05', 'the wrong side', d => { d.swipes[4].got = { stroke: 'drop', side: 'right' }; }, 'fail'],
    ['C10-05', 'a page that the browser swiped away', d => { d.match.left = 1; }, 'fail'], ['C10-05', 'a phone held sideways', d => { d.match.upright = false; }, 'fail'], ['C10-05', 'an unfinished match', d => { d.match.over = false; }, 'open'], ['C10-05', 'no word on how hard it was', d => { delete d.feel; }, 'open'],
    ['C02-04', 'an unfinished match', d => { d.match.over = false; }, 'open'], ['C02-04', 'a feeder that was off', d => { d.drills.offFeeds = 1; }, 'fail'], ['C02-04', 'the autoplayer', d => { d.match.auto = true; }, 'fail'],
    ['G01-01', 'an old court', d => { d.again.venues.push('school-court'); }, 'fail'], ['G01-01', 'a kept score', d => { d.again.near = 1; }, 'fail'],
    ['G01-03', 'a shuttle nobody found', d => { d.taps['school-court · far · cao · đỉnh'] = 999; }, 'fail'], ['G01-03', 'a mark not shown', d => { delete d.taps['school-court · far · cao · đỉnh']; }, 'open'], ['G01-03', 'a covered view', d => { d.clear['school-court · far'] = false; }, 'fail'],
    ['C03-03', 'a file not saved', d => { d.installed.saved = 39; }, 'open'], ['C03-03', 'a page that was opened online', d => { d.offline.booted = false; }, 'open'], ['C03-03', 'a sign-in form', d => { d.offline.asked = true; }, 'fail'],
    ['C03-02', 'a preset with other numbers', d => { d.presets.low.shadows = true; }, 'fail'], ['C03-02', 'another result at 30 FPS', d => { d.replay.fps30.score.near = 9; }, 'fail'], ['C03-02', 'a missed 60 FPS target, which is only reported', d => { d.run.under17 = .5; }, 'pass'],
    ['G01-04', 'one short run', d => { d.runs['school-court'].seconds = 400; }, 'open'], ['G01-04', 'a slow court, which is a result', d => { d.runs['school-court'].under34 = .5; }, 'pass'], ['G01-04', 'a lost picture', d => { d.runs['school-court'].contextLost = 1; }, 'fail'],
  ])('%s: %s', (id, _, change, state) => { expect(verdict(id, change).state).toBe(state); });

  it.each(judge.CASES.map(c => c.id))('%s: left right after its start is unfinished, not failed', id => { for (const facts of [ANDROID, IPHONE]) expect(verdictOf({ facts, cases: { [id]: { data: {} } } }, id).state).toBe('open'); });

  it('C03-01 judges the heaviest court at exactly 95% under 34 ms', () => {
    expect(heaviestCourt(passing()['C03-01'].survey)).toBe('championship-arena');
    const only = (share: number) => verdict('C03-01', d => { d.runs = { 'championship-arena': run({ under34: share }) }; }).state;
    expect([only(.95), only(.9499)]).toEqual(['pass', 'fail']);
    expect(verdict('C03-01', d => { d.runs = { 'jerry-outdoor': run() }; }).state).toBe('open');
    expect(verdict('C03-01', d => { delete d.survey['school-court']; }).state).toBe('open');
  });
  it('C03-01 takes the ten-minute runs over the short survey once all are there', () => { expect(verdict('C03-01', d => { d.runs['school-court'] = run({ p95: 40, under34: .9 }); }).state).toBe('fail'); });
  it.each<[string, Partial<judge.Run>]>([['cut short', { seconds: 590 }], ['interrupted', { interrupted: 1 }], ['at another preset', { preset: 'medium' }], ['standing still', { longestMs: 6000 }]])('C03-01 does not accept a run %s', (_, more) => { expect(verdict('C03-01', d => { d.runs = each(() => run(more)); }).state).toBe('open'); });

  it('D08-01 compares PC, phone and server', () => {
    const state = (change: (d: Data) => void, facts = ANDROID) => verdict('D08-01', change, facts).state;
    expect([state(() => {}), state(() => {}, IPHONE)]).toEqual(['pass', 'pass']);
    expect([state(d => { delete d.history.pc; }), state(d => { delete d.history.phone; })]).toEqual(['open', 'open']);
    expect(state(d => { d.matches[2].phone.for = 10; })).toBe('fail');
    expect(state(d => { d.matches[2].pc.won = true; })).toBe('fail');
    expect(state(d => { d.matches[2].server.copies = 2; })).toBe('fail');
    expect(state(d => { d.matches[2].phone.copies = 2; })).toBe('fail');
    expect(state(d => { d.matches[2].server.end = 'timeout'; })).toBe('fail');
    expect(state(d => { d.history.phone.pop(); })).toBe('fail');
    expect(state(d => { d.history.pc.push(d.history.pc[0]); })).toBe('fail');
    expect(state(d => { d.matches.pop(); })).toBe('open');
    expect(state(d => { for (const m of d.matches) m.phone.side = 'near'; })).toBe('open');
    expect(state(d => { for (const m of d.matches) m.points = m.server.points = 11; })).toBe('open');
    expect(state(d => { delete d.matches[4].returned; }, IPHONE)).toBe('open');
  });
  it('D08-01 closes only with twenty different matches', () => {
    const a = phone(), b = phone(IPHONE); b.cases['D08-01'].data.matches[0] = { ...duel(1, 'quick'), server: { ...duel(1, 'quick').server, match: 'private-1' }, pc: { ...duel(1, 'quick').pc, match: 'private-1' }, phone: { ...duel(1, 'quick').phone, match: 'private-1' } };
    b.cases['D08-01'].data.history = { pc: b.cases['D08-01'].data.matches.map((m: Data) => m.server.match), phone: b.cases['D08-01'].data.matches.map((m: Data) => m.server.match) };
    expect(totals([a, b]).find(c => c.id === 'D08-01')).toMatchObject({ closed: false, missing: ['20 mã trận khác nhau (mới có 19)'] });
  });
});

describe('results on disk', () => {
  let dir: string, dirs: { real: string; emulated: string };
  beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'phone-qa-test-')); dirs = { real: path.join(dir, 'real'), emulated: path.join(dir, 'emulated') }; });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });
  const fill = (results: any, run: judge.PhoneRun) => { run.cases = phone(run.facts).cases; results.write(run); return run; };
  it('keeps real and emulated phones in separate folders and never turns one into the other', () => {
    const results = new Results(judge, dirs), real = fill(results, results.hello({ facts: ANDROID }, false, 'b', false)), fake = fill(results, results.hello({ facts: ANDROID }, true, 'b', false));
    expect([readdirSync(dirs.real).filter(n => n.includes(real.id)).length, readdirSync(dirs.emulated).filter(n => n.includes(fake.id)).length]).toEqual([1, 1]);
    // The same phone from the PC, or an emulated run claimed by a real phone: each starts an empty run of its own.
    const again = results.hello({ id: real.id, facts: ANDROID }, true, 'b', false), claim = results.hello({ id: fake.id, facts: ANDROID }, false, 'b', false);
    expect(again.id).not.toBe(real.id); expect(judge.isReal(again)).toBe(false); expect(claim.id).not.toBe(fake.id); expect(claim.cases).toEqual({});
    expect(judge.isReal(results.hello({ facts: ANDROID }, false, 'b', true))).toBe(false);
    const text = (kind: 'real' | 'emulated', id: string, file: string) => readFileSync(path.join(dirs[kind], readdirSync(dirs[kind]).find(n => n.includes(id))!, file), 'utf8');
    expect(text('emulated', fake.id, 'tom-tat.md')).not.toMatch(/ĐẠT/); expect(text('emulated', fake.id, 'results.json')).not.toMatch(/"ĐẠT"/); expect(text('real', real.id, 'tom-tat.md')).toMatch(/\| ĐẠT \|/);
  });
  it('keeps the newer copy of a case when the browser tab and the installed game both send it', () => {
    const results = new Results(judge, dirs), run = results.hello({ facts: IPHONE }, false, 'b', false), at = (minute: number) => `2026-12-25T05:${minute}:00.000Z`;
    results.take(run, { 'C03-03': { data: { ready: true }, at: at(20) } }); results.take(run, { 'C03-03': { data: {}, at: at(10) }, 'C01-03': { data: { tries: [] }, at: at(10) } });
    expect(run.cases).toMatchObject({ 'C03-03': { data: { ready: true } }, 'C01-03': { data: { tries: [] } } });
    results.take(run, { 'C03-03': { data: {}, at: at(30) } }); expect(run.cases['C03-03'].data).toEqual({});
  });
  it('writes no overall report for emulated phones alone', () => { const results = new Results(judge, dirs); fill(results, results.hello({ facts: IPHONE }, true, 'b', false)); expect(existsSync(dirs.real)).toBe(false); });
  it('goes on with the same phone after a restart', () => {
    const first = new Results(judge, dirs), { id } = fill(first, first.hello({ facts: IPHONE }, false, 'b1', false)), later = new Results(judge, dirs).hello({ id, facts: { ...IPHONE, model: undefined, standalone: true } }, false, 'b2', false);
    expect(later).toMatchObject({ id, build: 'b1 → b2', facts: { model: 'Máy B', standalone: true } }); expect(verdictOf(later, 'C01-02').state).toBe('pass');
  });
  it('ignores a result that was moved into the folder of real phones', () => {
    const first = new Results(judge, dirs), { id } = fill(first, first.hello({ facts: ANDROID }, true, 'b', false)), said: string[] = [];
    expect(new Results(judge, { real: dirs.emulated, emulated: dirs.real }, (t: string) => said.push(t)).runs.has(id)).toBe(false); expect(said.join()).toContain('sai thư mục');
  });
});

describe('certificate for the phone', () => {
  it('C03-03 is good for one address and its authority for a week', () => {
    const now = new Date('2026-12-25T03:00:00Z'), c = makeCert('192.168.1.5', now), ca = new X509Certificate(c.ca), own = new X509Certificate(c.cert);
    expect([ca.ca, own.ca, own.checkIssued(ca), own.verify(ca.publicKey), own.checkIP('192.168.1.5'), own.checkIP('192.168.1.6')]).toEqual([true, false, true, true, '192.168.1.5', undefined]);
    expect((Date.parse(own.validTo) - now.getTime()) / 86_400_000).toBe(7); expect(JSON.stringify(c).match(/PRIVATE KEY-----\\n/g)).toHaveLength(2); expect(() => makeCert('abc')).toThrow();
  });
});

it('the game does not know the kit', () => {
  const root = path.resolve(import.meta.dirname, '../..'), files = ['index.html', 'vite.config.ts', 'package.json', ...(readdirSync(path.join(root, 'src'), { recursive: true }) as string[]).map(f => path.join('src', f)).filter(f => /\.\w+$/.test(f))];
  expect(files.filter(f => /phone-?qa|qa-api/i.test(readFileSync(path.join(root, f), 'latin1')))).toEqual([]);
});

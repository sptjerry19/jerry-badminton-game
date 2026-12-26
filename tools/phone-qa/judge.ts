/*
 * Rules of the phone test kit: pure functions from what a phone measured to a verdict. The phone uses them to
 * show progress; the PC applies them again to the raw data, and only the PC's answer is written down.
 */

/** Numbers taken from docs/jerry-testcases.md, plus the few the cases leave open. */
export const limits = {
  frameMs: 34, share: .95, fps60Ms: 17, minutes: 10,
  /** Part of the ten minutes that may be lost to the frames dropped while shaders settle. */
  minutesSlack: .99,
  /** Largest gap between two drawn frames; a longer one means the page stood still, so the run was not continuous. */
  longestStallMs: 5_000,
  taps: 3, points: 11, diveCost: 35,
  /** Below this height a contact is an underarm one, metres. */
  lowContactY: .95,
  /** A finger is this wide, so a tap this close to the shuttle points at it. CSS pixels. */
  pointAtPx: 40,
  /** Speed below which a player stands still, m/s. */
  still: .05, running: .5,
  /** C10-05: swipes asked for, half of them light, and how many have to be read as meant. */
  swipes: 40, swipesRight: 36,
  /** Matches of D08-01 per phone, and the one with the lost connection. */
  duels: 10, cutAt: 5,
};
export const COURTS = ['jerry-outdoor', 'training-center', 'professional-arena', 'school-court', 'sunset-park', 'rooftop-court', 'night-stadium', 'championship-arena'] as const;
export const DRILLS = ['smash', 'defense', 'net', 'serve', 'free'] as const;
export const SHOTS = ['cao', 'ngang', 'sát lưới'] as const, MARKS = ['đỉnh', 'qua lưới', 'trước khi rơi'] as const;

export type Platform = 'android' | 'iphone' | 'other';
export type State = 'pass' | 'fail' | 'open';
export interface Verdict { state: State; why: string[] }

// --- which device is this ---

/** What the page can tell about the device it runs on. */
export interface Facts {
  ua: string; platform: string; touchPoints: number; webdriver: boolean; gpu: string;
  screen: [number, number]; dpr: number; secure: boolean; standalone: boolean;
  /** Typed or confirmed by the tester. */
  model?: string; os?: string; browser?: string; battery?: string; heat?: string;
}
export const platformOf = (ua: string): Platform => /iPhone/.test(ua) ? 'iphone' : /Android/.test(ua) ? 'android' : 'other';
/** Graphics names no phone reports: desktop drivers, software drawing and the Android emulator. */
const DESKTOP_GPU = /direct3d|d3d1|swiftshader|llvmpipe|softpipe|basic render|geforce|nvidia|radeon|intel|metal renderer: apple m|emulator|translator|virtual|vmware|parallels/i;

/**
 * Why this cannot be taken for a real phone; empty when it can. Closed by default: anything missing or odd counts as emulated.
 * `ownAddress`: the request came from the computer that runs the kit.
 */
export function emulationSigns(facts: Partial<Facts> | undefined, ownAddress: boolean): string[] {
  const signs: string[] = [], f = facts ?? {}, kind = platformOf(f.ua ?? '');
  if (ownAddress) signs.push('trang được mở từ chính máy tính chạy bộ kiểm thử');
  if (f.webdriver !== false) signs.push('trình duyệt do phần mềm điều khiển');
  if (kind === 'other') signs.push('không phải Android hay iPhone');
  if (kind === 'android' && !/^Linux (arm|aarch)/i.test(f.platform ?? '')) signs.push(`nền tảng "${f.platform ?? '?'}" không phải của máy Android`);
  if (kind === 'iphone' && f.platform !== 'iPhone') signs.push(`nền tảng "${f.platform ?? '?'}" không phải của iPhone`);
  if (!f.gpu || DESKTOP_GPU.test(f.gpu)) signs.push(`card đồ họa "${f.gpu || 'không đọc được'}" không phải của điện thoại`);
  if (kind === 'iphone' && f.gpu && !/apple gpu/i.test(f.gpu)) signs.push('iPhone phải có Apple GPU');
  if (!((f.touchPoints ?? 0) >= 2)) signs.push('màn hình không nhận nhiều ngón');
  return signs;
}

// --- cases ---

/** Raw data of one case, as the page recorded it. */
export type Data = Record<string, any>;
export interface CaseRule {
  id: string; title: string; task: string;
  /** `each`: Android and iPhone both have to pass. `one`: any one real phone. */
  phones: 'each' | 'one';
  judge(data: Data, platform: Platform): Verdict;
}
/** Every line that is not true becomes a reason; `open` lines mean not finished, the others mean failed. */
function settle(open: [boolean, string][], fail: [boolean, string][], good: string[] = []): Verdict {
  const wrong = fail.filter(([ok]) => !ok).map(([, why]) => why), missing = open.filter(([ok]) => !ok).map(([, why]) => why);
  return wrong.length ? { state: 'fail', why: [...wrong, ...missing] } : missing.length ? { state: 'open', why: missing } : { state: 'pass', why: good };
}
const list = (value: unknown): any[] => Array.isArray(value) ? value : [];
const num = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) ? value : NaN;
const percent = (share: number): string => (Math.floor(share * 10_000) / 100).toFixed(2).replace('.', ',') + '%';
/** Only fingers on the screen, never a mouse or a keyboard. */
const byTouch = (input: any): [boolean, string][] => [[num(input?.touch) > 0, 'chưa ghi được lần chạm nào'],
  [!input || input.mouse === 0 && input.pen === 0 && input.key === 0, `có dùng chuột, bút hoặc phím (${input?.mouse}/${input?.pen}/${input?.key})`]];

export interface Run { seconds: number; frames: number; p95: number; under34: number; under17: number; longestMs: number; preset: string; fps: number; pixelRatio: number;
  interrupted: number; contextLost: number; hudLost: number; loadMs: number; [more: string]: unknown }
/** Reasons a run cannot stand for ten minutes of uninterrupted play; `short`: it may still be going on. */
function runFaults(run: Run | undefined): { short: string[]; broken: string[] } {
  if (!run) return { short: ['chưa đo'], broken: [] };
  const short = [], broken = [];
  if (!(num(run.seconds) >= limits.minutes * 60 * limits.minutesSlack)) short.push(`mới đo ${Math.round(num(run.seconds) || 0)} giây, cần ${limits.minutes * 60}`);
  if (!(num(run.frames) > 0)) short.push('không có khung hình nào');
  if (run.preset !== 'low') short.push('không ở mức đồ họa Thấp');
  if (run.interrupted) short.push(`bị ngắt ${run.interrupted} lần`);
  if (num(run.longestMs) > limits.longestStallMs) short.push(`có lúc đứng ${(run.longestMs / 1000).toFixed(1)} giây`);
  if (run.contextLost) broken.push(`mất ngữ cảnh đồ họa ${run.contextLost} lần`);
  if (run.hudLost) broken.push(`mất HUD ${run.hudLost} lần`);
  return { short, broken };
}
export const courtShare = (run: Run | undefined): string => run ? `${percent(run.under34)} dưới 34 ms · ${percent(run.under17)} dưới 17 ms · p95 ${run.p95} ms` : '–';
const mb = (run: any) => run?.memoryMb ? run.memoryMb + ' MB' : 'không đo được';

/** The heaviest court: the highest p95, and with equal ones the longest time to draw, then the most triangles. */
export function heaviestCourt(survey: Record<string, Partial<Run>> | undefined): string | null {
  const all = Object.entries(survey ?? {}).filter(([, r]) => num(r?.p95) > 0);
  const order = (r: any) => [num(r.p95), num(r.drawMs) || 0, num(r.triangles) || 0];
  return all.sort(([, a], [, b]) => { const x = order(a), y = order(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; })[0]?.[0] ?? null;
}

const serveKey = (scheme: string, box: string, depth: string) => [scheme, box, depth].join('-');
export const SERVES = ['A', 'B'].flatMap(scheme => ['right', 'left'].flatMap(box => ['short', 'long'].map(depth => ({ scheme, box, depth, key: serveKey(scheme, box, depth) }))));
/** A low shuttle played once from below and over the net; a dive that met the shuttle, cost its price once and left the player in control. */
export const lowOk = (t: any): boolean => t?.shots?.length === 1 && t.over === true && !/smash/i.test(t.shots[0]) && t.contactY < limits.lowContactY;
export const saveOk = (t: any): boolean => t?.shots?.length === 1 && t.dived === true && t.spent?.length === 1 && Math.abs(t.spent[0] - limits.diveCost) < .5 && t.recovered === true && t.movedAfter === true;
export const serveOk = (t: any): boolean => t?.in === true && t.shot === (t.depth === 'short' ? 'serveShort' : 'serveLong');

/** The game read the swipe as the tester was asked to make it, stroke and side. */
export const swipeOk = (s: any): boolean => Boolean(s?.got) && s.got.stroke === s.want?.stroke && s.got.side === s.want.side;

export const CASES: readonly CaseRule[] = [
  { id: 'B01-01', task: 'B01', title: 'Vào trận mặc định trong ba thao tác', phones: 'one', judge: d => settle(
    [[d.started !== undefined, 'chưa vào được sân']],
    [[!(d.taps > limits.taps), `mất ${d.taps} lần chạm, tối đa ${limits.taps}`], [!d.typed, 'có bước phải nhập chữ'],
      [d.started === undefined || d.started.kind === 'match' && !d.started.doubles, 'không phải trận đơn với máy'],
      [d.started === undefined || d.started.difficulty === d.shown?.difficulty && d.started.points === d.shown?.points, `trận mở ra khác với lựa chọn đang hiện (${JSON.stringify(d.shown)} → ${JSON.stringify(d.started)})`]],
    [`${d.taps} lần chạm, ${d.started?.points} điểm, mức ${d.started?.difficulty}`]) },

  { id: 'C04-01', task: 'C04', title: 'Tân thủ học bốn thao tác rồi vào trận', phones: 'one', judge: d => {
    const steps = ['move', 'aim', 'serve', 'return'], name: Record<string, string> = { move: 'di chuyển', aim: 'ngắm', serve: 'giao', return: 'trả cầu' };
    return settle([...steps.map((s): [boolean, string] => [d.wrong?.[s] === true && d.done?.[s] === true, `bước ${name[s]}: cần làm sai một lần rồi làm đúng`]),
      [d.match?.kind === 'match', 'chưa vào trận đầu'], [d.match?.served === true, 'chưa giao hợp lệ ở trận đầu']],
    [[!list(d.texts).some(t => /phím|chuột|W\/A\/S\/D|Space/i.test(t)), 'có câu hướng dẫn đòi phím hoặc chuột'],
      [!d.match?.lessonShown, 'dòng hướng dẫn vẫn hiện trong trận']], ['bốn bước đều sai trước, đúng sau; trận đầu giao hợp lệ']);
  } },

  { id: 'C01-02', task: 'C01', title: 'Giao ngắn và dài bằng hai cách ngắm', phones: 'each', judge: d => {
    const tries = list(d.tries), missing = SERVES.filter(s => !tries.some(t => serveKey(t.scheme, t.box, t.depth) === s.key && serveOk(t)));
    const line = (scheme: string) => { const own = tries.filter(t => t.scheme === scheme); return `cách ${scheme}: ${own.filter(serveOk).length}/${own.length} quả đúng, ${own.reduce((n, t) => n + (num(t.aims) || 0), 0)} lần chỉnh tâm`; };
    return settle([...missing.map((s): [boolean, string] => [false, `còn thiếu cách ${s.scheme}, ô ${s.box === 'right' ? 'phải' : 'trái'}, giao ${s.depth === 'short' ? 'ngắn' : 'dài'}`]), ...byTouch(d.input).slice(0, 1)],
      [...byTouch(d.input).slice(1), [!d.scrolled, 'trang bị cuộn'], [!d.locked, 'trang đòi khóa chuột']], [line('A'), line('B')]);
  } },

  { id: 'C01-03', task: 'C01', title: 'Chạy, giữ lực rồi nhảy đập', phones: 'each', judge: d => {
    const tries = list(d.tries), good = tries.filter(t => t.shots?.length === 1 && t.shots[0] === 'jumpSmash' && t.fingers >= 2 && t.ran >= limits.running && t.peak > 0 && t.end?.speed < limits.still && t.end?.swing === 'ready' && t.end?.fingers === 0);
    return settle([[good.length > 0, tries.length ? `${tries.length} lần thử, chưa có cú nhảy đập trọn vẹn` : 'chưa thử'], ...byTouch(d.input).slice(0, 1)],
      [...byTouch(d.input).slice(1), [!tries.some(t => t.shots?.length > 1), 'một lần nhả ra hơn một cú đánh']], [`${good.length}/${tries.length} lần ra đúng một cú nhảy đập`]);
  } },

  { id: 'C01-04', task: 'C01', title: 'Đỡ thấp và nhoài cứu cầu', phones: 'each', judge: d => {
    const low = list(d.low).filter(lowOk), saves = list(d.save).filter(saveOk);
    const doubleCost = list(d.save).find(t => t.dived && list(t.spent).length > 1);
    return settle([[low.length > 0, 'chưa đỡ được quả thấp nào qua lưới'], [saves.length > 0, 'chưa có lần nhoài chạm cầu rồi đi lại được'], ...byTouch(d.input).slice(0, 1)],
      [...byTouch(d.input).slice(1), [!doubleCost, `một lần nhoài trừ thể lực nhiều lần: ${doubleCost?.spent}`], [!list(d.low).some(t => list(t.shots).some((s: string) => /smash/i.test(s))), 'nút Đánh ra cú đập khi cầu thấp']],
      [`đỡ thấp ${low.length}/${list(d.low).length}, cứu cầu ${saves.length}/${list(d.save).length}, trừ ${saves[0]?.spent?.[0]} thể lực`]);
  } },

  { id: 'C02-02', task: 'C02', title: 'Xoay máy và chuyển ứng dụng khi đang giữ nút', phones: 'each', judge: d => {
    const r = d.rotate ?? {}, a = d.away ?? {}, sides = new Set(list(r.angles).map(x => ((x % 360) + 360) % 360));
    return settle([[r.held === true, 'chưa giữ cả cần lẫn nút khi xoay'], [r.portrait === true, 'chưa xoay dọc'], [sides.has(90) && sides.has(270), 'chưa thử đủ hai chiều ngang'],
      [a.held === true, 'chưa giữ nút khi rời ứng dụng'], [num(a.hiddenMs) >= 1000, 'chưa rời ứng dụng ít nhất một giây'], [r.resumed === true && a.resumed === true, 'chưa chạm lại sau khi quay về']],
    [[r.hint !== false, 'màn dọc không có lời nhắc xoay ngang'], [!list(r.covered).length, `nút nằm trong vùng khuyết: ${list(r.covered).join(', ')}`],
      [!r.stuck && !a.stuck, `còn lệnh cũ sau khi quay lại: ${[r.stuck, a.stuck].filter(Boolean).join('; ')}`], [!r.swings && !a.swings, 'tự vung vợt khi không chạm']], [r.inset > 0 ? `vùng khuyết ${r.inset} px, nút nằm ngoài` : 'máy này không có vùng khuyết', `rời ứng dụng ${Math.round(a.hiddenMs / 1000)} giây, không kẹt nút`]);
  } },

  { id: 'C02-04', task: 'C02', title: 'Trọn trận 11 điểm và năm bài tập chỉ bằng chạm', phones: 'each', judge: d => {
    const m = d.match ?? {}, t = d.drills ?? {}, [a, b] = [num(m.score?.near), num(m.score?.far)], top = Math.max(a, b), low = Math.min(a, b);
    return settle([[m.over === true, 'trận 11 điểm chưa kết thúc'], [m.lobby === true, 'chưa về sảnh từ màn kết quả'], [DRILLS.every(x => list(t.opened).includes(x)), `mới mở ${list(t.opened).length}/5 bài`],
      [t.off === true, 'chưa thử tắt tự bắn'], [t.manual === true, 'chưa bắn tay đúng một quả'], [t.on === true, 'chưa bật lại tự bắn'], [t.reset === true, 'chưa đặt lại số liệu'], ...byTouch(d.input).slice(0, 1)],
    [...byTouch(d.input).slice(1), [!m.over || m.points === limits.points && top >= limits.points && (top === limits.points || top - low <= 2), `tỷ số cuối không hợp lệ: ${a}–${b}`], [!m.auto, 'trận có đoạn máy tự đánh thay người'],
      [!t.offFeeds, `đã tắt tự bắn mà vẫn ra ${t.offFeeds} quả`], [!(t.manualFeeds > 1), `bắn tay ra ${t.manualFeeds} quả`]], [`trận ${a}–${b}, đủ năm bài`]);
  } },

  { id: 'C10-05', task: 'C10', title: 'Vuốt nhẹ và mạnh khi cầm dọc', phones: 'each', judge: d => {
    const all = list(d.swipes), right = all.filter(swipeOk).length, m = d.match ?? {}, wrong = all.length - right, allowed = limits.swipes - limits.swipesRight;
    const range = (stroke: string) => { const v = all.filter(s => s.want?.stroke === stroke && num(s.speed) > 0).map(s => s.speed).sort((a, b) => a - b); return v.length ? `${v[0].toFixed(1)}–${v.at(-1).toFixed(1)}` : 'không có'; };
    return settle([[all.length >= limits.swipes, `mới vuốt ${all.length}/${limits.swipes} lần`], [m.over === true, 'trận 11 điểm chưa kết thúc'], [Boolean(d.feel), 'chưa ghi cảm nhận độ khó'], ...byTouch(d.input).slice(0, 1)],
      [...byTouch(d.input).slice(1), [wrong <= allowed, `${wrong} lần game hiểu sai ý, tối đa ${allowed}; tốc độ nhẹ ${range('drop')}, mạnh ${range('clear')}`], [!m.left, `trang bị rời đi ${m.left} lần khi đang vuốt`], [m.upright !== false, 'có lúc không cầm dọc']],
      [`${right}/${all.length} lần đúng ý; tốc độ nhẹ ${range('drop')}, mạnh ${range('clear')}`, `trận ${m.score?.near}–${m.score?.far}, ${m.fps} FPS, độ khó: ${d.feel}, nhận nhầm khi chơi: ${d.misread}`]);
  } },

  { id: 'G01-01', task: 'G01', title: 'Chọn lại sân đầu và đấu lại', phones: 'one', judge: d => settle(
    [[d.other !== undefined && d.other !== d.first, 'chưa vào sân thứ hai'], [d.again !== undefined, 'chưa đấu lại']],
    [[d.again === undefined || d.again.court === d.first, `đấu lại ở ${d.again?.court}, đã chọn ${d.first}`], [d.again === undefined || d.again.near === 0 && d.again.far === 0, 'tỷ số không về 0–0'],
      [d.again === undefined || d.again.nets === 1 && d.again.mats === 1 && d.again.boards === 1 && list(d.again.venues).join() === d.first, `còn sót cảnh sân khác: ${JSON.stringify(d.again)}`]], [`${d.first} → ${d.other} → ${d.first}, 0–0`]) },

  { id: 'G01-03', task: 'G01', title: 'Nhìn rõ cầu trên tám sân', phones: 'one', judge: d => {
    const marks = COURTS.flatMap(court => ['near', 'far'].flatMap(cam => SHOTS.flatMap(shot => MARKS.map(mark => [court, cam, shot, mark].join(' · ')))));
    const taps = d.taps ?? {}, missed = marks.filter(m => taps[m] !== undefined && !(taps[m] <= limits.pointAtPx)), clips = COURTS.flatMap(court => ['near', 'far'].map(cam => [court, cam].join(' · ')));
    return settle([[marks.every(m => taps[m] !== undefined), `mới chỉ ${marks.filter(m => taps[m] !== undefined).length}/${marks.length} mốc cầu`], [clips.every(c => d.clear?.[c] !== undefined), `mới xem ${clips.filter(c => d.clear?.[c] !== undefined).length}/${clips.length} đoạn chạy lùi`]],
      [[!missed.length, `không chỉ đúng cầu ở: ${missed.slice(0, 6).join('; ')}${missed.length > 6 ? ` và ${missed.length - 6} mốc khác` : ''}`], [!clips.some(c => d.clear?.[c] === false), `có vật che hoặc bóng đôi ở: ${clips.filter(c => d.clear?.[c] === false).join('; ')}`]], [`chỉ đúng ${marks.length}/${marks.length} mốc`]);
  } },

  { id: 'C03-03', task: 'C03', title: 'Cài lên màn hình chính, chơi khi mất mạng', phones: 'each', judge: d => {
    const i = d.installed ?? {}, o = d.offline ?? {};
    return settle([[i.standalone === true, 'chưa mở từ biểu tượng'], [i.named !== undefined, 'chưa xác nhận tên và biểu tượng'], [i.files > 0 && i.saved === i.files, `đã lưu ${i.saved ?? 0}/${i.files ?? '?'} tệp`], [d.ready === true, 'chưa thấy game báo đã lưu xong'],
      [o.standalone === true && o.booted === true, 'chưa mở lại từ biểu tượng khi mất mạng'], [o.fed === true && o.hit === true, 'chưa bắn và đánh trúng cầu ở sân tập'], [o.scored === true, 'trận với máy chưa có điểm']],
    [[i.named !== false, 'sai tên hoặc biểu tượng'], [o.character === undefined || o.character === 'kai', `nhân vật là ${o.character}`], [o.court === undefined || o.court === 'jerry-outdoor', `sân là ${o.court}`], [!o.asked, 'trận với máy đòi đăng nhập']], [`${i.files} tệp đã lưu, chơi được khi không có mạng`]);
  } },

  { id: 'C03-02', task: 'C03', title: 'Ba mức đồ họa và mục tiêu 60 FPS', phones: 'one', judge: d => {
    const caps: Record<string, any> = { low: { ratio: 1, shadows: false, spectators: false }, medium: { ratio: 1.5, shadows: true, spectators: false }, high: { ratio: 2, shadows: true, spectators: true } };
    const p = d.presets ?? {}, r = d.replay ?? {}, run = d.run as Run | undefined, { short, broken } = runFaults(run), same = JSON.stringify(r.live) === JSON.stringify(r.fps30);
    return settle([...Object.keys(caps).map((k): [boolean, string] => [p[k] !== undefined && p[k].clear !== undefined, `chưa xem mức ${k}`]), [!short.length, `lượt 60 FPS: ${short.join(', ')}`], [r.fps30 !== undefined, 'chưa phát lại ở 30 FPS']],
      [...Object.entries(caps).map(([k, cap]): [boolean, string] => [p[k] === undefined || Math.abs(p[k].pixelRatio - Math.min(cap.ratio, p[k].dpr)) < 1e-6 && p[k].shadows === cap.shadows && p[k].spectators === cap.spectators, `mức ${k} không đúng thông số đã khai báo`]),
        ...Object.keys(caps).map((k): [boolean, string] => [p[k]?.clear !== false, `mức ${k}: cầu, lưới hoặc biên không rõ`]), [!broken.length, broken.join(', ')], [r.fps30 === undefined || same, 'phát lại ở 30 FPS ra kết quả khác']],
      [`${percent(run?.under17 ?? 0)} khung dưới 17 ms: ${(run?.under17 ?? 0) >= limits.share ? 'đạt' : 'KHÔNG đạt'} mục tiêu 60 FPS`, `30 FPS ra cùng kết quả sau ${r.live?.steps} bước`]);
  } },

  { id: 'C03-01', task: 'C03', title: '10 phút trên sân nặng nhất ở mức Thấp', phones: 'each', judge: d => {
    const runs = d.runs ?? {}, survey = d.survey ?? {}, missing = COURTS.filter(c => !(num(survey[c]?.p95) > 0));
    // Once every court has its ten minutes, those say more about the heaviest one than the short survey.
    const full = COURTS.every(c => runs[c] && !runFaults(runs[c]).short.length), court = heaviestCourt(full ? runs : survey), run = court ? runs[court] as Run | undefined : undefined, { short, broken } = runFaults(run);
    return settle([[!missing.length, `chưa đo nhanh ${missing.length} sân`], [!short.length, `${court ?? 'sân nặng nhất'}: ${short.join(', ')}`]],
      [[!broken.length, broken.join(', ')], [short.length > 0 || run!.under34 >= limits.share, `${court}: chỉ ${percent(run?.under34 ?? 0)} khung dưới 34 ms, cần 95%`]], [`${court}: ${courtShare(run)}`, `bộ nhớ ${mb(run)}, ${run?.calls} lần vẽ`]);
  } },

  // A slow court is a result, not a failure: the ranked list leaves it out. The case asks for a full set of numbers.
  { id: 'G01-04', task: 'G01', title: 'Mỗi sân 10 phút ở mức Thấp', phones: 'each', judge: d => {
    const runs = d.runs ?? {}, lines = COURTS.map(c => ({ c, ...runFaults(runs[c]) })), done = lines.filter(l => !l.short.length);
    return settle([[done.length === COURTS.length, `mới xong ${done.length}/${COURTS.length} sân${lines.filter(l => l.short.length).slice(0, 2).map(l => `; ${l.c}: ${l.short.join(', ')}`).join('')}`]],
      [[!lines.some(l => l.broken.length), lines.filter(l => l.broken.length).map(l => `${l.c}: ${l.broken.join(', ')}`).join('; ')]],
      [`đủ điều kiện xếp hạng trên máy này: ${COURTS.filter(c => runs[c]?.under34 >= limits.share).join(', ') || 'không sân nào'}`]);
  } },

  { id: 'D08-01', task: 'D08', title: '10 trận với máy tính, ba bản ghi khớp nhau', phones: 'each', judge: (d, platform) => {
    const kind = platform === 'iphone' ? 'quick' : 'private', rows = list(d.matches), checked = rows.map(m => duelFaults(m, kind)), wrong = checked.flatMap((f, i) => f.wrong.map(w => `trận ${rows[i]?.n}: ${w}`));
    const done = rows.filter((m, i) => !checked[i].open.length), ids = new Set(done.map(m => m.server?.match)), sides = new Set(done.map(m => m.phone?.side)), points = new Set(done.map(m => m.points)), later = d.history?.pc && d.history.phone ? d.history : undefined;
    return settle([[done.length >= limits.duels, `mới xong ${done.length}/${limits.duels} trận`], [sides.size === 2, 'chưa đổi bên'], [kind === 'quick' || points.size === 2, 'chưa xen kẽ 11 và 21 điểm'],
      [kind === 'private' || done.some(m => m.n === limits.cutAt && m.cut === true && m.returned === true), `chưa mất mạng rồi nối lại ở trận ${limits.cutAt}`], [later !== undefined, 'chưa tải lại trang để xem lịch sử']],
    [[!wrong.length, wrong.join('; ')], [ids.size === done.length, 'có hai trận trùng mã'], [later === undefined || done.every(m => later.pc?.includes(m.server.match) && later.phone?.includes(m.server.match)), 'lịch sử sau khi tải lại thiếu trận'],
      [later === undefined || new Set(later.phone).size === list(later.phone).length && new Set(later.pc).size === list(later.pc).length, 'lịch sử ghi trùng một trận']],
    [`${done.length} trận ${kind === 'quick' ? 'thường' : 'phòng riêng'} khớp cả ba nơi`, `người thật đánh ${done.filter(m => m.phone?.driver === 'person').length}, máy đánh thay trên điện thoại ${done.filter(m => m.phone?.driver !== 'person').length}`]);
  } },
];

/** Compare the three records of one match: this PC, the phone and the match server. */
export function duelFaults(m: any, kind: 'private' | 'quick'): { open: string[]; wrong: string[] } {
  const open: string[] = [], wrong: string[] = [], { pc, phone, server } = m ?? {};
  if (!pc || !phone || !server) return { open: ['chưa đủ ba bản ghi'], wrong };
  const at = (id: number) => server.players?.find((p: any) => p.id === id)?.score, seen = (r: any) => `${r.for}–${r.against}`;
  if (pc.match !== server.match || phone.match !== server.match) wrong.push('ba nơi ghi ba mã trận khác nhau');
  if (server.end !== 'score') wrong.push(`trận kết thúc kiểu "${server.end}", không phải hết điểm`);
  if (server.kind !== kind) wrong.push('sai loại trận');
  if (server.points !== m.points) wrong.push('sai số điểm của trận');
  if (server.copies !== 1) wrong.push(`máy chủ có ${server.copies} bản ghi`);
  for (const [name, r, rival] of [['máy tính', pc, phone], ['điện thoại', phone, pc]] as const) {
    if (r.for !== at(r.user) || r.against !== at(rival.user)) wrong.push(`${name} ghi ${seen(r)}, máy chủ ghi ${at(r.user)}–${at(rival.user)}`);
    if (r.won !== (server.winner === r.user)) wrong.push(`${name} và máy chủ khác nhau về người thắng`);
    if (r.copies !== 1) wrong.push(`${name} có ${r.copies} bản ghi`);
  }
  return { open, wrong };
}

// --- a phone's results and the summaries ---

export interface Entry { data: Data; /** The tester gave up, in their words. */ gaveUp?: string; at?: string;
  /** Why earlier attempts did not pass, oldest first. */ past?: string[] }
export interface PhoneRun {
  id: string; kit: 1; build: string; started: string; updated: string;
  /** Set by the PC and never by the page; once emulated, always emulated. */
  emulated: string[] | null;
  facts: Facts; cases: Record<string, Entry>; errors: string[];
}
/** Verdict of one case of one phone, from its raw data. */
export function verdictOf(run: Pick<PhoneRun, 'cases' | 'facts'>, id: string): Verdict {
  const rule = CASES.find(c => c.id === id), entry = run.cases[id];
  if (!rule || !entry) return { state: 'open', why: ['chưa làm'] };
  if (entry.gaveUp !== undefined) return { state: 'fail', why: [`người thử báo không làm được: ${entry.gaveUp || 'không ghi lý do'}`] };
  try { return rule.judge(entry.data ?? {}, platformOf(run.facts?.ua ?? '')); } catch (error) { return { state: 'open', why: [`dữ liệu hỏng: ${error}`] }; }
}
/** A run counts only when the PC looked for signs of emulation and found none. */
export const isReal = (run: Pick<PhoneRun, 'emulated'>): boolean => Array.isArray(run.emulated) && run.emulated.length === 0;
const LABEL: Record<State, string> = { pass: 'ĐẠT', fail: 'KHÔNG ĐẠT', open: 'Chưa xong' };
/** The words a summary may use. The real ones are out of reach for anything but a real phone. */
export const label = (state: State, real: boolean): string => real ? LABEL[state] : { pass: 'giả lập: chạy hết', fail: 'giả lập: báo lỗi', open: 'giả lập: chưa xong' }[state];
const cell = (text: string) => text.replaceAll('|', '/').replaceAll('\n', ' ');

/** Vietnamese summary of one phone. */
export function phoneSummary(run: PhoneRun): string {
  const real = isReal(run), f = run.facts, rows = CASES.map(c => { const v = verdictOf(run, c.id); return `| ${c.id} | ${c.title} | ${label(v.state, real)} | ${cell([v.why.join('; '), ...(run.cases[c.id]?.past ?? []).map((p, i) => `lần ${i + 1} trước đó: ${p}`)].join(' · '))} |`; });
  const runs = (run.cases['G01-04']?.data?.runs ?? {}) as Record<string, Run>, courts = COURTS.filter(c => runs[c]);
  return [real ? `# ${f.model || 'Điện thoại'} · kết quả kiểm trên máy thật` : '# GIẢ LẬP · không phải kết quả nghiệm thu', '',
    ...real ? [] : ['Bản chạy thử bộ công cụ trên máy tính. Không ca nào ở đây được tính là đạt.', '', `Dấu hiệu: ${(run.emulated ?? ['chưa kiểm']).join('; ')}.`, ''],
    `- Máy: ${f.model || 'chưa ghi'} · ${f.os || 'chưa ghi hệ điều hành'} · ${f.browser || 'chưa ghi trình duyệt'}`,
    `- Màn hình: ${f.screen?.join('×')} điểm, mật độ ${f.dpr} · đồ họa ${f.gpu || '?'}`, `- Pin lúc đầu: ${f.battery || 'không đo được'} · máy lúc đầu: ${f.heat || 'không ghi'}`,
    `- Bản game: ${run.build} · bắt đầu ${run.started} · cập nhật ${run.updated}`, '',
    '| Ca | Việc | Kết quả | Chi tiết |', '|---|---|---|---|', ...rows, '',
    ...courts.length ? ['| Sân (mức Thấp) | Thời gian chơi | Tải | Khung hình | Lần vẽ | Bộ nhớ |', '|---|---:|---:|---|---:|---|', ...courts.map(c => `| ${c} | ${Math.round(runs[c].seconds)} s | ${Math.round(runs[c].loadMs)} ms | ${courtShare(runs[c])} | ${runs[c].calls ?? '–'} | ${mb(runs[c])} |`), ''] : [],
    ...run.errors.length ? ['Lỗi trang ghi được:', ...run.errors.slice(0, 20).map(e => `- ${cell(e)}`), ''] : ['Không có lỗi trang nào.', '']].join('\n');
}

export interface CaseTotal { id: string; task: string; closed: boolean; missing: string[] }
/** Which cases all the phones together have closed. Emulated runs are left out before anything is counted. */
export function totals(runs: readonly PhoneRun[]): CaseTotal[] {
  const real = runs.filter(isReal);
  return CASES.map(({ id, task, phones }) => {
    const passed = (p: Platform) => real.filter(r => platformOf(r.facts.ua) === p && verdictOf(r, id).state === 'pass'), android = passed('android'), iphone = passed('iphone'), missing: string[] = [];
    if (phones === 'one') { if (!android.length && !iphone.length) missing.push('một điện thoại thật'); }
    else { if (!android.length) missing.push('Android'); if (!iphone.length) missing.push('iPhone'); }
    if (id === 'C02-02' && !missing.length && ![...android, ...iphone].some(r => num(r.cases[id].data.rotate?.inset) > 0)) missing.push('một máy có vùng khuyết');
    if (id === 'D08-01' && !missing.length) {
      const ids = new Set([android[0], iphone[0]].flatMap(r => r.cases[id].data.matches.map((m: any) => m.server.match)));
      if (ids.size < limits.duels * 2) missing.push(`20 mã trận khác nhau (mới có ${ids.size})`);
    }
    return { id, task, closed: !missing.length, missing };
  });
}
/** Vietnamese summary of all phones: what is closed and what is left. */
export function overallSummary(runs: readonly PhoneRun[]): string {
  const real = runs.filter(isReal), all = totals(runs), tasks = [...new Set(all.map(c => c.task))];
  const name = (r: PhoneRun) => cell(r.facts.model || r.id), head = real.map(name);
  return ['# Tổng hợp kiểm thử trên điện thoại thật', '', real.length ? `Máy thật: ${head.join(', ')}.` : 'Chưa có điện thoại thật nào.', ...runs.length > real.length ? [`Bỏ qua ${runs.length - real.length} lượt giả lập.`] : [], '',
    `| Ca | ${[...head, 'Kết luận'].join(' | ')} |`, `|---|${head.map(() => '---|').join('')}---|`,
    ...all.map(c => `| ${[c.id, ...real.map(r => label(verdictOf(r, c.id).state, true)), c.closed ? 'Đủ điều kiện đóng ca' : `Còn thiếu: ${c.missing.join(', ')}`].join(' | ')} |`), '',
    ...tasks.map(t => { const left = all.filter(c => c.task === t && !c.closed).map(c => c.id); return `- ${t}: ${left.length ? `còn ${left.join(', ')}` : 'phần điện thoại đã xong'}`; }), ''].join('\n');
}

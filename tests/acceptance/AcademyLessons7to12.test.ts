import modelUrl from '../../public/models/athlete.glb?url&inline';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Scene, Vector3, type Group } from 'three';
import { BotBrain } from '../../src/ai/BotBrain';
import { BotPerception } from '../../src/ai/BotPerception';
import { difficultyParams } from '../../src/ai/Difficulty';
import { COURT, serviceBox } from '../../src/court/CourtGeometry';
import { mulberry32 } from '../../src/core/rng';
import { config } from '../../src/game/GameConfig';
import { GameEvents } from '../../src/game/GameEvents';
import { emptyIntent, type PlayerIntent, type ShotType, type Side } from '../../src/game/types';
import { MatchFlow } from '../../src/match/MatchFlow';
import { MatchRules } from '../../src/match/MatchRules';
import { RallyReferee } from '../../src/match/RallyReferee';
import { PlayerController } from '../../src/player/PlayerController';
import { GuestProfileSession } from '../../src/profile/GuestProfileSession';
import { GuestProfileStore } from '../../src/profile/GuestProfileStore';
import { ShuttleController, type BodyCapsule } from '../../src/shuttle/ShuttleController';
import { predictLanding } from '../../src/shuttle/ShuttlePhysics';
import { advanceSimulationFigure } from '../../src/simulation/AdvanceFigure';
import { stepMatchTick } from '../../src/simulation/MatchTick';
import { placeSinglesPlayer, singlesBotIntent } from '../../src/simulation/SinglesLifecycle';
import { createSimulationFigure, parseSimulationTemplate, type SimulationFigure } from '../../src/simulation/SimulationFigure';
import { LessonDirector } from '../../src/training/LessonDirector';
import { LESSONS, landingFault, lessonStep, lessonUnlocked, type LessonStep } from '../../src/training/Lessons';

const CM = .01, dt = config.physics.fixedDt, KEY = 'badminton.profile.default';

const guests = (saved?: object) => {
  const data = new Map<string, string>(saved ? [[KEY, JSON.stringify(saved)]] : []);
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); },
    key: (i: number) => [...data.keys()][i] ?? null, get length() { return data.size; } };
  return { data, open: () => new GuestProfileSession(new GuestProfileStore(() => storage)) };
};

/** The real director on the real court events; the learner's body and the menus are left out. */
function academy(profiles = guests().open(), touch = false) {
  const events = new GameEvents(), shuttle = new ShuttleController(events), learner = new Vector3(0, 0, 3), aim = new Vector3(0, 0, -3);
  const rival = new Vector3(0, 0, -3.4), body = { saving: false };
  const showAcademy = vi.fn(), prepareRival = vi.fn((p: { x: number; z: number }) => { rival.set(p.x, 0, p.z); });
  const director = new LessonDirector({ scene: new Scene(), shuttle, events, learner, aim, rival, saving: () => body.saving, prepareRival, usesTouch: () => touch,
    profileId: () => profiles.current().profile.id, receiverBox: () => serviceBox('far', 'right'), setTrainingMode: vi.fn(),
    resetPracticeServe: vi.fn(), prepareServe: vi.fn(), stars: () => profiles.current().profile.academy,
    recordLesson: (owner, lesson, run) => Boolean(profiles.recordLesson(owner, lesson, run).warning), showAcademy });
  const face = new Vector3(0, 1.5, 2.5);
  events.on('shuttleHit', e => director.onHit(e));
  events.on('swingMissed', e => director.onMiss(e, face));
  events.on('shuttleLanded', e => { director.onAttemptLanded(e); director.onTutorialLanded(e); });
  director.syncOwner();
  const hit = (shot: ShotType, { owner = 'near' as Side, kmh = 72, id = undefined as number | undefined } = {}) => {
    events.emit('shuttleHit', { owner, pos: new Vector3(0, 1, 3), speed: kmh / 3.6, shot, grade: 'perfect', errorMs: 0, ...(id ? { academyAttemptId: id } : {}) });
    events.flush();
  };
  const land = (x: number, z: number, { owner = 'near' as Side, id = undefined as number | undefined } = {}) => {
    events.emit('shuttleLanded', { pos: new Vector3(x, 0, z), lastHitter: owner, ...(id ? { academyAttemptId: id } : {}) });
    events.flush();
  };
  const begin = (lesson: number, kind: 'official' | 'practice' | 'fix' = 'official') => {
    if (director.lesson !== lesson) director.select(lesson);
    director.startAcademy(kind);
    return director.step!;
  };
  /** Feedback of the most recent official attempt. */
  const last = () => { const r = director.snapshot().results.at(-1); return r && (r.success ? 'đạt' : r.feedback); };
  /** Do exactly what the live attempt asks for, or spoil its last landing. */
  const perform = (good: boolean, kmh = 72) => {
    const step = director.step!;
    if (step.route) {
      for (const c of good ? step.route : [step.route[0], step.route[2]]) { learner.set(c.x, 0, c.z); if (director.academyActive) director.stepAcademy(); }
      learner.set(0, 0, 3); return;
    }
    const parts = [step, ...step.chain ?? []];
    parts.forEach((p, i) => {
      learner.y = p.airborne ? .8 : 0; body.saving = Boolean(p.save);
      if (p.pullDepth) rival.set(0, 0, -p.pullDepth + .3);
      hit(p.shots?.[0] ?? 'lift', { kmh }); const to = p.finish?.aim ?? p.aim;
      land(good || i < parts.length - 1 ? to.x : 4, to.z);
    });
    learner.y = 0; body.saving = false;
  };
  const official = (lesson: number, correct: number, kmh = 72) => {
    if (director.lesson !== lesson) director.select(lesson);
    director.resetOfficial();
    for (let i = 0; i < 10; i++) { director.startAcademy('official'); perform(i < correct, kmh); }
  };
  return { director, events, shuttle, learner, aim, rival, body, face, profiles, showAcademy, hit, land, begin, last, perform, official };
}

beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ style: {}, hidden: false, textContent: '', setAttribute() {} }) }); });
afterAll(() => { vi.unstubAllGlobals(); });

/** Every official run in the cases stores its attempt once, even when the landing repeats. */
function once({ director, land }: ReturnType<typeof academy>, id: number) {
  land(0, -5, { id });
  expect(director.snapshot().results).toHaveLength(1);
}

describe('C06-01 · Bài 07 · Nhảy đập', () => {
  it('đập trên không vào sân đạt đúng một lần, đáp đất rồi mới vung báo đúng lỗi', () => {
    const lab = academy(); lab.begin(7); const id = lab.director.snapshot().attemptId!;
    lab.perform(true); once(lab, id);
    expect(lab.director.snapshot().results[0]).toMatchObject({ success: true, technique: 'nhảy đập' });
    lab.begin(7); lab.hit('halfSmash'); lab.land(1, -4.8);
    expect(lab.last()).toBe('landed');
    lab.begin(7); lab.learner.y = .5; lab.hit('attackClear'); lab.land(1, -4.8);
    expect(lab.last()).toBe('wrong-shot');
  });
  it('D − 1 tick còn trên không đạt, D + 1 tick chân đã chạm đất bị loại', () => {
    const at = (offset: number) => {
      const lab = academy(), player = new PlayerController('kai', 'near'); lab.begin(7);
      const jump = emptyIntent(); jump.jumpPressed = true; player.step(dt, jump);
      const heights: number[] = [];
      while (!player.landedThisStep) { player.step(dt, emptyIntent()); heights.push(player.pos.y); }
      player.step(dt, emptyIntent()); heights.push(player.pos.y);
      lab.learner.y = heights[heights.length - 2 + offset];
      lab.hit('jumpSmash'); lab.land(1, -4.8); return lab.last();
    };
    expect(at(-1)).toBe('đạt'); expect(at(1)).toBe('landed');
  });
});

describe('C06-02 · Bài 08 · Phòng thủ', () => {
  it('luân phiên đập dọc và tạt chéo, đỡ được cả hai thì đạt', () => {
    const lab = academy();
    const one = lab.begin(8), id = lab.director.snapshot().attemptId!; lab.hit('lift'); lab.land(0, -4.8); once(lab, id);
    const two = lab.begin(8); lab.hit('block'); lab.land(0, -1.5);
    expect([one.feed!.kind, two.feed!.kind]).toEqual(['smash', 'drive']);
    expect(Math.sign(two.feed!.from.x)).toBe(-Math.sign(two.feed!.x)); // Chéo sân.
    expect(Math.sign(one.feed!.from.x)).toBe(Math.sign(one.feed!.x)); // Dọc.
    expect(lab.director.snapshot()).toMatchObject({ correct: 2 });
  });
  it('cầu chạm lưới rơi về bên mình báo không qua lưới', () => {
    const lab = academy(); lab.begin(8);
    lab.shuttle.launch(new Vector3(0, 1.2, .5), new Vector3(0, 0, -8), 'near'); lab.hit('block');
    const net = vi.fn(); lab.events.on('shuttleNet', net);
    for (let t = 0; t < 240 && lab.director.academyActive; t++) { lab.shuttle.step(dt, []); lab.events.flush(); }
    expect(net).toHaveBeenCalled(); expect(lab.last()).toBe('net');
  });
  it('z = −6,70 m trên biên đạt, z = −6,80 m ngoài sân', () => {
    const lab = academy();
    lab.begin(8); lab.hit('lift'); lab.land(0, -6.7); expect(lab.last()).toBe('đạt');
    lab.begin(8); lab.hit('lift'); lab.land(0, -6.8); expect(lab.last()).toBe('out');
  });
});

describe('C06-03 · Bài 09 · Cứu cầu', () => {
  it('nhoài rồi trả vào sân đạt, đứng yên trả hợp lệ báo thiếu động tác cứu', () => {
    const lab = academy(); lab.begin(9); const id = lab.director.snapshot().attemptId!; lab.perform(true); once(lab, id);
    lab.begin(9); lab.hit('lift'); lab.land(0, -4.5);
    expect(lab.last()).toBe('no-save');
  });
  it('chạm ở F − 1 tick đạt, F + 1 tick không cứu ngược kết quả', () => {
    const at = (offset: number) => {
      const lab = academy(); lab.begin(9); lab.body.saving = true;
      const id = lab.director.snapshot().attemptId!, drop = () => lab.shuttle.launch(new Vector3(1.7, 1, 2.9), new Vector3(0, -2, 0), 'far');
      drop(); let floor = 0; while (lab.shuttle.inPlay) { lab.shuttle.step(dt, []); floor++; }
      lab.events.tagAcademyAttempt(null); lab.events.flush(); lab.events.tagAcademyAttempt(id);
      drop();
      for (let t = 1; t <= floor + 1; t++) {
        if (t === floor + offset) lab.hit('lift', { id });
        if (t === floor && offset < 0) break; // Đã trả đi, không còn rơi ở sân mình.
        lab.shuttle.step(dt, []); lab.events.flush(); if (lab.director.academyActive) lab.director.stepAcademy();
      }
      lab.land(0, -4.5, { id });
      expect(lab.director.snapshot().results).toHaveLength(1);
      return lab.last();
    };
    expect(at(-1)).toBe('đạt'); expect(at(1)).toBe('out-of-reach');
  });
});

describe('C06-04 · Bài 10 · Di chuyển sáu góc', () => {
  const walk = (lab: ReturnType<typeof academy>, points: readonly { x: number; z: number }[]) => {
    for (const p of points) { lab.learner.set(p.x, 0, p.z); if (lab.director.academyActive) lab.director.stepAcademy(); }
    lab.learner.set(0, 0, 3);
  };
  it('trước trái, giữa, sau phải đúng thứ tự đạt; bỏ vùng giữa báo chưa về giữa', () => {
    const lab = academy(), [front, centre, back] = lab.begin(10).route!;
    expect([front.x < 0, front.z < centre.z, back.x > 0, back.z > centre.z]).toEqual([true, true, true, true]);
    walk(lab, [front, centre, back, front, centre, back]);
    expect(lab.director.snapshot()).toMatchObject({ correct: 1, results: [{ success: true }] });
    const [a, , b] = lab.begin(10).route!; walk(lab, [a, b]); expect(lab.last()).toBe('no-centre');
    const [, , wrong] = lab.begin(10).route!; walk(lab, [wrong]); expect(lab.last()).toBe('wrong-order');
    lab.begin(10); for (let t = 0; t < config.academy.routeSeconds / dt; t++) lab.director.stepAcademy();
    expect(lab.last()).toBe('timeout');
  });
  it('trong mép vùng giữa 1 cm đạt, ngoài mép 1 cm không', () => {
    const at = (off: number) => {
      const lab = academy(), [a, c, b] = lab.begin(10).route!;
      walk(lab, [a, { x: c.x, z: c.z + c.radius + off }, b]); return lab.last();
    };
    expect(at(-CM)).toBe('đạt'); expect(at(CM)).toBe('no-centre');
  });
  it('10 cặp có đủ sáu góc, mỗi cặp hai góc khác nhau', () => {
    const routes = Array.from({ length: 10 }, (_, i) => lessonStep(10, i).route!), key = (c: { x: number; z: number }) => c.x + ',' + c.z;
    expect(new Set(routes.flatMap(([a, , b]) => [key(a), key(b)])).size).toBe(6);
    expect(new Set(routes.map(([a, , b]) => key(a) + '>' + key(b))).size).toBe(10);
    expect(routes.every(([a, , b]) => key(a) !== key(b))).toBe(true);
  });
});

describe('C06-05 · Bài 11 · Liên hoàn ba cú', () => {
  it('phông, bỏ nhỏ, đập trúng ba vùng riêng tạo đúng một lượt đạt', () => {
    const lab = academy(), step = lab.begin(11), id = lab.director.snapshot().attemptId!;
    expect([step, ...step.chain!].map(s => s.technique)).toEqual(['phông', 'bỏ nhỏ', 'đập']);
    lab.perform(true); once(lab, id);
    expect(lab.director.snapshot()).toMatchObject({ correct: 1 });
  });
  it('đảo bỏ nhỏ và phông báo sai thứ tự kỹ thuật', () => {
    const lab = academy(), step = lab.begin(11), drop = step.chain![0];
    lab.hit('drop'); lab.land(drop.aim.x, drop.aim.z);
    lab.hit('clear'); lab.land(step.aim.x, step.aim.z); lab.hit('halfSmash'); lab.land(1.3, -4.5);
    expect(lab.director.snapshot()).toMatchObject({ correct: 0, results: [{ feedback: 'wrong-order', technique: 'phông' }] });
  });
  it('hai cú chưa có kết quả; cú ba trước hạn 1 tick đạt, sau hạn 1 tick hỏng chuỗi', () => {
    const at = (offset: number) => {
      const lab = academy(), step = lab.begin(11), [drop, smash] = step.chain!;
      lab.hit('clear'); lab.land(step.aim.x, step.aim.z); lab.hit('drop'); lab.land(drop.aim.x, drop.aim.z);
      expect(lab.director.snapshot()).toMatchObject({ results: [], attemptId: expect.any(Number) });
      expect(lab.director.step).toBe(smash); const id = lab.director.snapshot().attemptId!;
      let limit = 0; { // Hạn của cú ba, đo trên một lượt giống hệt.
        const probe = academy(), s = probe.begin(11); probe.hit('clear'); probe.land(s.aim.x, s.aim.z); probe.hit('drop'); probe.land(s.chain![0].aim.x, s.chain![0].aim.z);
        while (probe.director.academyActive) { probe.shuttle.held = true; probe.director.stepAcademy(); limit++; }
      }
      for (let t = 1; t <= limit + 1; t++) {
        if (t === limit + offset) lab.hit('halfSmash', { id });
        lab.shuttle.held = true; if (lab.director.academyActive) lab.director.stepAcademy();
      }
      lab.land(smash.aim.x, smash.aim.z, { id });
      expect(lab.director.snapshot().results).toHaveLength(1);
      return lab.last();
    };
    expect(at(-1)).toBe('đạt'); expect(at(1)).toBe('abandoned');
  });
});

describe('C06-06 · Bài 12 · Chiến thuật với bot', () => {
  /** Drop, let the bot answer, then hit deep with the bot this far from the net. */
  const rally = (lab: ReturnType<typeof academy>, depth: number) => {
    const step = lab.begin(12); lab.hit('drop'); lab.rival.z = -depth;
    lab.hit('lift', { owner: 'far' }); lab.hit('clear'); lab.rival.z = -5; lab.land(step.finish!.aim.x, step.finish!.aim.z);
    return lab.last();
  };
  it('bỏ nhỏ kéo bot lên rồi phông trúng vùng cuối đạt một lần', () => {
    const lab = academy(); lab.director.select(12); expect(rally(lab, 2)).toBe('đạt');
    lab.land(0, -5.7); expect(lab.director.snapshot().results).toHaveLength(1);
  });
  it('đánh cuối sân khi bot còn ở cuối sân báo chưa kéo đối thủ', () => {
    const lab = academy(); lab.begin(12); lab.rival.z = -5; lab.hit('clear'); lab.land(0, -5.7);
    expect(lab.last()).toBe('not-pulled');
  });
  it('mép vùng trước 1 cm quyết định, pha mới không thừa hưởng pha cũ', () => {
    const lab = academy(), edge = config.academy.frontDepth;
    expect(rally(lab, edge - CM)).toBe('đạt');
    expect(rally(lab, edge + CM)).toBe('not-pulled');
    lab.begin(12); expect(-lab.rival.z).toBeGreaterThan(edge); lab.hit('clear'); lab.land(0, -5.7); expect(lab.last()).toBe('not-pulled');
  });
});

describe('C06-07 · Hoàn thành liên tục 12 bài và mở lại giữa lộ trình', () => {
  it('6 bài đầu 6/10, tải lại, 6 bài sau 8/10: đủ 12 bài, 18 sao, không có bài 13', () => {
    const store = guests(); let lab = academy(store.open());
    const stars = () => store.open().current().profile.academy; // Đọc lại từ bộ nhớ như khi mở lại trang.
    const open = () => LESSONS.filter(l => lessonUnlocked(stars(), l.id)).map(l => l.id);
    expect(open()).toEqual([1]);
    lab.director.startMovement();
    for (let i = 0; i < 10; i++) {
      const s = i % 2 ? -1 : 1; lab.learner.set(s * .8, 0, 3); lab.aim.set(i < 6 ? -s * 1.3 : s * 1.3, 0, -4.15);
      for (let t = 0; t < 420; t++) lab.director.stepMovement();
    }
    for (let lesson = 2; lesson <= 6; lesson++) { expect(open()).toContain(lesson); lab.official(lesson, 6); }
    expect(stars()).toEqual({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 });
    expect(open()).toEqual([1, 2, 3, 4, 5, 6, 7]);

    lab = academy(store.open()); expect(lab.director.lesson).toBe(7);
    for (let lesson = 7; lesson <= 12; lesson++) {
      expect(open()).toContain(lesson); lab.official(lesson, 8);
      expect(lab.director.snapshot(), `bài ${lesson}`).toMatchObject({ correct: 8, stars: 2 });
    }
    expect(lab.director.note).toContain('Đã hết lộ trình 12 bài'); expect(lab.director.note).not.toContain('13');
    expect(Object.values(stars())).toEqual([1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2]);
    expect(Object.values(stars()).reduce((a, b) => a + b)).toBe(18);
    expect(lessonUnlocked(stars(), 13)).toBe(false); expect(() => lab.director.select(13)).toThrow();
    expect(academy(store.open()).director.lesson).toBe(12);
  });
});

describe('C06-08 · Chơi lại không cộng trùng sao và kỷ lục', () => {
  const base = new GuestProfileStore(() => { throw new Error('không lưu'); }).open('default').profile;
  it('buổi kém giữ kỷ lục cũ, buổi tốt lặp sự kiện chỉ cộng 1 sao', () => {
    const store = guests({ ...base, academy: { 6: 1, 7: 2 }, academyBest: { 7: { correct: 8, smashKmh: 170 } } });
    const lab = academy(store.open()), saved = () => store.open().current().profile;
    lab.begin(7); lab.director.leaveAcademy(); lab.director.startAcademy('sample'); lab.director.leaveAcademy(); // Xem mẫu rồi bỏ qua.
    lab.official(7, 6, 150);
    expect(lab.director.snapshot()).toMatchObject({ correct: 6, stars: 1, topSmashKmh: 150 });
    expect(saved()).toMatchObject({ academy: { 6: 1, 7: 2 }, academyBest: { 7: { correct: 8, smashKmh: 170 } } });
    lab.official(7, 10, 180);
    const after = store.data.get(KEY);
    for (let i = 0; i < 2; i++) lab.profiles.recordLesson('default', 7, lab.director);
    expect(store.data.get(KEY)).toBe(after);
    expect(saved()).toMatchObject({ academy: { 6: 1, 7: 3 }, academyBest: { 7: { correct: 10, smashKmh: 180 } } });
  });
  it('hồ sơ cũ chưa có kỷ lục vẫn mở được và không bị hạ', () => {
    const store = guests({ ...base, academy: { 7: 2 } }), lab = academy(store.open());
    expect(store.open().current()).toMatchObject({ persisted: true, profile: { academy: { 7: 2 } } });
    lab.official(7, 6, 150);
    expect(store.open().current().profile).toMatchObject({ academy: { 7: 2 }, academyBest: { 7: { correct: 8, smashKmh: 150 } } });
  });
});

describe('C06-09 · Tập lại đúng lỗi của buổi gần nhất', () => {
  it('hiện hai nguyên nhân kèm gợi ý, cấp lại đúng tình huống, không ghi thêm lượt hay sao', () => {
    const store = guests(), lab = academy(store.open()), { director } = lab;
    director.select(8);
    for (let i = 0; i < 10; i++) {
      const step = lab.begin(8);
      if (i === 3) { // Cầu đi qua bên trái, ngoài tầm vợt.
        lab.shuttle.launch(new Vector3(-2, 1, 2), new Vector3(0, -3, 0), 'far'); lab.events.emit('swingMissed', { owner: 'near' }); lab.events.flush();
        lab.shuttle.inPlay = false; director.stepAcademy();
      } else { lab.hit('lift'); lab.land(step.aim.x, i === 6 ? .3 : step.aim.z); }
    }
    const before = director.snapshot(), saved = store.data.get(KEY);
    expect(before).toMatchObject({ correct: 8, stars: 2, faults: [
      { index: 3, result: { feedback: 'out-of-reach', missSide: 'left' }, advice: expect.stringMatching(/Vị trí: dịch sang trái.*Góc trả:/) },
      { index: 6, result: { feedback: 'net' }, advice: expect.stringMatching(/Vị trí:.*Góc trả: đưa cầu cao qua lưới/) }] });

    expect(lab.begin(8, 'fix')).toEqual(lessonStep(8, 3)); director.stepAcademy();
    expect(director.status.textContent).toContain(before.faults[0].advice);
    lab.perform(true);
    expect(director.snapshot()).toMatchObject({ latest: { success: true }, fixed: [{ success: true }] });
    expect(lab.begin(8, 'fix')).toEqual(lessonStep(8, 6)); lab.hit('lift'); lab.land(0, .3);
    expect(director.snapshot()).toMatchObject({ fixed: [{ success: true }, { success: false, feedback: 'net' }] });
    expect(director.note).toContain('2/2');
    expect(director.snapshot().results).toEqual(before.results); expect(store.data.get(KEY)).toBe(saved);
    expect(() => director.startAcademy('official')).toThrow(); // Bộ 10 lượt cũ vẫn đóng.
  });
});

/** Every lesson script against the real figures, rackets and flight. */
describe('C06 · Kịch bản bài 7–12 chơi được bằng vợt thật', () => {
  let template: Group;
  beforeAll(async () => {
    template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
  });

  async function court(touch = false, seed = 314159) {
    const rng = mulberry32(seed), lab = academy(undefined, touch), { director, events, shuttle, aim } = lab;
    const players = { near: new PlayerController('kai', 'near'), far: new PlayerController('mai', 'far') };
    const figures: Record<Side, SimulationFigure> = { near: await createSimulationFigure(template, players.near, shuttle, events, rng),
      far: await createSimulationFigure(template, players.far, shuttle, events, rng) };
    const flow = new MatchFlow(new MatchRules(21), new RallyReferee(), events), bodies: BodyCapsule[] = [];
    let time = 0, brain!: BotBrain, sense!: BotPerception;
    events.on('shuttleHit', () => sense?.onShuttleHit(shuttle.state, time));
    const tick = (intent: PlayerIntent) => {
      time += dt;
      stepMatchTick(dt, { flow, events, shuttle, bodies, near: { player: players.near, figure: figures.near }, far: { player: players.far, figure: figures.far },
        autopilot: false, controlSide: () => 'near',
        practice: { update() {}, isServing: () => false, resetServe() {}, hasRival: () => director.hasRival },
        buildIntent: () => intent, usesBot: side => side === 'far', constrainServeAim() {},
        bot: (step, side) => director.pace(singlesBotIntent({ flow, shuttle, player: s => players[s], figure: s => figures[s] }, brain, sense, step, side, false)),
        advanceFigure: (pl, f, i, step, server, waiting) => { const bot = pl.side === 'far'; advanceSimulationFigure(pl, f, i,
          { dt: step, time, reactionTime: 0, rallyWinner: null, server, waiting, bot, assist: !bot || Boolean(i.preferredShot), aimHeight: bot ? undefined : 0, shuttle, bodies }); },
        afterPhysics: near => {
          aim.copy(near.aim); lab.learner.copy(players.near.pos); lab.rival.copy(players.far.pos); lab.body.saving = players.near.lungeDive.state !== 'none';
        } });
      director.stepAcademy();
    };
    const start = (kind: 'sample' | 'official') => {
      placeSinglesPlayer(players.near, figures.near, 0, 3); figures.near.swing.reset(); players.near.stamina.reset(); players.far.stamina.reset();
      lab.learner.copy(players.near.pos); shuttle.hold(new Vector3(0, 1, 0)); director.startAcademy(kind);
      if (director.hasRival) {
        placeSinglesPlayer(players.far, figures.far, lab.rival.x, lab.rival.z); figures.far.swing.reset();
        brain = new BotBrain('normal', rng, { rallyAssist: true }); sense = new BotPerception(difficultyParams('normal'), rng, config.bot.rallyAssist.coarseReaction);
      }
    };
    return { ...lab, players, start, tick };
  }
  type Court = Awaited<ReturnType<typeof court>>;

  /** A learner who follows the on-screen hint, `off` metres away from the marked spot. */
  function follow({ director, learner, shuttle, events }: Court, touch: boolean, off: number) {
    let held = -1, current: LessonStep | null = null, answered = false;
    events.on('shuttleHit', e => { if (e.owner === 'far') { answered = true; held = -1; } });
    return (): PlayerIntent => {
      const step = director.step!, i = emptyIntent();
      if (step !== current) { current = step; held = -1; answered = false; }
      const play = answered && step.finish || step, landing = answered ? predictLanding(shuttle.state, config.shuttle)?.pos : undefined;
      const route = step.route?.[director.part];
      const x = route ? route.x : landing ? landing.x - .35 : step.stand.x + off, z = route ? route.z : landing ? landing.z + .45 : step.stand.z;
      const dx = x - learner.x, dz = z - learner.z, far = Math.hypot(dx, dz);
      i.aim.set(play.aim.x, 0, play.aim.z); i.sprint = Boolean(route) && !touch;
      if (far > .05) { i.moveX = dx / far * Math.min(1, far * 4); i.moveY = -dz / far * Math.min(1, far * 4); }
      if (route) return i;
      const button = play.stroke.button;
      i.backHeld = !touch && Boolean(play.stroke.back);
      const ready = button === 'save' ? shuttle.inPlay && shuttle.state.pos.z > 0
        : touch && play.stroke.jump ? shuttle.state.vel.y < 0 && shuttle.state.pos.y < 3.9
        : far <= .2 && shuttle.state.vel.y < 0;
      if (held < 0 && ready) held = 0;
      if (held < 0) return i;
      const down = held === 0, up = held === 24; held++;
      if (button === 'save') i.lungePressed = down;
      else if (button === 'smash') {
        i.jumpPressed = down && Boolean(play.stroke.jump);
        i.smashPressed = touch && play.stroke.jump ? held === 13 : down; // Hai ngón chạm lần lượt, cách 0,1 giây.
      } else if (touch || button === 'power') { i.powerPressed = down; i.powerReleased = up; if (touch && up) i.autoStroke = true; }
      else { i.softPressed = down; i.softReleased = up; }
      return i;
    };
  }

  for (const touch of [false, true]) for (const [lesson, title] of [[7, 'C06-01'], [8, 'C06-02'], [9, 'C06-03'], [10, 'C06-04'], [11, 'C06-05'], [12, 'C06-06']] as const)
    it(`${title} · bài ${lesson} chơi theo gợi ý ${touch ? 'cảm ứng' : 'PC'} ${lesson === 12 ? 'đủ qua bài' : 'đạt đủ 10 lượt'}`, async () => {
      const lab = await court(touch), { director, start, tick, events } = lab, log: string[] = [];
      events.on('shuttleHit', e => { log.push(`${e.owner} ${e.shot}@${e.pos.y.toFixed(2)} bot ${lab.rival.z.toFixed(2)}`); });
      events.on('shuttleLanded', e => { log.push(`→${e.pos.x.toFixed(2)},${e.pos.z.toFixed(2)}`); });
      director.select(lesson);
      for (let i = 0; i < 10; i++) {
        start('official');
        const act = follow(lab, touch, (i % 3 - 1) * .1);
        for (let t = 0; t < 6000 && director.academyActive; t++) tick(act());
        log.push(director.snapshot().results[i]?.feedback + '|\n');
      }
      expect(director.snapshot().correct, log.join(' ')).toBeGreaterThanOrEqual(lesson === 12 ? 8 : 10);
    }, 60_000);

  it('xem mẫu bài 7–12: nhân vật tự làm đúng và không tính lượt', async () => {
    const lab = await court(), { director, start, tick, events } = lab;
    let shots: ShotType[] = [], spot: Vector3 | null = null;
    events.on('shuttleHit', e => { if (e.owner === 'near') shots.push(e.shot); });
    events.on('shuttleLanded', e => { spot = e.pos; });
    for (let lesson = 7; lesson <= 12; lesson++) {
      director.select(lesson);
      for (let i = 0; i < 2; i++) {
        shots = []; spot = null; start('sample');
        let part = 0;
        for (let t = 0; t < 3000 && director.academyActive; t++) { tick(director.demo(emptyIntent())!); part = Math.max(part, director.part); }
        const step = lessonStep(lesson, i), parts = [step, ...step.chain ?? []], name = `bài ${lesson} mẫu ${i}: ${shots}`;
        if (step.route) expect(part, name).toBe(2);
        else {
          expect(shots, name).toHaveLength(step.finish ? 2 : parts.length);
          parts.forEach((p, n) => { if (p.shots) expect(p.shots, name).toContain(shots[n]); });
          expect(landingFault(parts.at(-1)!, spot!), name).toBeNull();
        }
        expect(director.snapshot().results).toHaveLength(0);
      }
    }
  }, 60_000);

  it('C06-06 · bot chỉ có mặt trong bài 12, tập thường vẫn để trống sân bên kia', async () => {
    const { director, start, tick, players } = await court();
    director.select(8); start('official'); const z = players.far.pos.z;
    for (let t = 0; t < 120; t++) tick(emptyIntent());
    expect(director.hasRival).toBe(false); expect(players.far.pos.z).toBe(z);
    director.select(12); start('official'); expect(director.hasRival).toBe(true);
    expect(Math.abs(players.far.pos.z)).toBeGreaterThan(config.academy.frontDepth);
  });

  it('C06-09 · bỏ mặc cầu ngoài tầm báo đúng bên, đứng đúng chỗ mà không vung báo bỏ cầu', async () => {
    const { director, start, tick, learner } = await court();
    director.select(8);
    for (const x of [2.5, -1.5, -.8]) { // Cầu lần lượt tới x ≈ 1, 1,3 và −0,6.
      start('official');
      for (let t = 0; t < 1200 && director.academyActive; t++) {
        const i = emptyIntent(), far = x - learner.x, deep = 3.95 - learner.z;
        i.moveX = Math.max(-1, Math.min(1, far * 4)); i.moveY = -Math.max(-1, Math.min(1, deep * 4)); tick(i);
      }
    }
    expect(director.snapshot().results.map(r => [r.feedback, r.missSide])).toEqual([['out-of-reach', 'left'], ['out-of-reach', 'right'], ['abandoned', null]]);
  });

  it('gợi ý cảm ứng không đòi phím, gợi ý PC nêu phím', () => {
    for (let lesson = 7; lesson <= 12; lesson++) for (let i = 0; i < 10; i++) {
      const root = lessonStep(lesson, i);
      for (const s of [root, ...root.chain ?? [], ...root.finish ? [root.finish] : []]) {
        expect(s.pc).toMatch(/chuột|bấm|W\/A\/S\/D/); expect(s.touch).toMatch(/kéo|chạm/i);
        expect(s.touch).not.toMatch(/chuột|giữ S|bấm|phím|Shift/);
      }
    }
  });
});

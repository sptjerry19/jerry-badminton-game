import modelUrl from '../../public/models/athlete.glb?url&inline';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Scene, Vector3, type Group } from 'three';
import { COURT, serviceBox } from '../../src/court/CourtGeometry';
import { mulberry32 } from '../../src/core/rng';
import { config } from '../../src/game/GameConfig';
import { GameEvents } from '../../src/game/GameEvents';
import { emptyIntent, type PlayerIntent, type ShotType } from '../../src/game/types';
import { MatchFlow } from '../../src/match/MatchFlow';
import { MatchRules } from '../../src/match/MatchRules';
import { RallyReferee } from '../../src/match/RallyReferee';
import { PlayerController } from '../../src/player/PlayerController';
import { GuestProfileSession } from '../../src/profile/GuestProfileSession';
import { GuestProfileStore } from '../../src/profile/GuestProfileStore';
import { ShuttleController, type BodyCapsule } from '../../src/shuttle/ShuttleController';
import { advanceSimulationFigure } from '../../src/simulation/AdvanceFigure';
import { stepMatchTick } from '../../src/simulation/MatchTick';
import { createSimulationFigure, parseSimulationTemplate } from '../../src/simulation/SimulationFigure';
import { AcademySession } from '../../src/training/AcademySession';
import { LessonDirector } from '../../src/training/LessonDirector';
import { SERVE_MID, landingFault, lessonStep, lessonUnlocked, type LessonStep } from '../../src/training/Lessons';
import { MovementLesson } from '../../src/training/MovementLesson';

const CM = .01, W = COURT.singlesHalfWidth;

/** Settle one graded attempt from its contact and landing. */
function grade(step: LessonStep, shot: ShotType, x: number, z: number, contact: { grounded?: boolean; errorMs?: number } = {}) {
  const run = new AcademySession();
  const id = run.begin({ mode: 'official', owner: 'near', goal: step, ticks: 600 });
  run.contact({ attemptId: id, owner: 'near', shot, position: { x: 0, y: 1, z: 3 }, errorMs: contact.errorMs ?? 0, grounded: contact.grounded ?? true, saving: false, speedKmh: 0, rivalDepth: 3 });
  const result = run.landed(id, 'near', { x, y: 0, z });
  expect(run.landed(id, 'near', { x, y: 0, z })).toBeNull(); // A repeated landing is not a second attempt.
  expect(run.snapshot().results).toHaveLength(1);
  return result!;
}
const verdict = (...args: Parameters<typeof grade>) => { const r = grade(...args); return r.success ? 'đạt' : r.feedback; };
/** First script step asking for this stroke. */
function stepOf(lesson: number, technique: string, where: (s: LessonStep) => boolean = () => true) {
  const step = Array.from({ length: 10 }, (_, i) => lessonStep(lesson, i)).find(s => s.technique === technique && where(s));
  if (!step) throw new Error(`Bài ${lesson} không có ${technique}`);
  return step;
}

const guests = () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); },
    key: (i: number) => [...data.keys()][i] ?? null, get length() { return data.size; } };
  return { open: () => new GuestProfileSession(new GuestProfileStore(() => storage)) };
};

/** The real director on the real court events; only the figure and the menus are left out. */
function academy(profiles = guests().open(), touch = false) {
  const events = new GameEvents(), shuttle = new ShuttleController(events), learner = new Vector3(0, 0, 3), aim = new Vector3(0, 0, -3);
  const showAcademy = vi.fn(), prepareServe = vi.fn(), scene = new Scene();
  const director = new LessonDirector({ scene, shuttle, events, learner, aim, usesTouch: () => touch,
    profileId: () => profiles.current().profile.id, receiverBox: () => serviceBox('far', 'right'), setTrainingMode: vi.fn(),
    rival: new Vector3(0, 0, -3), saving: () => false, prepareRival: vi.fn(),
    resetPracticeServe: vi.fn(), prepareServe, stars: () => profiles.current().profile.academy,
    recordLesson: (owner, lesson, run) => Boolean(profiles.recordLesson(owner, lesson, run).warning), showAcademy });
  events.on('shuttleHit', e => director.onHit(e));
  events.on('swingMissed', e => director.onMiss(e, new Vector3(0, 1.5, 2.5)));
  events.on('shuttleLanded', e => { director.onAttemptLanded(e); director.onTutorialLanded(e); });
  director.syncOwner();
  const hit = (shot: ShotType, id?: number) => {
    events.emit('shuttleHit', { owner: 'near', pos: new Vector3(0, 1, 3), speed: 20, shot, grade: 'perfect', errorMs: 0, ...(id ? { academyAttemptId: id } : {}) });
    events.flush();
  };
  const land = (x: number, z: number, id?: number) => {
    events.emit('shuttleLanded', { pos: new Vector3(x, 0, z), lastHitter: 'near', ...(id ? { academyAttemptId: id } : {}) });
    events.flush();
  };
  /** Play a whole official run with this many correct attempts. */
  const official = (lesson: number, correct: number) => {
    director.select(lesson); director.resetOfficial();
    for (let i = 0; i < 10; i++) {
      const step = lessonStep(lesson, i);
      director.startAcademy('official'); hit(step.shots![0]);
      land(i < correct ? step.aim.x : 4, step.aim.z);
    }
  };
  return { director, scene, events, shuttle, learner, aim, profiles, showAcademy, prepareServe, hit, land, official };
}

beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ style: {}, hidden: false, textContent: '', setAttribute() {} }) }); });
afterAll(() => { vi.unstubAllGlobals(); });

describe('C05-01 · Đổi bài giữa lượt chưa kết thúc', () => {
  it('hủy lượt bài 3 đang bay, bài 4 chỉ ghi lượt của mình', () => {
    const { director, hit, land } = academy();
    director.select(3); director.startAcademy('official');
    hit('clear'); land(0, -5.7);
    expect(director.snapshot().results).toHaveLength(1);
    director.startAcademy('official');
    const old = director.snapshot().attemptId!;
    hit('lift');

    director.select(4);
    land(0, -5.7, old);
    expect(director.snapshot()).toMatchObject({ results: [], correct: 0, attemptId: null });
    director.startAcademy('official');
    expect(director.snapshot().attemptId).not.toBe(old);
    hit('drop');
    land(0, -5.7, old); // Late landing of lesson 3, in lesson 3's zone.
    expect(director.snapshot().results).toHaveLength(0);
    land(1.3, -1.8);
    expect(director.snapshot()).toMatchObject({ correct: 1, results: [{ success: true, technique: 'bỏ nhỏ' }] });
    land(1.3, -1.8);
    expect(director.snapshot().results).toHaveLength(1);

    director.select(3);
    expect(director.snapshot()).toMatchObject({ correct: 1, stars: null, results: [{ technique: 'phông' }] });
    director.startAcademy('official');
    hit('lift'); land(1.3, -1.8);
    expect(director.snapshot().results[1]).toMatchObject({ technique: 'nâng', feedback: 'off-target' });
  });

  it('rời lượt bằng Esc hoặc menu cũng bỏ lượt, xem mẫu và làm thử không tính', () => {
    const { director, hit, land } = academy();
    director.select(6);
    director.startAcademy('official'); hit('halfSmash'); director.leaveAcademy(); land(1.3, -4.5);
    director.startAcademy('official'); hit('halfSmash'); director.abandon(); land(1.3, -4.5);
    director.startAcademy('practice'); hit('halfSmash'); land(1.3, -4.5);
    expect(director.snapshot()).toMatchObject({ results: [], latest: { success: true } });
    director.startAcademy('sample'); hit('halfSmash'); land(1.3, -4.5);
    expect(director.snapshot().results).toHaveLength(0);
  });

  it('đổi hồ sơ không mang theo lượt của khách trước', () => {
    const { director, hit, land, profiles } = academy();
    director.select(6); director.startAcademy('official'); hit('halfSmash'); land(1.3, -4.5);
    profiles.create('Khách hai'); director.syncOwner(); director.select(6);
    expect(director.snapshot().results).toHaveLength(0);
  });
});

describe('C05 · Mười lượt, sao và mở bài', () => {
  it.each([[5, 0], [6, 1], [8, 2], [10, 3]])('%i/10 lượt đúng cho %i sao và được lưu', (correct, stars) => {
    const store = guests(), { director, official } = academy(store.open());
    official(2, correct);
    expect(director.snapshot()).toMatchObject({ correct, stars, finished: true, nextUnlocked: stars >= 1 });
    expect(() => director.startAcademy('official')).toThrow();
    const saved = store.open().current().profile.academy; // A new session reads it back from storage.
    expect(saved).toEqual({ 2: stars });
    expect(lessonUnlocked(saved, 3)).toBe(stars >= 1);
    expect(lessonUnlocked(saved, 4)).toBe(false);
  });

  it('kết quả kém hơn không hạ sao cũ, hồ sơ mới chỉ mở bài 1', () => {
    const { official, profiles } = academy();
    expect([1, 2, 3, 4, 5, 6].map(n => lessonUnlocked({}, n))).toEqual([true, false, false, false, false, false]);
    official(5, 9); official(5, 6);
    expect(profiles.current().profile.academy).toEqual({ 5: 2 });
  });

  it('gợi ý khác nhau giữa PC và màn hình cảm ứng, không đòi phím trên điện thoại', () => {
    for (let lesson = 2; lesson <= 6; lesson++) for (let i = 0; i < 10; i++) {
      const { pc, touch } = lessonStep(lesson, i);
      expect(pc).toMatch(/chuột|bấm E/);
      expect(touch).toMatch(/kéo|chạm/);
      expect(touch).not.toMatch(/chuột|giữ S|bấm E|phím/);
    }
    for (const touch of [false, true]) {
      const { director } = academy(undefined, touch);
      director.select(5); director.startAcademy('practice'); director.stepAcademy();
      expect(director.status.textContent).toBe(lessonStep(5, 0)[touch ? 'touch' : 'pc']);
    }
  });

  it('phân biệt sớm, muộn, ngoài tầm và bỏ cầu khi không chạm', () => {
    const outcome = (cork: [number, number, number] | null) => {
      const { director, events, shuttle } = academy();
      director.select(6); director.startAcademy('official');
      if (cork) { shuttle.launch(new Vector3(...cork), new Vector3(0, -3, 0), 'far'); events.emit('swingMissed', { owner: 'near' }); events.flush(); }
      shuttle.held = shuttle.inPlay = false; // The incoming shuttle is dead.
      director.stepAcademy();
      return director.snapshot().results.map(r => r.feedback);
    };
    expect(outcome([0, 2.4, 2.8])).toEqual(['early']);
    expect(outcome([0, .6, 2.8])).toEqual(['late']);
    expect(outcome([2.5, 1, 1])).toEqual(['out-of-reach']);
    expect(outcome(null)).toEqual(['abandoned']);
    expect(grade(lessonStep(6, 0), 'halfSmash', 1.3, -4.5, { errorMs: -40 }).feedback).toBe('early');
    expect(grade(lessonStep(6, 0), 'halfSmash', 1.3, -4.5, { errorMs: 40 }).feedback).toBe('late');
  });
});

describe('C05-02 · Bài 01 · Di chuyển và ngắm', () => {
  const T = 360, stand = { x: .8, z: 3, radius: .57 }, aim = { x: -1.3, z: -4.15, radius: .7 };
  const away = { x: 0, z: 5 }, early = Math.round(.2 / config.physics.fixedDt);
  const play = (arrive: number, aimed = true) => {
    const lesson = new MovementLesson(), id = lesson.begin({ stand, aim, deadlineTicks: T });
    for (let t = 1; t <= T + 1; t++) lesson.step(id, t >= arrive ? stand : away, aimed && t >= arrive ? aim : { x: 1.3, z: -4.15 });
    return lesson.snapshot().results.map(r => r.outcome);
  };
  it('đứng trong vòng và ngắm từ T − 200 ms được tính đúng một lần', () => { expect(play(T - early)).toEqual(['success']); });
  it('đúng vòng nhưng giữ tâm ngoài đích báo ngắm sai vùng', () => { expect(play(T - early, false)).toEqual(['wrong-aim']); });
  it('đến ở T − 1 tick đạt, T + 1 tick trễ', () => {
    expect(play(T - 1)).toEqual(['success']);
    expect(play(T + 1)).toEqual(['late']);
  });
  it('chạy đủ 10 lượt trong Học viện, lưu sao và mở bài 2; làm thử không lưu', () => {
    const { director, learner, aim: point, profiles, showAcademy } = academy();
    const follow = (i: number) => { const s = i % 2 === 0 ? 1 : -1; learner.set(s * .8, 0, 3); point.set(-s * 1.3, 0, -4.15); };
    director.startAcademy('practice'); follow(0);
    for (let t = 0; t < T; t++) director.stepMovement();
    expect(showAcademy).toHaveBeenCalledOnce();
    expect(profiles.current().profile.academy).toEqual({});
    director.startMovement();
    for (let i = 0; i < 10; i++) { follow(i); for (let t = 0; t < T + 60; t++) director.stepMovement(); }
    expect(profiles.current().profile.academy).toEqual({ 1: 3 });
    expect(lessonUnlocked(profiles.current().profile.academy, 2)).toBe(true);
  });
});

describe('C05-03 · Bài 02 · Giao ngắn và dài', () => {
  const short = stepOf(2, 'giao ngắn', s => s.service === 'right'), long = stepOf(2, 'giao dài', s => s.service === 'left');
  it('có 5 lượt ngắn, 5 lượt dài và đổi bên', () => {
    const script = Array.from({ length: 10 }, (_, i) => lessonStep(2, i));
    expect(script.filter(s => s.technique === 'giao ngắn')).toHaveLength(5);
    for (const technique of ['giao ngắn', 'giao dài'])
      expect(new Set(script.filter(s => s.technique === technique).map(s => s.service)).size).toBe(2);
    const { director, prepareServe } = academy();
    director.select(2); director.startAcademy('official');
    expect(prepareServe).toHaveBeenCalledWith('right');
    expect(director.serveCourt).toBe('right');
  });
  it('giao ngắn từ phải và giao dài từ trái đúng ô chéo đạt', () => {
    expect(verdict(short, 'serveShort', -1.3, -2.6)).toBe('đạt');
    expect(verdict(long, 'serveLong', 1.3, -5.8)).toBe('đạt');
  });
  it('đúng độ sâu nhưng rơi ô cùng phía báo sai ô chéo', () => {
    expect(verdict(short, 'serveShort', 1.3, -2.6)).toBe('wrong-box');
    expect(verdict(long, 'serveLong', -1.3, -5.8)).toBe('wrong-box');
  });
  it('trước mốc giữa 1 cm đạt, sau mốc 1 cm sai độ sâu', () => {
    expect(verdict(short, 'serveShort', -1.3, SERVE_MID + CM)).toBe('đạt');
    expect(verdict(short, 'serveShort', -1.3, SERVE_MID - CM)).toBe('wrong-depth');
    expect(verdict(long, 'serveLong', 1.3, SERVE_MID - CM)).toBe('đạt');
    expect(verdict(long, 'serveLong', 1.3, SERVE_MID + CM)).toBe('wrong-depth');
  });
  it('chưa tới vạch giao ngắn, ngoài sân và sai kiểu giao có lý do riêng', () => {
    expect(verdict(short, 'serveShort', -1.3, -1.5)).toBe('wrong-depth');
    expect(verdict(long, 'serveLong', 1.3, -6.9)).toBe('out');
    expect(verdict(short, 'serveLong', -1.3, -2.6)).toBe('wrong-shot');
  });
});

describe('C05-04 · Bài 03 · Phông và nâng', () => {
  const clear = stepOf(3, 'phông'), lift = stepOf(3, 'nâng');
  it('máy bắn luân phiên cầu cao và cầu thấp; phông và nâng về cuối sân đạt', () => {
    expect([0, 1, 2, 3].map(i => lessonStep(3, i).technique)).toEqual(['phông', 'nâng', 'phông', 'nâng']);
    expect(clear.feed!.kind).not.toBe(lift.feed!.kind);
    expect(verdict(clear, 'clear', 0, -5.7)).toBe('đạt');
    expect(verdict(lift, 'lift', 0, -5.7)).toBe('đạt');
  });
  it('tạt cầu thấp vào đúng vùng báo sai kỹ thuật nâng cầu', () => {
    expect(grade(lift, 'drive', 0, -5.7)).toMatchObject({ success: false, feedback: 'wrong-shot', technique: 'nâng' });
  });
  it('trong mép đích 1 cm đạt, ngoài mép 1 cm sai vùng', () => {
    expect(verdict(clear, 'clear', 0, clear.zone.maxZ - CM)).toBe('đạt');
    expect(verdict(clear, 'clear', 0, clear.zone.maxZ + CM)).toBe('off-target');
    expect(verdict(clear, 'clear', 0, -6.8)).toBe('out');
  });
});

describe('C05-05 · Bài 04 · Bỏ nhỏ và gài lưới', () => {
  const drop = stepOf(4, 'bỏ nhỏ'), net = stepOf(4, 'gài lưới');
  it('bỏ nhỏ từ cuối sân và gài lưới từ sát lưới trúng đích', () => {
    expect(drop.feed!.z).toBeGreaterThan(4); expect(net.feed!.z).toBeLessThan(COURT.shortService);
    expect(verdict(drop, 'drop', 1.3, -1.8)).toBe('đạt');
    expect(verdict(net, 'netShot', 1.3, -1.3)).toBe('đạt');
  });
  it('đúng cú nhưng cầu rơi bên mình báo không qua lưới', () => { expect(verdict(drop, 'drop', 1.3, .1)).toBe('net'); });
  it('cách mép đích 1 cm: trong đạt, ngoài sai đích', () => {
    const { minX, minZ } = net.zone;
    expect(verdict(net, 'netShot', 1.3, minZ + CM)).toBe('đạt');
    expect(verdict(net, 'netShot', 1.3, minZ - CM)).toBe('off-target');
    expect(verdict(net, 'netShot', minX + CM, -1.3)).toBe('đạt');
    expect(verdict(net, 'netShot', minX - CM, -1.3)).toBe('off-target');
  });
});

describe('C05-06 · Bài 05 · Tạt và phản tạt', () => {
  const drive = stepOf(5, 'tạt'), counter = stepOf(5, 'phản tạt');
  it('hai lần cấp đối xứng, tạt chéo và phản tạt chéo vào sân đạt', () => {
    expect(counter.feed).toEqual({ ...drive.feed, x: -drive.feed!.x, from: { ...drive.feed!.from, x: -drive.feed!.from.x } });
    expect(verdict(drive, 'drive', -1.4, -4.6)).toBe('đạt');
    expect(verdict(counter, 'drive', 1.4, -4.6)).toBe('đạt');
  });
  it('tạt thẳng khi yêu cầu chéo báo sai hướng', () => {
    expect(verdict(drive, 'drive', 1.4, -4.6)).toBe('wrong-direction');
    expect(verdict(counter, 'drive', -1.4, -4.6)).toBe('wrong-direction');
  });
  it('rơi trên vạch x = 2,59 m đạt, x = 2,70 m bị loại', () => {
    expect(verdict(counter, 'drive', W, -4.6)).toBe('đạt');
    expect(verdict(counter, 'drive', 2.7, -4.6)).toBe('out');
    expect(verdict(drive, 'drive', -W, -4.6)).toBe('đạt');
    expect(verdict(drive, 'drive', -2.7, -4.6)).toBe('out');
  });
});

describe('C05-07 · Bài 06 · Đập đứng', () => {
  const smash = lessonStep(6, 0);
  it('đập khi chân chạm sàn vào nửa phải đạt', () => { expect(verdict(smash, 'halfSmash', 1.3, -4.5)).toBe('đạt'); });
  it('nhảy đập vào đúng nửa phải báo sai loại đập', () => {
    expect(grade(smash, 'jumpSmash', 1.3, -4.5)).toMatchObject({ feedback: 'wrong-shot', technique: 'đập đứng' });
    expect(verdict(smash, 'halfSmash', 1.3, -4.5, { grounded: false })).toBe('wrong-shot');
  });
  it('hai bên đường giữa 1 cm: phải đạt, trái sai nửa sân', () => {
    expect(landingFault(smash, { x: CM, z: -4.5 })).toBeNull();
    expect(verdict(smash, 'halfSmash', CM, -4.5)).toBe('đạt');
    expect(verdict(smash, 'halfSmash', -CM, -4.5)).toBe('wrong-half');
  });
});

/** Scripted feeds against the real figure, racket and flight, so every lesson is actually playable. */
describe('C05 · Kịch bản máy bắn chơi được bằng vợt thật', () => {
  let template: Group;
  beforeAll(async () => {
    template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
  });

  async function court(touch = false) {
    const lab = academy(undefined, touch), { director, events, shuttle, aim } = lab;
    const player = new PlayerController('kai', 'near'), rng = mulberry32(314159);
    const figure = await createSimulationFigure(template, player, shuttle, events, rng);
    const flow = new MatchFlow(new MatchRules(21), new RallyReferee(), events), bodies: BodyCapsule[] = [];
    let time = 0;
    const tick = (intent: PlayerIntent) => {
      const dt = config.physics.fixedDt, serving = director.serveCourt !== null; time += dt;
      stepMatchTick(dt, { flow, events, shuttle, bodies, near: { player, figure }, autopilot: false, controlSide: () => 'near',
        practice: { update() {}, isServing: () => serving, resetServe: () => figure.serve.reset() },
        buildIntent: () => intent, usesBot: () => false, bot: () => emptyIntent(), constrainServeAim() {},
        advanceFigure: (pl, f, i, dt, server, waiting) => advanceSimulationFigure(pl, f, i,
          { dt, time, reactionTime: 0, rallyWinner: null, server, waiting, bot: false, assist: true, aimHeight: 0, shuttle, bodies }),
        afterPhysics: near => { aim.copy(near.aim); lab.learner.copy(player.pos); } });
      director.stepAcademy();
    };
    const start = (kind: 'sample' | 'official') => {
      player.pos.set(0, 0, 3); player.vel.set(0, 0, 0); figure.swing.reset(); figure.serve.reset(); shuttle.hold(new Vector3(0, 1, 0));
      director.startAcademy(kind);
      const service = director.serveCourt; if (service) player.pos.set(service === 'right' ? 1.3 : -1.3, 0, 4.3);
      lab.learner.copy(player.pos);
    };
    return { ...lab, start, tick };
  }
  /** A learner who follows the on-screen hint, `off` metres away from the marked spot. */
  function follow(step: LessonStep, learner: Vector3, shuttle: ShuttleController, touch: boolean, off: number) {
    let held = -1;
    return (): PlayerIntent => {
      const i = emptyIntent(), dx = step.stand.x + off - learner.x, dz = step.stand.z - learner.z, far = Math.hypot(dx, dz);
      i.aim.set(step.aim.x, 0, step.aim.z);
      if (!step.service && far > .05) { i.moveX = dx / far * Math.min(1, far * 4); i.moveY = -dz / far * Math.min(1, far * 4); }
      i.backHeld = !touch && Boolean(step.stroke.back);
      if (held < 0 && (step.service ? shuttle.held : far <= .2 && shuttle.state.vel.y < 0)) held = 0;
      if (held < 0) return i;
      const down = held === 0, up = held === 24; held++;
      if (step.stroke.button === 'smash') i.smashPressed = down;
      else if (touch || step.stroke.button === 'power') { i.powerPressed = down; i.powerReleased = up; if (touch && up) i.autoStroke = true; }
      else { i.softPressed = down; i.softReleased = up; }
      return i;
    };
  }

  for (const touch of [false, true]) for (const [lesson, title] of [[2, 'C05-03'], [3, 'C05-04'], [4, 'C05-05'], [5, 'C05-06'], [6, 'C05-07']] as const)
    it(`${title} · bài ${lesson} chơi theo gợi ý ${touch ? 'cảm ứng' : 'PC'} đạt đủ 10 lượt`, async () => {
      const { director, start, tick, learner, shuttle, events } = await court(touch);
      director.select(lesson);
      const log: string[] = [];
      events.on('shuttleHit', e => { log.push(`${e.shot}@${e.pos.y.toFixed(2)} e${Math.round(e.errorMs)}`); });
      events.on('shuttleLanded', e => { log.push(`→${e.pos.x.toFixed(2)},${e.pos.z.toFixed(2)}`); });
      for (let i = 0; i < 10; i++) {
        const step = lessonStep(lesson, i);
        start('official');
        const act = follow(step, learner, shuttle, touch, (i % 3 - 1) * .1);
        for (let t = 0; t < 2400 && director.academyActive; t++) tick(act());
        log.push(director.snapshot().results[i]?.feedback + '|');
      }
      expect(director.snapshot().correct, log.join(' ')).toBe(10);
    }, 30_000);

  it('xem mẫu: nhân vật tự đánh đúng cú của từng bài và không tính lượt', async () => {
    const { director, start, tick, events } = await court();
    let shot: ShotType | null = null, spot: Vector3 | null = null;
    events.on('shuttleHit', e => { shot = e.shot; });
    events.on('shuttleLanded', e => { spot = e.pos; });
    for (let lesson = 2; lesson <= 6; lesson++) {
      director.select(lesson);
      for (let i = 0; i < 4; i++) {
        shot = spot = null; start('sample');
        for (let t = 0; t < 1200 && director.academyActive; t++) tick(director.demo(emptyIntent())!);
        const step = lessonStep(lesson, i);
        expect(step.shots, `bài ${lesson} mẫu ${i}`).toContain(shot);
        expect(landingFault(step, spot!), `bài ${lesson} mẫu ${i}`).toBeNull();
        expect(director.snapshot().results).toHaveLength(0);
      }
    }
  }, 30_000);
});

describe('Hướng dẫn tân thủ không bị kẹt', () => {
  const dt = config.physics.fixedDt;
  /** Walk the learner through the first three steps, up to the first shuttle to return. */
  function untilReturn(touch = false) {
    const court = academy(undefined, touch), box = serviceBox('far', 'right');
    court.director.setCourtVisible(true); court.director.startAcademy('tutorial'); court.director.stepAcademy();
    court.learner.set(.95, 0, 3); court.director.stepAcademy();
    court.aim.set(-1.3, 0, -4.15); court.director.stepAcademy();
    court.land((box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2);
    return court;
  }
  const shown = (scene: Scene) => scene.children.map(c => c.visible);

  it('cầu chạm người thì bắn lại quả khác', () => {
    const { director, shuttle, events } = untilReturn();
    const bodies = vi.fn(), at = { x: 1.3, z: 2.55 };
    events.on('shuttleBody', bodies);
    const foot = new Vector3(at.x, .3, at.z), head = new Vector3(at.x, 1.4, at.z);
    const body: BodyCapsule = { owner: 'near', a0: foot, a1: foot, b0: head, b1: head, r: .25 };
    let idle = 0;
    for (let t = 0; t < 10; t += dt) {
      shuttle.step(dt, [body]); director.stepAcademy(); events.flush();
      idle = shuttle.inPlay ? 0 : idle + dt;
      expect(idle).toBeLessThan(.5);
    }
    expect(bodies.mock.calls.length).toBeGreaterThan(1);
  });

  it('cầu rơi sàn chỉ bắn lại đúng một lần', () => {
    const { director, shuttle, events } = untilReturn();
    const launch = vi.spyOn(shuttle, 'launch');
    let landed = 0; events.on('shuttleLanded', () => { landed++; });
    for (let t = 0; t < 10 && landed < 2; t += dt) { shuttle.step(dt, []); director.stepAcademy(); events.flush(); }
    director.stepAcademy();
    expect(landed).toBe(2);
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it('tạm dừng rồi tiếp tục vẫn thấy vòng chỉ dẫn', () => {
    const { director, scene, learner } = academy();
    const pause = () => { director.setCourtVisible(false); expect(shown(scene)).not.toContain(true); director.setCourtVisible(true); };
    director.setCourtVisible(true); director.startAcademy('tutorial'); director.stepAcademy();
    const move = shown(scene); expect(move).toContain(true);
    pause(); expect(shown(scene)).toEqual(move);
    learner.set(.95, 0, 3); director.stepAcademy();
    const aim = shown(scene); expect(aim).not.toEqual(move);
    pause(); expect(shown(scene)).toEqual(aim);
    director.reset(); director.select(1); director.startAcademy('sample');
    const sample = shown(scene); expect(sample).toContain(true);
    pause(); expect(shown(scene)).toEqual(sample);
  });

  it('trên điện thoại chỉ đúng nút dùng để ngắm lúc đánh', () => {
    const { director, learner } = academy(undefined, true);
    director.startAcademy('tutorial'); learner.set(.95, 0, 3); director.stepAcademy(); director.stepAcademy();
    expect(director.status.textContent).toContain('nút Đánh');
  });
});

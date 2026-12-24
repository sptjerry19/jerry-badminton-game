import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Scene, Vector3 } from 'three';
import { serviceBox } from '../../src/court/CourtGeometry';
import { GameEvents } from '../../src/game/GameEvents';
import type { Side } from '../../src/game/types';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { AcademySession, AcademyTutorial, type AttemptContact } from '../../src/training/AcademySession';
import { LessonDirector } from '../../src/training/LessonDirector';
import { ALPHA_ATTEMPTS, lessonStep, lessonUnlocked, type Goal } from '../../src/training/Lessons';

const TICKS = 600;
/** The standing smash with its target on the learner's left. */
const LEFT_SMASH: Goal = { ...lessonStep(6, 0), zone: { ...lessonStep(6, 0).zone, minX: -2.59, maxX: 0 } };
const LEFT = { x: -1.3, y: 0, z: -4.5 };
const contact = (attemptId: number, over: Partial<AttemptContact> = {}) => ({ attemptId, owner: 'near' as Side, shot: 'halfSmash' as const,
  position: { x: .3, y: 1.6, z: 2.5 }, errorMs: 0, grounded: true, speedKmh: 90, saving: false, rivalDepth: 3, ...over });
const begin = (run: AcademySession) => run.begin({ mode: 'official', owner: 'near', goal: LEFT_SMASH, ticks: TICKS });
const wait = (run: AcademySession, ticks: number) => { for (let t = 0; t < ticks; t++) run.advance(); };

describe('C04-03 · Một quả chỉ cho một kết quả dù vung nhiều lần', () => {
  it('vung hụt rồi chạm hợp lệ, sự kiện kết thúc lặp, L1 đến muộn và cú của bot không đổi kết quả', () => {
    const run = new AcademySession(), one = begin(run);
    wait(run, 40); run.missed(one, 'near', 'early');
    wait(run, 20); expect(run.contact(contact(one, { errorMs: -12 }))).toBe(true);
    expect(run.contact(contact(one, { shot: 'clear' }))).toBe(false); // Cú vung thứ hai cùng quả.
    expect(run.landed(one, 'near', LEFT)).toMatchObject({ success: true, feedback: 'early' });
    expect(run.landed(one, 'near', LEFT)).toBeNull();
    expect(run.snapshot()).toMatchObject({ correct: 1, results: [{ id: one }] });

    const two = begin(run);
    expect(run.contact(contact(one))).toBe(false); expect(run.landed(one, 'near', LEFT)).toBeNull();
    expect(run.contact(contact(two, { owner: 'far' }))).toBe(false); expect(run.landed(two, 'far', LEFT)).toBeNull();
    wait(run, TICKS * 2);
    const { results, correct } = run.snapshot();
    expect([results.length, correct]).toEqual([2, 1]);
    expect(results[1]).toMatchObject({ id: two, success: false, feedback: 'abandoned', contact: null });
    expect(results[0].contact).toMatchObject({ owner: 'near', shot: 'halfSmash', position: { x: .3, y: 1.6, z: 2.5 }, tick: 60 });
  });
});

describe('C04-04 · Phân biệt sớm, muộn và không tiếp xúc', () => {
  it('−80 ms rồi +80 ms: sớm, muộn, lệch trung bình 80 ms; quả không chạm không thêm mẫu 0 ms', () => {
    const run = new AcademySession(), said: string[] = [];
    for (const errorMs of [-80, 80]) { const id = begin(run); run.contact(contact(id, { errorMs })); said.push(run.landed(id, 'near', LEFT)!.feedback); }
    expect(said).toEqual(['early', 'late']); expect(run.snapshot().meanAbsoluteMs).toBe(80);
    run.missed(begin(run), 'near', 'out-of-reach', 'left'); wait(run, TICKS);
    begin(run); wait(run, TICKS);
    const { results, meanAbsoluteMs } = run.snapshot();
    expect(results.slice(2).map(r => [r.feedback, r.missSide, r.contact])).toEqual([['out-of-reach', 'left', null], ['abandoned', null, null]]);
    expect(meanAbsoluteMs).toBe(80);
  });
});

describe('C04-05 · Kiểm tra mốc sao, mở bài và giới hạn lượt', () => {
  it.each([[0, 0], [5, 0], [6, 1], [7, 1], [8, 2], [9, 2], [10, 3]])('%i/10 lượt đúng được %i sao', (correct, stars) => {
    const run = new AcademySession();
    for (let i = 0; i < ALPHA_ATTEMPTS; i++) {
      expect(run.snapshot().stars).toBeNull();
      const id = begin(run); run.contact(contact(id)); run.landed(id, 'near', i < correct ? LEFT : { ...LEFT, x: 1.3 });
    }
    expect(run.snapshot()).toMatchObject({ correct, stars, finished: true, nextUnlocked: correct >= 6 });
    expect(lessonUnlocked({ 6: stars }, 7)).toBe(correct >= 6);
    expect(() => begin(run)).toThrow(); expect(run.snapshot().results).toHaveLength(ALPHA_ATTEMPTS);
    const free = run.begin({ mode: 'practice', owner: 'near', goal: LEFT_SMASH, ticks: TICKS }); // Vẫn làm thử được, không đổi điểm đã khóa.
    run.contact(contact(free)); expect(run.landed(free, 'near', LEFT)).toMatchObject({ success: true });
    expect(run.snapshot()).toMatchObject({ correct, stars });
  });
});

describe('C04-01, C04-02 · Hướng dẫn, xem mẫu và làm thử', () => {
  beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ style: {}, hidden: false, textContent: '', setAttribute() {} }) }); });
  afterAll(() => { vi.unstubAllGlobals(); });
  function academy() {
    const events = new GameEvents(), shuttle = new ShuttleController(events), learner = new Vector3(0, 0, 3), aim = new Vector3(0, 0, -3), recordLesson = vi.fn(() => false);
    const director = new LessonDirector({ scene: new Scene(), shuttle, events, learner, aim, rival: new Vector3(0, 0, -3), usesTouch: () => false, saving: () => false, prepareRival: vi.fn(),
      profileId: () => 'default', receiverBox: () => serviceBox('far', 'right'), setTrainingMode: vi.fn(), resetPracticeServe: vi.fn(), prepareServe: vi.fn(), stars: () => ({}), recordLesson, showAcademy: vi.fn() });
    events.on('shuttleHit', e => director.onHit(e));
    events.on('shuttleLanded', e => { director.onAttemptLanded(e); director.onTutorialLanded(e); });
    const hit = (shot: 'serveLong' | 'halfSmash' | 'clear') => { events.emit('shuttleHit', { owner: 'near', pos: new Vector3(0, 1, 3), speed: 20, shot, grade: 'perfect', errorMs: 0 }); events.flush(); };
    const land = (x: number, z: number, lastHitter: Side = 'near') => { events.emit('shuttleLanded', { pos: new Vector3(x, 0, z), lastHitter }); events.flush(); };
    const line = () => { director.stepAcademy(); return director.status.textContent; };
    return { director, learner, aim, hit, land, line, recordLesson };
  }
  it('thao tác sai không qua bước nào, thao tác đúng mới qua, xong thì không cấp sao', () => {
    const { director, learner, aim, hit, land, line, recordLesson } = academy();
    director.startAcademy('tutorial'); const move = line();
    learner.set(-.95, 0, 3); aim.set(-1.3, 0, -4.15); expect(line()).toBe(move); // Ngắm đúng nhưng chưa vào vòng.
    learner.set(.95, 0, 3); aim.set(1.3, 0, -4.15); line(); const point = line();
    expect(point).not.toBe(move); expect(line()).toBe(point);
    aim.set(-1.3, 0, -4.15); line(); const serve = line();
    expect(serve).not.toBe(point);
    hit('serveLong'); land(1.3, -4.3); expect(line()).toBe(serve); // Sai ô.
    hit('serveLong'); land(-1.3, -4.3); const back = line();
    expect(back).not.toBe(serve);
    land(1, 2, 'far'); expect(line()).toBe(back); // Bỏ cầu thì được cấp quả khác.
    hit('clear');
    expect(director.academyActive).toBe(false); expect(director.note).toContain('Hướng dẫn hoàn tất');
    expect(director.snapshot().results).toHaveLength(0); expect(recordLesson).not.toHaveBeenCalled();
  });
  it('bỏ qua giữa chừng không đánh dấu hoàn tất', () => {
    const tutorial = new AcademyTutorial(); tutorial.confirm('move'); tutorial.skip();
    expect(tutorial.confirm('aim')).toBe(false); expect([tutorial.step, tutorial.complete]).toEqual([null, false]);
  });
  it('xem mẫu hai lần và làm thử sai không tốn lượt; lượt mới xóa lỗi cũ, bài chính thức bắt đầu từ 0', () => {
    const { director, hit, land, line, recordLesson } = academy(); director.select(6);
    for (let i = 0; i < 2; i++) { director.startAcademy('sample'); while (director.academyActive) line(); }
    expect(director.snapshot()).toMatchObject({ results: [], latest: null });
    director.startAcademy('practice'); hit('clear'); land(1.3, -4.5);
    expect(director.snapshot().latest).toMatchObject({ success: false, feedback: 'wrong-shot' });
    director.startAcademy('practice'); expect(director.snapshot().latest).toBeNull();
    hit('halfSmash'); land(1.3, -4.5); expect(director.snapshot().latest).toMatchObject({ success: true });
    director.resetOfficial(); director.startAcademy('official');
    expect(director.snapshot()).toMatchObject({ results: [], latest: null, stars: null }); expect(recordLesson).not.toHaveBeenCalled();
  });
});

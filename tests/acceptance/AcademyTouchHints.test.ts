import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Box3, Mesh, MeshBasicMaterial, Scene, Vector3 } from 'three';
import { serviceBox } from '../../src/court/CourtGeometry';
import { config } from '../../src/game/GameConfig';
import { GameEvents } from '../../src/game/GameEvents';
import type { ShotType, Side } from '../../src/game/types';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { LessonDirector } from '../../src/training/LessonDirector';
import { lessonStep, type LessonStep } from '../../src/training/Lessons';
import { ZoneMarker } from '../../src/training/TargetZones';

/** Every shuttle, answer and finishing stroke a lesson can ask for. */
const hintsOf = (step: LessonStep): { pc: string; touch: string }[] => [step, ...step.chain ?? [], ...step.finish ? [step.finish] : []];
const script = Array.from({ length: 11 }, (_, i) => i + 2).flatMap(lesson =>
  Array.from({ length: 10 }, (_, i) => hintsOf(lessonStep(lesson, i)).map(hint => ({ lesson, ...hint }))).flat());

/** The real director; the court, the figure and the menus are left out. */
function academy({ touch = true, left = false } = {}) {
  const scene = new Scene(), events = new GameEvents(), shuttle = new ShuttleController(events), learner = new Vector3(0, 0, 3), aim = new Vector3(0, 0, -3);
  const director = new LessonDirector({ scene, shuttle, events, learner, aim, rival: new Vector3(0, 0, -2), usesTouch: () => touch, leftHanded: () => left,
    saving: () => false, prepareRival: vi.fn(), profileId: () => 'default', receiverBox: () => serviceBox('far', 'right'), setTrainingMode: vi.fn(),
    resetPracticeServe: vi.fn(), prepareServe: () => shuttle.hold(new Vector3(0, 1, 4)), stars: () => ({}), recordLesson: () => false, showAcademy: vi.fn() });
  events.on('shuttleHit', e => director.onHit(e));
  events.on('shuttleLanded', e => { director.onAttemptLanded(e); director.onTutorialLanded(e); });
  const hit = (shot: ShotType, owner: Side = 'near') => { events.emit('shuttleHit', { owner, pos: new Vector3(0, 1, 3), speed: 20, shot, grade: 'perfect', errorMs: 0 }); events.flush(); };
  const land = (x: number, z: number) => { events.emit('shuttleLanded', { pos: new Vector3(x, 0, z), lastHitter: 'near' }); events.flush(); };
  const zone = () => scene.getObjectByName('LessonZone')!;
  /** Centre of the lit target on the far court. */
  const lit = () => { scene.updateMatrixWorld(true); const box = new Box3(); zone().traverseVisible(o => { if (o instanceof Mesh) box.union(new Box3().setFromObject(o)); });
    const c = box.getCenter(new Vector3()); return [c.x, c.z].map(v => Math.round(v * 1000) / 1000 + 0); };
  return { director, scene, learner, aim, hit, land, zone, lit, text: () => director.status.textContent ?? '' };
}
/** Read the four tutorial instructions, doing each action right. */
function tutorial(options: Parameters<typeof academy>[0]) {
  const lab = academy(options), { director, learner, aim } = lab, lines: string[] = [], read = () => { director.stepAcademy(); lines.push(lab.text()); };
  director.startAcademy('tutorial'); read();
  learner.set(.95, 0, 3); director.stepAcademy(); read();
  aim.set(-1.3, 0, -4.15); director.stepAcademy(); read();
  lab.hit('serveLong'); lab.land(-1.3, -4.3); read();
  return lines;
}

beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ style: {}, hidden: false, textContent: '', setAttribute() {} }) }); });
afterAll(() => { vi.unstubAllGlobals(); });

describe('C04-01 · Hướng dẫn gọi đúng nút của từng thiết bị', () => {
  it('trên điện thoại: kéo cần, vuốt để ngắm, chạm nút; không đòi phím hay chuột', () => {
    const [move, aim, serve, back] = tutorial({ touch: true });
    expect(move).toMatch(/cần di chuyển/);
    expect(aim).toMatch(/Vuốt nửa phải màn hình/);
    expect(serve).toMatch(/Vuốt nửa phải màn hình.*chạm Giao cầu/);
    expect(back).toMatch(/nút Đánh/);
    for (const line of [move, aim, serve, back]) expect(line).not.toMatch(/chuột|phím|bấm|W\/A|vùng ngắm/i);
  });
  it('trên PC: phím và chuột, không nhắc nút cảm ứng', () => {
    const lines = tutorial({ touch: false });
    expect(lines[0]).toContain('W/A/S/D');
    for (const line of lines.slice(1)) expect(line).toMatch(/chuột/);
    for (const line of lines) expect(line).not.toMatch(/vuốt|chạm|cần di chuyển/i);
  });
  it('bố trí tay trái: vùng vuốt đổi sang nửa trái, hướng trên sân giữ nguyên', () => {
    expect(tutorial({ left: true })[1]).toMatch(/Vuốt nửa trái màn hình/);
    const { director, text } = academy({ left: true });
    director.select(2); director.startAcademy('practice'); director.stepAcademy();
    expect(text()).toMatch(/vuốt nửa trái màn hình/);
    director.select(6); director.startAcademy('practice'); director.stepAcademy();
    expect(text()).toBe(lessonStep(6, 0).touch); // Nửa phải của sân, không phải của màn hình.
  });
});

describe('C05, C06 · Gợi ý khớp cách điều khiển cảm ứng hiện tại', () => {
  it('bài 1 ngắm bằng vuốt, không bắt giữ nút Đánh', () => {
    const { director, text } = academy(); director.startMovement(true); director.stepMovement();
    expect(text()).toMatch(/cần di chuyển.*vuốt nửa phải màn hình/); expect(text()).not.toContain('nút Đánh');
  });
  it('không còn nhắc vùng ngắm cũ, cần trái hay chạy nhanh', () => {
    for (const { touch } of script) expect(touch).not.toMatch(/vùng ngắm|cần trái|chạy|Shift/i);
  });
  it('kéo nút dời tâm từ chỗ đang đứng, nên gợi ý nói đích phải tới', () => {
    for (const { lesson, touch } of script.filter(h => /kéo nút Đánh (lên|xuống)/.test(h.touch))) expect(touch, `bài ${lesson}`).toMatch(/vòng ngắm.*(vùng sáng|vòng xanh)|trả sâu/);
    for (const { lesson, touch } of script.filter(h => /đập/i.test(h.touch) && !/Nhảy đập|Đỡ/.test(h.touch))) expect(touch, `bài ${lesson}`).toMatch(/kéo nút Đập/);
  });
  it('nhảy đập: PC bấm khi cầu bắt đầu rơi, cảm ứng nhảy khi cầu rơi nửa đường', () => {
    // Nút Nhảy bật lên ngay: chạm lúc cầu vừa rơi thì đáp đất trước cầu, đợi cầu gần tới đầu thì cầu vào lưới.
    const { pc, touch } = lessonStep(7, 0);
    expect(pc).toMatch(/Space cùng E khi cầu bắt đầu rơi/); expect(touch).toMatch(/nửa đường/); expect(touch).not.toMatch(/bắt đầu rơi|gần tới đầu/);
  });
});

describe('C06 · Vùng đích nhìn rõ từ cuối sân', () => {
  it('bài 12 chỉ chỗ bỏ nhỏ trước, bot trả xong mới sáng vùng cuối sân', () => {
    const { director, hit, zone, lit } = academy();
    director.select(12); director.startAcademy('practice');
    const step = lessonStep(12, 0), { zone: rear } = step;
    expect(zone().visible).toBe(true); expect(lit()).toEqual([step.aim.x, step.aim.z]);
    hit('drop'); hit('lift', 'far');
    expect(lit()).toEqual([(rear.minX + rear.maxX) / 2, (rear.minZ + rear.maxZ) / 2]);
  });
  it('vòng ngắm của tân thủ và bài 1 dùng cùng dấu sáng, tạm dừng rồi chơi tiếp vẫn còn', () => {
    const { director, learner, zone, lit, scene } = academy(), pause = () => { director.setCourtVisible(false); expect(zone().visible).toBe(false); director.setCourtVisible(true); };
    const stand = () => scene.children.some(o => o.visible && o !== zone() && o.position.z > 0);
    director.startAcademy('tutorial'); director.stepAcademy(); expect([stand(), zone().visible]).toEqual([true, false]);
    pause(); expect([stand(), zone().visible]).toEqual([true, false]);
    learner.set(.95, 0, 3); director.stepAcademy(); expect(lit()).toEqual([-1.3, -4.15]);
    pause(); expect(stand()).toBe(false); expect(zone().visible).toBe(true); expect(lit()).toEqual([-1.3, -4.15]);
    director.reset(); director.startMovement(true); expect(lit()).toEqual([-1.3, -4.15]);
    pause(); expect([stand(), zone().visible]).toEqual([true, true]);
    director.reset(); director.setCourtVisible(true); expect([stand(), zone().visible]).toEqual([false, false]);
  });
  it('khung, cột góc và nền phủ đúng vùng chấm, không che cầu và người', () => {
    const scene = new Scene(), marker = new ZoneMarker(scene), box = lessonStep(3, 0).zone;
    marker.show(box); scene.updateMatrixWorld(true);
    const size = new Box3(), half = config.academy.zone.postWidth / 2;
    scene.getObjectByName('LessonZone')!.traverseVisible(o => { if (o instanceof Mesh) size.union(new Box3().setFromObject(o)); });
    expect(size.min.x).toBeCloseTo(box.minX - half, 5); expect(size.max.x).toBeCloseTo(box.maxX + half, 5);
    expect(size.min.z).toBeCloseTo(box.minZ - half, 5); expect(size.max.z).toBeCloseTo(box.maxZ + half, 5);
    expect(size.max.y).toBeCloseTo(config.academy.zone.postHeight, 5);
    scene.traverse(o => { if (o instanceof Mesh) { const m = o.material as MeshBasicMaterial; expect(m.depthTest).toBe(true); expect(m.depthWrite).toBe(false); } });
    marker.show({ x: 1, z: -3, radius: .7 }); scene.updateMatrixWorld(true);
    const round = new Box3(); scene.getObjectByName('LessonZone')!.traverseVisible(o => { if (o instanceof Mesh) round.union(new Box3().setFromObject(o)); });
    expect(round.min.x).toBeCloseTo(.3 - half, 2); expect(round.max.z).toBeCloseTo(-2.3 + half, 2);
    marker.show(null); expect(scene.getObjectByName('LessonZone')!.visible).toBe(false);
  });
});

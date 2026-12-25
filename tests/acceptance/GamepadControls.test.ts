import { afterEach, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { GamepadInput, type PadButton } from '../../src/core/GamepadInput';
import { shiftCourtAim } from '../../src/camera/AimRing';
import { COURT } from '../../src/court/CourtGeometry';
import { padCommand } from '../../src/game/padCommands';
import { config } from '../../src/game/GameConfig';
import { emptyIntent, type PlayerIntent } from '../../src/game/types';
import { feedIntent } from '../../src/online/seatView';
import { lessonStep, type LessonStep } from '../../src/training/Lessons';
import { padLabels, padText } from '../../src/ui/padLabels';
import { pickNext, type Box } from '../../src/ui/PadNavigator';
import { timingPrompt } from '../../src/ui/HUD';
import { fakePad, PAD_IDS } from './padFixture';

const camera = { ...config.camera };
afterEach(() => { Object.assign(config.camera, camera); });

/** A controller plugged in and seen once, so nothing in it is new. */
function plugged(id?: string) {
  const pad = fakePad(id), input = new GamepadInput(); input.poll([pad.snapshot]); intent(input);
  return { pad, input, tick(): PlayerIntent { input.poll([pad.snapshot]); return intent(input); } };
}
function intent(input: GamepadInput): PlayerIntent { const i = emptyIntent(); input.apply(i); return i; }

describe('C08-01 · cần và nút cho đúng lệnh', () => {
  it('cần trái: vùng chết, nửa hành trình, hết hành trình và chéo góc', () => {
    const { pad, tick } = plugged(), { deadZone, outerZone } = config.gamepad;
    pad.left(deadZone * .9, 0); expect(tick()).toMatchObject({ moveX: 0, moveY: 0 });
    pad.left((deadZone + outerZone) / 2, 0); expect(tick().moveX).toBeCloseTo(.5, 5);
    pad.left(1, 0); expect(tick().moveX).toBeCloseTo(1, 5);
    // The stick reads down as positive; forward is positive for the player.
    pad.left(0, -1); expect(tick().moveY).toBeCloseTo(1, 5);
    pad.left(1, 1); const corner = tick(); expect(Math.hypot(corner.moveX, corner.moveY)).toBeCloseTo(1, 5);
  });
  it.each([['rt', 'powerPressed', 'powerHeld', 'powerReleased'], ['lt', 'softPressed', 'softHeld', 'softReleased']] as const)(
    '%s bấm, giữ và nhả như nút chuột, mỗi cạnh một lần', (button, pressed, held, released) => {
      const { pad, tick } = plugged();
      pad.press(button); expect(tick()).toMatchObject({ [pressed]: true, [held]: true, [released]: false });
      expect(tick()).toMatchObject({ [pressed]: false, [held]: true, [released]: false });
      pad.release(button); expect(tick()).toMatchObject({ [pressed]: false, [held]: false, [released]: true });
      expect(tick()).toMatchObject({ [released]: false });
    });
  it('cò rung quanh ngưỡng không thành nhiều cú đánh', () => {
    const { pad, tick } = plugged(), { triggerPress, triggerRelease } = config.gamepad, middle = (triggerPress + triggerRelease) / 2;
    pad.press('rt', middle); expect(tick().powerPressed).toBe(false);
    pad.press('rt', triggerPress + .01); expect(tick().powerPressed).toBe(true);
    pad.press('rt', middle); expect(tick()).toMatchObject({ powerHeld: true, powerReleased: false });
    pad.press('rt', triggerRelease - .01); expect(tick().powerReleased).toBe(true);
  });
  it.each([['x', 'smashPressed'], ['a', 'jumpPressed'], ['b', 'lungePressed']] as const)('%s cho một lệnh %s', (button, name) => {
    const { pad, tick } = plugged();
    pad.press(button); expect(tick()[name]).toBe(true); expect(tick()[name]).toBe(false);
  });
  it('LB hoặc nhấn cần trái để chạy nhanh khi giữ', () => {
    const { pad, tick } = plugged();
    for (const b of ['lb', 'l3'] as const) { pad.press(b); expect(tick().sprint).toBe(true); expect(tick().sprint).toBe(true); pad.release(b); expect(tick().sprint).toBe(false); }
  });
  it('kéo cần trái xuống là giữ S khi đánh', () => {
    const { pad, tick } = plugged();
    pad.press('rt'); tick(); pad.left(0, .8).release('rt');
    expect(tick()).toMatchObject({ backHeld: true, powerReleased: true });
    pad.left(.8, 0); expect(tick().backHeld).toBe(false);
  });
  it('bấm rồi nhả giữa hai nhịp mô phỏng vẫn đủ một lần bấm và một lần nhả', () => {
    const { pad, input } = plugged();
    pad.press('rt'); input.poll([pad.snapshot]); pad.release('rt'); input.poll([pad.snapshot]);
    expect(intent(input)).toMatchObject({ powerPressed: true, powerHeld: false, powerReleased: true });
  });
  it('không xóa lệnh của bàn phím và chuột đang dùng cùng lúc', () => {
    const { input } = plugged(), i = Object.assign(emptyIntent(), { moveX: -1, powerHeld: true, jumpPressed: true });
    input.apply(i); expect(i).toMatchObject({ moveX: -1, powerHeld: true, jumpPressed: true });
  });

  const swept = (fps: number, seconds = .3) => {
    const { pad, input } = plugged(), aim = new Vector3(0, 0, -3); pad.right(.7, -.5); input.poll([pad.snapshot]);
    for (let n = 0; n < Math.round(seconds * fps); n++) { const d = input.aimShift(1 / fps); shiftCourtAim(aim, d.x, d.z, config.camera.invertY); }
    return aim;
  };
  it('cần phải đi cùng quãng đường ở 30, 60 và 144 FPS', () => {
    const [a, b, c] = [30, 60, 144].map(fps => swept(fps));
    expect(a!.x).toBeGreaterThan(.3); expect(a!.z).toBeLessThan(-3.2);
    for (const other of [b!, c!]) { expect(other.x).toBeCloseTo(a!.x, 1); expect(other.z).toBeCloseTo(a!.z, 1); }
  });
  it('độ nhạy cao ngắm nhanh hơn, đảo trục dọc đổi chiều, không ra khỏi sân đối thủ', () => {
    const base = swept(60);
    config.camera.sensitivity = camera.sensitivity * 1.5; expect(swept(60).x).toBeCloseTo(base.x * 1.5, 5);
    config.camera.sensitivity = camera.sensitivity; config.camera.invertY = true; expect(swept(60).z).toBeGreaterThan(-3);
    config.camera.invertY = false; const far = swept(60, 10);
    expect([far.x, far.z]).toEqual([COURT.singlesHalfWidth, -COURT.halfLength]);
  });
  it('ngắm được từ góc này sang góc kia trong một pha cầu', () => {
    const { pad, input } = plugged(); pad.right(1, 0); input.poll([pad.snapshot]);
    expect(input.aimShift(1).x).toBeGreaterThan(2 * COURT.singlesHalfWidth);
  });
});

describe('C08-02 · ngắt giữa chừng', () => {
  it('rút ra: hủy tích lực, không tự đánh; cắm lại khi còn giữ RT cũng không đánh', () => {
    const { pad, input } = plugged();
    pad.left(1, 0).press('rt').press('lb'); input.poll([pad.snapshot]); intent(input);
    expect(input.poll([null])).toMatchObject({ lost: true });
    expect(intent(input)).toMatchObject({ cancel: true, moveX: 0, sprint: false, powerHeld: false, powerReleased: false });
    expect(input.poll([null]).lost).toBe(false);
    input.poll([pad.snapshot]); expect(intent(input)).toMatchObject({ powerPressed: false, powerHeld: false });
    pad.release('rt'); input.poll([pad.snapshot]); expect(intent(input).powerReleased).toBe(false);
    pad.press('rt'); input.poll([pad.snapshot]); expect(intent(input).powerPressed).toBe(true);
  });
  it.each<PadButton>(['a', 'start', 'rt'])('%s còn giữ từ menu không thành lệnh trên sân cho tới khi nhả', button => {
    const { pad, input } = plugged();
    pad.press(button); expect(input.poll([pad.snapshot]).pressed).toEqual([button]);
    input.clear(); intent(input);
    expect(input.poll([pad.snapshot]).pressed).toEqual([]);
    expect(intent(input)).toMatchObject({ jumpPressed: false, powerPressed: false, powerHeld: false });
    pad.release(button); input.poll([pad.snapshot]); expect(intent(input).powerReleased).toBe(false);
    pad.press(button); expect(input.poll([pad.snapshot]).pressed).toEqual([button]);
  });
  it('xóa lệnh báo hủy đúng một lần', () => {
    const { input } = plugged(); input.clear();
    expect(intent(input).cancel).toBe(true); expect(intent(input).cancel).toBe(false);
  });
});

describe('C08-05 · chọn đúng tay cầm', () => {
  it('cần lệch nhẹ hoặc tay cầm để yên không tính là đang dùng', () => {
    const { pad, input } = plugged(); pad.left(.12, -.1).right(.15, 0);
    expect(input.poll([pad.snapshot]).used).toBe(false);
    expect(input.aimShift(1)).toEqual({ x: 0, z: 0 });
    pad.left(.9, 0); expect(input.poll([pad.snapshot]).used).toBe(true);
  });
  it('hai tay cầm: theo tay cầm vừa bấm', () => {
    const first = fakePad(PAD_IDS.xbox, 0), second = fakePad(PAD_IDS.playstation, 1), input = new GamepadInput();
    input.poll([first.snapshot, second.snapshot]); expect(input.family).toBe('xbox');
    second.press('a'); expect(input.poll([first.snapshot, second.snapshot]).pressed).toEqual(['a']);
    expect(input.family).toBe('playstation'); expect(intent(input).jumpPressed).toBe(true);
  });
  it('thiết bị không theo sơ đồ standard bị bỏ qua và được báo lại', () => {
    const wheel = fakePad('Racing Wheel', 0, '').press('a'), input = new GamepadInput();
    expect(input.poll([wheel.snapshot])).toMatchObject({ used: false, pressed: [], unsupported: true });
    expect(input.poll([wheel.snapshot]).unsupported).toBe(false);
  });
  it.each([['xbox', 'A', 'RT'], ['playstation', '✕', 'R2'], ['nintendo', 'B', 'ZR']] as const)('nhãn nút kiểu %s', (family, a, rt) => {
    expect(plugged(PAD_IDS[family]).input.family).toBe(family);
    expect(padLabels[family]).toMatchObject({ a, rt });
  });
});

describe('C08-04 · tìm nút kế tiếp trong menu', () => {
  const box = (left: number, top: number, width = 100, height = 40): Box => ({ left, top, right: left + width, bottom: top + height });
  it('ưu tiên nút thẳng hàng hơn nút lệch hàng ở gần', () => {
    const boxes = [box(0, 0), box(0, 200), box(130, 60)];
    expect(pickNext(boxes[0]!, boxes, 'down')).toBe(1); expect(pickNext(boxes[0]!, boxes, 'right')).toBe(2);
  });
  it('không có gì ở hướng đó thì đứng yên', () => { const boxes = [box(0, 0), box(0, 50)]; expect(pickNext(boxes[0]!, boxes, 'up')).toBe(-1); expect(pickNext(boxes[0]!, boxes, 'left')).toBe(-1); });
  it('đi hết lưới 3×3 và quay lại được chỗ cũ', () => {
    const grid = Array.from({ length: 9 }, (_, i) => box(i % 3 * 120, Math.floor(i / 3) * 60));
    expect(pickNext(grid[4]!, grid, 'left')).toBe(3); expect(pickNext(grid[4]!, grid, 'right')).toBe(5);
    expect(pickNext(grid[4]!, grid, 'up')).toBe(1); expect(pickNext(grid[4]!, grid, 'down')).toBe(7);
  });
});

describe('C08-06 · lệnh ngoài cú đánh', () => {
  const at = { training: false, doubles: false, online: false, mode: 'smash' as const };
  it('tập luyện: đổi bài vòng quanh, bắn cầu, tự bắn, đặt lại', () => {
    const drill = { ...at, training: true };
    expect(padCommand('up', drill)).toBe('KeyT'); expect(padCommand('down', drill)).toBe('KeyB'); expect(padCommand('select', drill)).toBe('KeyR');
    expect(padCommand('right', drill)).toBe('Digit2'); expect(padCommand('left', drill)).toBe('Digit5');
    expect(padCommand('right', { ...drill, mode: 'free' })).toBe('Digit1');
  });
  it('đánh đôi: ba lời gọi; online: câu nhắn không trùng phím với lời gọi', () => {
    const doubles = { ...at, doubles: true };
    expect((['up', 'left', 'right'] as const).map(b => padCommand(b, doubles))).toEqual(['Digit1', 'Digit2', 'Digit3']);
    expect(padCommand('down', doubles)).toBeNull(); expect(padCommand('down', { ...doubles, online: true })).toBe('Digit4');
    expect((['up', 'right', 'down', 'left'] as const).map(b => padCommand(b, { ...at, online: true }))).toEqual(['Digit1', 'Digit2', 'Digit3', 'Digit4']);
  });
  it('trận đơn với bot: D-pad không gửi gì', () => { for (const b of ['up', 'down', 'left', 'right', 'select'] as const) expect(padCommand(b, at)).toBeNull(); });

  const hintsOf = (step: LessonStep): string[] => [step, ...step.chain ?? [], ...step.finish ? [step.finish] : []].map(s => s.pc);
  const director = ['Dùng W/A/S/D để vào vòng vàng.', 'Rê chuột để đưa dấu ngắm vào vòng xanh.', 'Rê chuột ngắm ô giao chéo sân rồi bấm chuột trái.',
    'Đón cầu rồi bấm chuột phải hoặc trái.', 'Dùng W/A/S/D vào vòng vàng, rê chuột ngắm vòng xanh'];
  const timing = [timingPrompt(0, 'soft'), timingPrompt(0, 'power'), timingPrompt(0, 'leftClick'), timingPrompt(0, 'rightRelease'), timingPrompt(0, 'smash')];
  const hints = [...new Set([...director, ...timing, ...Array.from({ length: 11 }, (_, i) => Array.from({ length: 10 }, (_, n) => hintsOf(lessonStep(i + 2, n))).flat()).flat()])];
  it.each(['xbox', 'playstation', 'nintendo'] as const)('mọi gợi ý gọi đúng nút của %s, không nhắc phím hay chuột', family => {
    const l = padLabels[family]; expect(hints.length).toBeGreaterThan(15);
    for (const hint of hints) expect(padText(hint, l), hint).not.toMatch(/chuột|phím|W\/A|bấm E|giữ S/i);
    expect(padText('Phông cầu cao: ngắm cuối sân, giữ S khi nhả chuột trái.', l)).toBe(`Phông cầu cao: ngắm cuối sân, kéo cần trái xuống khi nhả ${l.rt}.`);
    expect(padText('Đón cầu rồi bấm chuột phải hoặc trái.', l)).toBe(`Đón cầu rồi bấm ${l.lt} hoặc ${l.rt}.`);
    expect(padText('Bấm E để đập', l)).toBe(`Bấm ${l.x} để đập`);
  });
  it('trận online nhận đủ di chuyển, nút giữ và cú đánh', () => {
    const { pad, tick } = plugged(), sent: unknown[] = [], edges: string[] = [];
    pad.left(.6, -.6).press('rt'); const i = tick(); feedIntent({ set: v => { sent.push(v); }, press: name => { edges.push(name); } }, i);
    expect(sent[0]).toMatchObject({ moveX: i.moveX, moveY: i.moveY }); expect((sent[0] as { buttons: number }).buttons).toBeGreaterThan(0);
    expect(edges).toEqual(['powerPressed']);
  });
});

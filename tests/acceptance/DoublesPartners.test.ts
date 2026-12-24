import { describe, expect, it } from 'vitest';
import { TouchInput, type TouchFrame } from '../../src/core/TouchInput';
import { COURT } from '../../src/court/CourtGeometry';
import { withPartners } from '../../src/game/DoublesLineup';

describe('E03-01 · Chọn đồng đội và đối thủ thứ hai', () => {
  const picks = { near: 'kai', far: 'mai' } as const, auto = withPartners(picks).partners!;
  it('E03-01 không chọn thì vẫn lấy như trước', () => {
    expect(auto).toEqual({ near: 'jerry', far: 'bona' });
    expect(withPartners({ ...picks, partners: {} }).partners).toEqual(auto);
  });
  it('E03-01 giữ đúng người đã chọn, được trùng nhau', () => {
    expect(withPartners({ ...picks, partners: { near: 'mai', far: 'mai' } })).toEqual({ ...picks, partners: { near: 'mai', far: 'mai' } });
    expect(withPartners({ ...picks, partners: { near: 'kai' } }).partners).toEqual({ near: 'kai', far: 'jerry' });
  });
  it('E03-01 chỗ còn tự động lấy nhân vật chưa ai dùng', () => {
    expect(withPartners({ ...picks, partners: { near: 'bona' } }).partners).toEqual({ near: 'bona', far: 'jerry' });
    expect(withPartners({ ...picks, partners: { far: 'jerry' } }).partners).toEqual({ near: 'bona', far: 'jerry' });
  });
});

describe('Ngắm cảm ứng theo bề rộng sân đôi', () => {
  const frame: TouchFrame = { phase: 'rally', session: 0, side: 'near', facingYaw: 0, courtAim: { x: 0, z: -3 } };
  const farRight = (role: 'aim' | 'hit' | 'smash', extra: Partial<TouchFrame>) => {
    const touch = new TouchInput(); touch.sync({ ...frame, ...extra });
    touch.pointerDown(1, role, 100, 100); touch.pointerMove(1, 900, 100);
    return touch.sampleIntent().aim.x;
  };
  it.each(['aim', 'hit', 'smash'] as const)('%s: đánh đôi ngắm tới biên đôi, đánh đơn dừng ở biên đơn', role => {
    expect(farRight(role, {})).toBeCloseTo(COURT.singlesHalfWidth);
    expect(farRight(role, { halfWidth: COURT.doublesHalfWidth })).toBeCloseTo(COURT.doublesHalfWidth);
    expect(farRight(role, { halfWidth: COURT.doublesHalfWidth, side: 'far', courtAim: { x: 0, z: 3 } })).toBeCloseTo(-COURT.doublesHalfWidth);
  });
  it('về đánh đơn thì trả lại biên đơn', () => {
    const touch = new TouchInput();
    touch.sync({ ...frame, halfWidth: COURT.doublesHalfWidth }); touch.sync({ ...frame, session: 1 });
    touch.pointerDown(1, 'aim', 100, 100); touch.pointerMove(1, 900, 100);
    expect(touch.sampleIntent().aim.x).toBeCloseTo(COURT.singlesHalfWidth);
  });
});

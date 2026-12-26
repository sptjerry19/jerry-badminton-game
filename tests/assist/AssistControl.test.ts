import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { AssistControl, orderLabel, type AssistOrder } from '../../src/assist/AssistControl';
import type { TouchPhase } from '../../src/core/TouchInput';
import { COURT } from '../../src/court/CourtGeometry';
import { config } from '../../src/game/GameConfig';
import { GameEvents } from '../../src/game/GameEvents';
import { emptyIntent, other, type PlayerIntent, type Side } from '../../src/game/types';
import { PlayerController } from '../../src/player/PlayerController';
import { serveKindForAim } from '../../src/shots/ServeSystem';
import { ShuttleController } from '../../src/shuttle/ShuttleController';

const DT = config.physics.fixedDt, a = config.assist, SIDES = ['near', 'far'] as const;
const ticks = (seconds: number) => Math.round(seconds / DT);

/** One assisted player whose buttons are fed by hand. Court points are given as that player sees them. */
class Desk {
  readonly m: 1 | -1;
  readonly player: PlayerController;
  readonly shuttle = new ShuttleController(new GameEvents());
  readonly control = new AssistControl();
  phase: TouchPhase = 'rally';
  racketReady = true;
  aimX = 0;
  constructor(readonly side: Side) {
    this.m = side === 'near' ? 1 : -1;
    this.player = new PlayerController(side === 'near' ? 'kai' : 'mai', side);
    this.player.pos.set(0, 0, 3 * this.m);
  }
  incoming(): this {
    this.shuttle.launch(new Vector3(0, 2, -4 * this.m), new Vector3(0, 9, 9 * this.m), other(this.side));
    return this;
  }
  tick(buttons: Partial<PlayerIntent> = {}): { i: PlayerIntent; order: AssistOrder | null } {
    const i = { ...emptyIntent(), aim: new Vector3(this.aimX * this.m, 0, -3 * this.m), ...buttons };
    const order = this.control.apply(DT, this, i);
    return { i, order };
  }
  /** Presses sent to the racket over some time without touching anything. */
  sent(seconds: number): number { let n = 0; for (let t = 0; t < ticks(seconds); t++) if (this.tick().i.softPressed) n++; return n; }
}
const stroke = { powerPressed: true, powerHeld: true }, soft = { softPressed: true, softHeld: true };

describe.each(SIDES)('AssistControl · %s', side => {
  it.each([
    ['clear', 'right', stroke, 1], ['clear', 'left', stroke, -1], ['drop', 'right', soft, 1], ['drop', 'left', soft, -1],
  ] as const)('C09-02 · %s %s cho đúng đích', (kind, dir, buttons, sign) => {
    const d = new Desk(side).incoming(); d.aimX = sign * .7;
    const { i, order } = d.tick(buttons);
    expect(order).toEqual({ stroke: kind, side: dir });
    expect([i.softPressed, i.softReleased, i.autoStroke, i.powerPressed]).toEqual([true, true, true, false]);
    expect(i.aim.x * d.m).toBeCloseTo(sign * a.aimX); expect(i.aim.z * d.m).toBeCloseTo(-(kind === 'drop' ? a.dropZ : a.clearZ));
  });

  it('C09-02 · lệnh từ vuốt cho cùng kết quả với chuột', () => {
    const d = new Desk(side).incoming();
    d.control.order({ stroke: 'clear', side: 'left' });
    const { i, order } = d.tick();
    expect(order).toEqual({ stroke: 'clear', side: 'left' });
    expect(i.softPressed).toBe(true); expect(i.aim.x * d.m).toBeCloseTo(-a.aimX);
  });

  it('C09-02 · bấm mọi phím khác không ra lệnh và không lái nhân vật', () => {
    const d = new Desk(side);
    const { i, order } = d.tick({ moveX: 1, moveY: 1, sprint: true, jumpPressed: true, lungePressed: true, smashPressed: true, backHeld: true,
      powerHeld: true, powerReleased: true, softHeld: true, softReleased: true, preferredShot: 'clear' });
    expect(order).toBeNull();
    expect(Math.hypot(i.moveX, i.moveY)).toBeCloseTo(0);
    for (const k of ['sprint', 'jumpPressed', 'lungePressed', 'backHeld', 'powerHeld', 'powerPressed', 'powerReleased', 'softHeld', 'softPressed', 'softReleased'] as const) expect(i[k], k).toBe(false);
    expect([i.smashPressed, i.autoStroke, i.preferredShot].every(v => !v)).toBe(true);
  });

  it('hướng chạy ghi đúng theo hệ của facingYaw', () => {
    const d = new Desk(side); d.player.pos.set(2 * d.m, 0, 6 * d.m);
    const { i } = d.tick();
    expect(i.facingYaw).toBeCloseTo(side === 'near' ? 0 : Math.PI);
    expect(i.moveX).toBeLessThan(0); expect(i.moveY).toBeGreaterThan(0);
  });

  it('C09-02 · không ra lệnh thì cả đường cầu không vung', () => { expect(new Desk(side).incoming().sent(2)).toBe(0); });

  it('C09-02 · lệnh sớm 0,3 giây được giữ, sớm 0,6 giây bị bỏ', () => {
    for (const [early, sent] of [[.3, 1], [.6, 0]]) {
      const d = new Desk(side); d.tick(stroke);
      expect(d.sent(early!)).toBe(0); d.incoming();
      expect(d.sent(.5), String(early)).toBe(sent);
    }
  });

  it('C09-02 · vợt chưa sẵn sàng thì chờ, sẵn sàng thì gửi đúng một lần', () => {
    const d = new Desk(side).incoming(); d.racketReady = false;
    expect(d.tick(stroke).i.softPressed).toBe(false); expect(d.sent(.8)).toBe(0);
    d.racketReady = true;
    expect(d.sent(.8)).toBe(1);
  });

  it('C09-02 · đổi lệnh khi cầu đang tới thì gửi lại với đích mới', () => {
    const d = new Desk(side).incoming(); d.aimX = 1; d.tick(stroke); d.sent(.2); d.aimX = -1;
    const { i } = d.tick(soft);
    expect(i.softPressed).toBe(true); expect(i.aim.x * d.m).toBeCloseTo(-a.aimX); expect(i.aim.z * d.m).toBeCloseTo(-a.dropZ);
  });

  it('đích giữ tới khi cầu được đánh, sau đó tâm ngắm lại theo chuột', () => {
    const d = new Desk(side).incoming(); d.aimX = .5; d.tick(stroke); d.aimX = -.5;
    expect(d.tick().i.aim.x * d.m).toBeCloseTo(a.aimX);
    d.shuttle.launch(new Vector3(0, 2, 4 * d.m), new Vector3(0, 9, -9 * d.m), side);
    expect(d.tick().i.aim.x * d.m).toBeCloseTo(-.5);
  });

  it('giao: lệnh nhẹ là ngắn, mạnh là dài, và người giao đứng yên', () => {
    for (const [buttons, kind] of [[soft, 'short'], [stroke, 'long']] as const) {
      const d = new Desk(side); d.phase = 'serve'; d.aimX = 1; d.player.pos.set(1, 0, 5 * d.m);
      const { i } = d.tick(buttons);
      expect(i.powerPressed).toBe(true); expect(i.softPressed).toBe(false);
      expect(serveKindForAim(i.aim.z)).toBe(kind);
      expect(i.aim.z * d.m).toBeLessThan(0);
      // The mouse keeps its own line across the box; only the depth comes from the stroke.
      expect(i.aim.x * d.m).toBeCloseTo(1);
      expect(Math.hypot(i.moveX, i.moveY)).toBeCloseTo(0);
      expect(d.tick().i.powerPressed).toBe(false);
    }
  });

  it('giao bằng vuốt: nhắm sát biên bên đã vuốt', () => {
    const d = new Desk(side); d.phase = 'serve'; d.control.order({ stroke: 'drop', side: 'left' });
    expect(d.tick().i.aim.x * d.m).toBeCloseTo(-COURT.singlesHalfWidth);
  });

  it('cancel và clear bỏ lệnh đang chờ', () => {
    const d = new Desk(side); d.tick(stroke);
    expect(d.tick({ cancel: true }).i.cancel).toBe(true);
    d.incoming(); expect(d.sent(.3)).toBe(0);
    const e = new Desk(side); e.tick(stroke); e.control.clear(); e.incoming(); expect(e.sent(.3)).toBe(0);
  });
});

it('tên lệnh trên HUD', () => {
  expect(orderLabel({ stroke: 'drop', side: 'left' }, false)).toBe('Bỏ nhỏ trái');
  expect(orderLabel({ stroke: 'clear', side: 'right' }, false)).toBe('Phông phải');
  expect(orderLabel({ stroke: 'drop', side: 'left' }, true)).toBe('Giao ngắn trái');
  expect(orderLabel({ stroke: 'clear', side: 'right' }, true)).toBe('Giao dài phải');
});

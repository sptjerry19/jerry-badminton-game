import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { AutoRun } from '../../src/assist/AutoRun';
import { COURT } from '../../src/court/CourtGeometry';
import { config } from '../../src/game/GameConfig';
import { GameEvents } from '../../src/game/GameEvents';
import { emptyIntent, other, type Side } from '../../src/game/types';
import { PlayerController } from '../../src/player/PlayerController';
import { solveByApex } from '../../src/shots/ShotSolver';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { predictLanding } from '../../src/shuttle/ShuttlePhysics';

const DT = config.physics.fixedDt, SIDES = ['near', 'far'] as const;

/** A player with only the auto-run steering; court points are given as the near player sees them. */
class Runner {
  readonly m: 1 | -1;
  readonly player: PlayerController;
  readonly shuttle = new ShuttleController(new GameEvents());
  readonly run = new AutoRun();
  readonly dir = { x: 0, z: 0 };
  constructor(readonly side: Side, hand: 1 | -1 = 1) {
    this.m = side === 'near' ? 1 : -1;
    this.player = new PlayerController(side === 'near' ? 'kai' : 'mai', side);
    this.player.motion = { ...this.player.motion, hand };
    this.player.pos.set(0, 0, 3 * this.m);
  }
  /** The opponent sends a lob to (x, z). The solver's step is coarser than the game's, so the start is moved by its error. */
  lob(x: number, z: number, apex = 5): void {
    const { m } = this, from = new Vector3(0, 1.2, -5 * m), to = new Vector3(x * m, 0, z * m);
    const velocity = solveByApex(from, to, apex, config.shuttle, new Vector3());
    const trial = new ShuttleController(new GameEvents()); trial.launch(from, velocity.clone(), other(this.side));
    while (trial.state.vel.y > 0 || trial.state.pos.y > .05) trial.step(DT, []);
    this.shuttle.launch(from.add(to).sub(trial.state.pos).setY(1.2), velocity, other(this.side));
  }
  tick(): void {
    this.run.step(DT, this.player, this.shuttle, this.dir);
    // Facing the net, forward and right are the court axes with the side's sign.
    this.player.step(DT, { ...emptyIntent(), moveX: this.dir.x * this.m, moveY: -this.dir.z * this.m, facingYaw: this.m > 0 ? 0 : Math.PI });
    this.shuttle.step(DT, []);
  }
}

describe.each(SIDES)('AutoRun · %s', side => {
  it.each([[-2.2, 1], [2.2, 1], [-2.2, 6.2], [2.2, 6.2]])('C09-01 · tới chỗ đón trước khi cầu rơi tại (%s, %s)', (x, z) => {
    const r = new Runner(side), landing = new Vector3();
    r.lob(x, z);
    landing.copy(predictLanding(r.shuttle.state, config.shuttle)!.pos);
    while (r.shuttle.state.vel.y > 0 || r.shuttle.state.pos.y > config.assist.contactY) r.tick();
    expect(Math.hypot(landing.x - r.player.pos.x, landing.z - r.player.pos.z)).toBeLessThanOrEqual(config.swing.receiveLandingRadius);
    expect(r.player.sprinting).toBe(false);
  });

  it('C09-01 · chưa hết thời gian phản xạ thì chưa đuổi cầu', () => {
    const r = new Runner(side); r.lob(2.2, 6.2);
    const wait = Math.round(config.assist.reaction / DT);
    for (let n = 0; n < wait - 1; n++) { r.tick(); expect(Math.hypot(r.dir.x, r.dir.z)).toBe(0); }
    for (let n = 0; n < 3; n++) r.tick();
    expect(r.dir.x * r.m).toBeGreaterThan(0); expect(r.dir.z * r.m).toBeGreaterThan(0);
  });

  it('C09-01 · cầu ra ngoài quá mức cho phép thì không đuổi, sát biên thì vẫn đuổi', () => {
    const moved = (z: number) => { const r = new Runner(side); r.lob(0, z); for (let n = 0; n < 90; n++) r.tick(); return Math.abs(r.player.pos.z) - 3; };
    expect(moved(COURT.halfLength + config.assist.outMargin + .1)).toBeCloseTo(0, 5);
    expect(moved(COURT.halfLength + config.assist.outMargin - .1)).toBeGreaterThan(.5);
  });

  it('C09-01 · đánh xong thì về giữa sân và đứng yên', () => {
    const r = new Runner(side); r.player.pos.set(2, 0, 6 * r.m);
    r.shuttle.launch(new Vector3(2, 1, 6 * r.m), new Vector3(0, 9, -6 * r.m), side);
    for (let n = 0; n < 150; n++) r.tick();
    for (let n = 0; n < 60; n++) { r.tick(); expect(r.player.vel.length()).toBe(0); }
    expect(Math.hypot(r.player.pos.x, r.player.pos.z - config.assist.baseZ * r.m)).toBeLessThan(.1);
  });
});

it('người tay trái và hai phía sân cho đường chạy đối xứng', () => {
  const end = (side: Side, hand: 1 | -1, x: number) => {
    const r = new Runner(side, hand); r.lob(x, 5);
    for (let n = 0; n < 150; n++) r.tick();
    return [r.player.pos.x * r.m, r.player.pos.z * r.m];
  };
  const [x, z] = end('near', 1, 1);
  for (const [mx, mz] of [end('far', 1, 1), end('near', -1, -1).map((v, n) => n ? v : -v)]) {
    expect(mx).toBeCloseTo(x, 4); expect(mz).toBeCloseTo(z, 4);
  }
});

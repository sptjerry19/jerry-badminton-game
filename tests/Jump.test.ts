import { describe, it, expect } from 'vitest';
import { JumpController, jumpVelocity } from '../src/player/JumpController';
import { config } from '../src/game/GameConfig';
import { Vector3 } from 'three';
import { emptyIntent, type PlayerIntent } from '../src/game/types';
import { placeSinglesPlayer } from '../src/simulation/SinglesLifecycle';
import { A1, doubles, openRally } from './acceptance/doublesMatch';

const DT = 1 / 120;

/** Exact constant-gravity integration, as PlayerController does. */
function simulate(jumpAtStep: number[], steps: number, groundedUntilStep = Infinity) {
  const j = new JumpController();
  let y = 0, vy = 0, apex = 0, grounded = true, takeoffs = 0;
  for (let i = 0; i < steps; i++) {
    const out = j.update(DT, { jumpPressed: jumpAtStep.includes(i), grounded, canJump: true, vy, y });
    if (out.takeoffVy !== null) { vy = out.takeoffVy; takeoffs++; }
    if (!grounded || vy > 0) {
      y += vy * DT - 0.5 * config.jump.gravity * DT * DT;
      vy -= config.jump.gravity * DT;
    }
    if (y <= 0) { y = 0; vy = 0; grounded = true; } else grounded = false;
    if (i > groundedUntilStep) grounded = false;
    apex = Math.max(apex, y);
  }
  return { apex, takeoffs };
}

describe('JumpController', () => {
  it('takeoff velocity gives a 1.1 m apex with gravity 22', () => {
    expect(jumpVelocity(22, 1.1)).toBeCloseTo(Math.sqrt(2 * 22 * 1.1), 9);
    const { apex } = simulate([0], 240);
    expect(apex).toBeGreaterThan(1.09);
    expect(apex).toBeLessThan(1.11);
  });

  it('starts after the startup delay, not instantly', () => {
    const j = new JumpController();
    const first = j.update(DT, { jumpPressed: true, grounded: true, canJump: true });
    expect(first.takeoffVy).toBeNull();
    let n = 1;
    let out = first;
    while (out.takeoffVy === null && n < 100) { out = j.update(DT, { jumpPressed: false, grounded: true, canJump: true }); n++; }
    expect(n * DT).toBeGreaterThanOrEqual(config.jump.startup - DT);
    expect(n * DT).toBeLessThanOrEqual(config.jump.startup + 2 * DT);
  });

  it('buffers a press made up to 120 ms before landing, and ignores older ones', () => {
    for (const [early, expected] of [[0.10, 1], [0.2, 0]] as const) {
      const j = new JumpController();
      // airborne descending, press `early` s before touching down
      for (let i = 0; i < 60; i++) j.update(DT, { jumpPressed: false, grounded: false, canJump: true, y: 1, vy: 0 });
      j.update(DT, { jumpPressed: true, grounded: false, canJump: true, y: 1, vy: 0 });
      let t = DT;
      while (t < early) { j.update(DT, { jumpPressed: false, grounded: false, canJump: true, y: 1, vy: -3 }); t += DT; }
      let took = 0;
      for (let i = 0; i < 40; i++) {
        const o = j.update(DT, { jumpPressed: false, grounded: true, canJump: true, y: 0, vy: -3 });
        if (o.takeoffVy !== null) took = 1;
      }
      expect(took).toBe(expected);
    }
  });

  it('coyote: a jump pressed within 70 ms of leaving the ground still fires, later ones do not', () => {
    for (const [late, expected] of [[0.05, 1], [0.12, 0]] as const) {
      const j = new JumpController();
      j.update(DT, { jumpPressed: false, grounded: true, canJump: true });
      let t = 0, took = false;
      while (t < late) { j.update(DT, { jumpPressed: false, grounded: false, canJump: true, y: 0.01, vy: -1 }); t += DT; }
      const o = j.update(DT, { jumpPressed: true, grounded: false, canJump: true, y: 0.01, vy: -1 });
      took = o.takeoffVy !== null;
      expect(took ? 1 : 0).toBe(expected);
    }
  });
});

it('puts the feet under a player who is moved during a running landing', async () => {
  const match = await doubles([A1]), { player, figure } = match.seat(A1);
  openRally(match, 'far'); player.restrictTo(null);
  const run = (seconds: number, extra: Partial<PlayerIntent> = {}) => {
    for (let t = 0; t < seconds; t += config.physics.fixedDt) { match.step(config.physics.fixedDt, { [A1]: { ...emptyIntent(), ...extra } }); extra = { ...extra, jumpPressed: false }; }
  };
  const spread = () => { figure.root.updateMatrixWorld(true);
    return Math.max(...(['ankleL', 'ankleR'] as const).map(j => { const at = figure.rig.pivots[j]!.getWorldPosition(new Vector3()); return Math.hypot(at.x - player.pos.x, at.z - player.pos.z); })); };
  run(.25, { moveX: -1 }); run(.75, { moveX: -1, jumpPressed: true });
  expect(player.grounded).toBe(true);
  placeSinglesPlayer(player, figure, 1.3, 4.3); run(.1);
  expect(spread()).toBeLessThan(.3);
});

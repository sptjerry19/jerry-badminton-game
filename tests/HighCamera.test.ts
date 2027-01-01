import { afterEach, expect, it, describe } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { CameraController } from '../src/camera/CameraController';
import { highView } from '../src/camera/highView';
import { COURT } from '../src/court/CourtGeometry';
import { TouchInput } from '../src/core/TouchInput';
import { config } from '../src/game/GameConfig';
import { GameEvents } from '../src/game/GameEvents';
import { emptyIntent, type Side } from '../src/game/types';
import { computeWishDir, courtMove } from '../src/player/Movement';
import { PlayerController } from '../src/player/PlayerController';
import { GuestProfileStore, defaultSettings } from '../src/profile/GuestProfileStore';
import { placeCamera } from '../src/replay/replayAngles';
import { SwingSystem } from '../src/shots/SwingSystem';
import { ShuttleController } from '../src/shuttle/ShuttleController';
import { predictLanding } from '../src/shuttle/ShuttlePhysics';

const SIDES = ['near', 'far'] as const;
const camera = { ...config.camera };
afterEach(() => { Object.assign(config.camera, camera); });

describe('high view', () => {
  it.each([[844, 390], [1366, 768], [1024, 768], [390, 844]] as const)('shows the whole doubles court at %s×%s', (w, h) => {
    for (const side of SIDES) {
      const cam = new PerspectiveCamera(72, w / h, .1, 200);
      placeCamera(cam, highView(w / h, side)); cam.updateMatrixWorld();
      for (const x of [-COURT.doublesHalfWidth, COURT.doublesHalfWidth]) for (const z of [-COURT.halfLength, COURT.halfLength]) {
        const at = new Vector3(x, 0, z).project(cam);
        expect(Math.abs(at.x)).toBeLessThan(1); expect(Math.abs(at.y)).toBeLessThan(1);
      }
    }
  });
  it('stands behind the own baseline, so the own half is the lower one', () => {
    for (const side of SIDES) {
      const cam = new PerspectiveCamera(72, 16 / 9, .1, 200), own = side === 'near' ? 1 : -1;
      placeCamera(cam, highView(16 / 9, side)); cam.updateMatrixWorld();
      expect(new Vector3(0, 0, 4 * own).project(cam).y).toBeLessThan(new Vector3(0, 0, -4 * own).project(cam).y);
      expect(new Vector3(2 * own, 0, 0).project(cam).x).toBeGreaterThan(0);
    }
  });
  it('stands still over the court and follows only a player far behind the baseline, who stays in the picture', () => {
    const base = highView(844 / 390, 'near'); expect(highView(844 / 390, 'near', COURT.halfLength)).toEqual(base);
    const back = COURT.halfLength + config.movement.backLimit;
    for (const side of SIDES) for (let depth = 6; depth <= back + 1e-9; depth += .1) {
      const cam = new PerspectiveCamera(72, 844 / 390, .1, 200), own = side === 'near' ? 1 : -1;
      placeCamera(cam, highView(844 / 390, side, depth)); cam.updateMatrixWorld();
      expect(new Vector3(0, 0, own * depth).project(cam).y).toBeGreaterThan(-1);
      expect(new Vector3(0, 0, -own * COURT.halfLength).project(cam).y).toBeLessThan(.62);
    }
  });
  it('lets a hard hit shake a fixed camera, and calms down again', () => {
    const cam = new CameraController(new PerspectiveCamera()), run = (n: number) => { for (let i = 0; i < n; i++) cam.update(1 / 60, new Vector3(), { sprinting: false }); };
    run(1); expect(cam.offset.length()).toBe(0);
    cam.addImpulse(new Vector3(0, -1, 0), .1); run(1); expect(cam.offset.y).toBeLessThan(0);
    run(120); expect(cam.offset.length()).toBeLessThan(.001);
  });
});

describe('movement along the court', () => {
  it('ignores where the player faces, on both sides', () => {
    for (const side of SIDES) for (const turn of [-.18, 0, .18, 1]) {
      const yaw = (side === 'near' ? 0 : Math.PI) + turn, m = side === 'near' ? 1 : -1;
      const wish = (x: number, y: number) => { const v = courtMove(x, y, side, yaw); return computeWishDir(v.x, v.y, yaw, new Vector3()); };
      const ahead = wish(0, 1); expect(ahead.x).toBeCloseTo(0, 9); expect(ahead.z).toBeCloseTo(-m, 9);
      const right = wish(1, 0); expect(right.x).toBeCloseTo(m, 9); expect(right.z).toBeCloseTo(0, 9);
      expect(wish(.4, 0).length()).toBeCloseTo(.4, 9);
    }
  });
  it('keeps two keys at 45 degrees inside what the network carries', () => {
    const v = courtMove(1, 1, 'near', .18), wish = computeWishDir(v.x, v.y, .18, new Vector3());
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1, 9); expect(wish.x).toBeCloseTo(-wish.z, 9);
  });
});

describe('aiming a save', () => {
  const touch = (side: Side = 'near') => {
    const t = new TouchInput();
    t.sync({ phase: 'rally', session: 0, side, facingYaw: 0, courtAim: { x: 0, z: side === 'near' ? -3 : 3 } }); return t;
  };
  it('dives on the press and moves the aim while the finger drags', () => {
    for (const side of SIDES) {
      const t = touch(side), m = side === 'near' ? 1 : -1;
      t.pointerDown(1, 'save', 300, 200);
      const first = t.sampleIntent(); expect(first.lungePressed).toBe(true); expect(first.aim.x).toBe(0);
      t.pointerMove(1, 340, 170);
      const later = t.sampleIntent(); expect(later.lungePressed).toBe(false);
      expect(later.aim.x * m).toBeGreaterThan(.5); expect(later.aim.z * m).toBeLessThan(-3.2);
    }
  });
  it('keeps the last target for a plain tap', () => {
    const t = touch(); t.pointerDown(1, 'save', 300, 200); t.pointerMove(1, 303, 201); t.pointerUp(1);
    expect(t.sampleIntent().aim).toMatchObject({ x: 0, z: -3 });
  });

  /** Where a dive that began aiming left lands after the aim went right. */
  function land(bot: boolean): number {
    const events = new GameEvents(), owner = new PlayerController('kai', 'near'), shuttle = new ShuttleController(events);
    owner.pos.set(0, 0, 4); owner.lungeDive.start('dive', new Vector3(0, 0, -1), .3);
    const face = new Vector3(0, .2, 3), swing = new SwingSystem(owner, { racketFaceWorld: out => out.copy(face) }, events, () => .5);
    const i = emptyIntent(), dt = config.physics.fixedDt; i.aim.set(-2, 0, -5);
    swing.startDive(i); i.aim.set(2, 0, -5);
    for (let n = 0; n < 60 && shuttle.lastHitter !== 'near'; n++) {
      owner.lungeDive.update(dt); swing.update(dt, i, shuttle, { bot });
      if (n === 20) shuttle.launch(new Vector3(0, .25, 3), new Vector3(0, -1, 0), 'far');
      face.y = n % 2 ? .25 : .15; swing.resolveContact(shuttle); events.flush();
    }
    expect(shuttle.lastHitter).toBe('near');
    return predictLanding(shuttle.state, config.shuttle)!.pos.x;
  }
  it('sends the shuttle where a person aims when the racket meets it; a bot keeps the target it dived for', () => {
    // Both saves are equally mistimed, which shifts them alike; the aim moved 4 m to the right in between.
    const bot = land(true), person = land(false);
    expect(bot).toBeLessThan(0); expect(person).toBeGreaterThan(0); expect(person - bot).toBeCloseTo(4, 0);
  });
});

it('remembers the chosen view and gives old or broken profiles the high one', () => {
  const saved = new Map<string, string>(), disk = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => { saved.set(k, v); }, key: (n: number) => [...saved.keys()][n] ?? null, get length() { return saved.size; } };
  const open = () => new GuestProfileStore(() => disk).open('default').profile, first = open();
  expect(defaultSettings.cameraView).toBe('high'); expect(first.settings.cameraView).toBe('high');
  new GuestProfileStore(() => disk).save({ ...first, settings: { ...first.settings, cameraView: 'low' } });
  expect(open().settings.cameraView).toBe('low');
  for (const bad of [undefined, 'top', 3]) {
    saved.set('badminton.profile.default', JSON.stringify({ ...first, name: 'Linh', settings: { ...first.settings, cameraView: bad } }));
    expect(open()).toMatchObject({ name: 'Linh', settings: { cameraView: 'high' } });
  }
});

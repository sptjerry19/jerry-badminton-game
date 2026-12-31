import modelUrl from '../../public/models/athlete.glb?url&inline';
import bonaUrl from '../../public/models/roster/bona.glb?url&inline';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Line, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
import { CameraController } from '../../src/camera/CameraController';
import { COURT } from '../../src/court/CourtGeometry';
import { cameraImpulse } from '../../src/fx/CameraImpulse';
import { Particles } from '../../src/fx/Particles';
import { RacketSwoosh } from '../../src/fx/RacketSwoosh';
import { ShuttleTrail } from '../../src/fx/ShuttleTrail';
import { Feedback, smashShown } from '../../src/game/Feedback';
import { config } from '../../src/game/GameConfig';
import { GameLoop } from '../../src/game/GameLoop';
import type { PlayerIntent, Side } from '../../src/game/types';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';
import { defaultOutfit, type Outfit } from '../../src/wardrobe/WardrobeCatalog';
import { WardrobeLook } from '../../src/wardrobe/WardrobeLook';

/** Ten rallies of this seed hold a jump smash, returns of smashes, dives beside the line and a net touch; the first test checks that. */
const SEED = 1555, RALLIES = 10, SIDES = ['near', 'far'] as const;
const DRESSED: Outfit = { racket: 'racket-b', shoes: 'shoes-c', pants: 'pants-c', shirt: 'shirt-c',
  wristband: 'wristband-a', headband: 'headband-a', socks: 'socks-a', trail: 'trail-a' };
const bytes = (url: string) => Uint8Array.from(atob(url.split(',')[1]!), c => c.charCodeAt(0)).buffer;
const kai = parseSimulationTemplate(bytes(modelUrl)), bona = parseSimulationTemplate(bytes(bonaUrl));

interface Command { side: Side; serving: boolean; intent: PlayerIntent }
interface Look { outfit?: Outfit; effects?: boolean }
const copy = (i: PlayerIntent): PlayerIntent => ({ ...i, aim: i.aim.clone() });
const isSmash = (shot: string) => shot === 'jumpSmash' || shot === 'halfSmash';

/** Play the rallies the way Game does: fixed ticks and drawn frames through the real loop, with looks and effects attached. */
async function play({ outfit, effects = true }: Look, recording?: readonly Command[]) {
  Object.assign(config.fx, { trail: effects, smash: effects, celebration: effects });
  const commands: Command[] = [], draws: number[] = [], strayed: number[] = [];
  const match = await HeadlessSingles.create(await kai, { seed: SEED, points: 21, difficulty: 'hard', autopilot: true,
    onRandomDraw: v => { draws.push(v); },
    onBotIntent: (side, serving, intent) => {
      const known = recording?.[commands.length];
      commands.push({ side, serving, intent: copy(intent) });
      if (!known) return intent;
      if (known.side !== side || JSON.stringify(known) !== JSON.stringify(commands.at(-1))) strayed.push(commands.length);
      return copy(known.intent);
    } }, await bona);
  const scene = new Scene(), looks = SIDES.map(side => { scene.add(match.figures[side].root); return new WardrobeLook(match.figures[side].root); });
  if (outfit) for (const look of looks) look.apply(outfit);
  const trail = new ShuttleTrail(scene), swoosh = new RacketSwoosh(scene), particles = new Particles(scene), cam = new CameraController(new PerspectiveCamera());
  trail.wear(outfit?.trail);
  const drawn = { line: 0, ribbon: 0, swoosh: 0, smashSparks: 0, otherSparks: 0, shakes: 0, confetti: 0 };
  let tick = 0, frames = 0, hitStop = 0, lastShot = '';
  const hits: object[] = [], rallies: object[] = [], situations = new Set<string>();
  match.events.on('shuttleHit', e => {
    if (e.shot === 'jumpSmash') situations.add('đập nhảy');
    if (isSmash(lastShot) && !isSmash(e.shot)) situations.add('phòng thủ');
    const edge = Math.min(COURT.singlesHalfWidth - Math.abs(e.pos.x), COURT.halfLength - Math.abs(e.pos.z));
    if (match.players[e.owner].lungeDive.state === 'dive' && edge < .6) situations.add('cứu sát biên');
    lastShot = e.shot;
    hits.push({ tick, by: e.owner, shot: e.shot, grade: e.grade, speed: e.speed, at: e.pos.toArray() });
  });
  const feedback = new Feedback(match.events, { hitStop: s => { hitStop = Math.max(hitStop, s); },
    shake: (pos, n) => { drawn.shakes++; cameraImpulse(cam, pos, n); }, trail: c => trail.tint(c),
    sparks: p => { drawn[isSmash(lastShot) ? 'smashSparks' : 'otherSparks']++; particles.burst(p, 'spark'); },
    confetti: p => { drawn.confetti++; particles.burst(p, 'confetti'); } });
  let landing: number[] | null = null, net = 0;
  match.events.on('shuttleLanded', e => { landing = e.pos.toArray(); });
  match.events.on('shuttleNet', () => { net++; situations.add('chạm lưới'); });
  match.events.on('rallyEnded', e => {
    rallies.push({ tick, landing, net, result: e.result, score: { ...match.flow.rules.score } }); landing = null; net = 0; lastShot = '';
    feedback.pointScored([match.players[e.result.winner].pos]);
  });
  /** Racket faces and body capsules of both players after every tick. */
  const zones: number[] = [];
  const bodies = (match as unknown as { bodies: { a1: Vector3; b1: Vector3; r: number }[] }).bodies;

  const line = scene.children.find(o => o instanceof Line)!, ribbon = () => scene.children.find(o => o instanceof Mesh);
  const streak = scene.children.filter(o => o instanceof Line)[1]!;
  let now = 0, frame: FrameRequestCallback = () => {};
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frame = cb; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const seen = new Vector3(), pivot = new Vector3();
  const loop = new GameLoop({ fixedDt: () => config.physics.fixedDt, maxFrameDt: () => config.physics.maxFrameDt, maxFps: () => 60,
    step: dt => {
      if (rallies.length === RALLIES) return;
      tick++; match.step(dt);
      for (const side of SIDES) zones.push(...match.figures[side].swing.hitbox.curr.toArray());
      for (const b of bodies) zones.push(...b.a1.toArray(), ...b.b1.toArray(), b.r);
    },
    render: (alpha, dt) => {
      frames++; hitStop = Math.max(0, hitStop - dt); loop.timeScale = hitStop > 0 ? 0 : match.flow.requestTimeScale();
      const { near } = match.figures, live = match.shuttle.inPlay;
      near.root.position.lerpVectors(near.prev, match.players.near.pos, alpha);
      cam.update(dt, pivot.copy(near.root.position), { sprinting: false });
      match.shuttle.renderPosition(alpha, seen);
      trail.update(seen, live && config.fx.trail, match.shuttle.lastHitter === 'near' ? cam.position : undefined);
      swoosh.update(near.swing.hitbox.curr, near.swing.state === 'swinging' && smashShown(near.swing.shot));
      particles.update(dt);
      if (line.visible) drawn.line++; if (ribbon()?.visible) drawn.ribbon++;
      if (streak.visible && isSmash(near.swing.shot ?? '')) drawn.swoosh++;
    } });
  match.start(); loop.start();
  while (rallies.length < RALLIES && now < 400_000) frame(now += 1000 / 60);
  loop.stop(); vi.unstubAllGlobals();
  for (const look of looks) look.dispose();
  return { hits, rallies, commands, draws, strayed, zones, frames, drawn, situations };
}
const DEFAULTS = { trail: config.fx.trail, smash: config.fx.smash, celebration: config.fx.celebration };
afterEach(() => { vi.unstubAllGlobals(); Object.assign(config.fx, DEFAULTS); });

describe('F05-05 · ngoại hình không làm thay đổi điểm chạm', () => {
  const recorded = play({ outfit: defaultOutfit() });
  it('bản ghi 10 pha có đập nhảy, phòng thủ, cứu sát biên và chạm lưới', async () => {
    const { rallies, situations, drawn } = await recorded;
    expect(rallies).toHaveLength(RALLIES);
    expect([...situations].sort()).toEqual(['chạm lưới', 'cứu sát biên', 'phòng thủ', 'đập nhảy']);
    expect(drawn.line).toBeGreaterThan(0);
  }, 60_000);

  it.each<[string, Look, (d: Awaited<typeof recorded>['drawn']) => void]>([
    ['mặc đủ vợt, giày, áo, quần, phụ kiện và vệt cầu mới', { outfit: DRESSED }, d => {
      for (const kind of ['ribbon', 'line', 'swoosh', 'smashSparks', 'otherSparks', 'shakes', 'confetti'] as const) expect(d[kind], kind).toBeGreaterThan(0);
    }],
    ['mặc đủ và tắt vệt cầu, hiệu ứng đập, ăn mừng', { outfit: DRESSED, effects: false }, d => {
      expect(d).toMatchObject({ ribbon: 0, line: 0, swoosh: 0, smashSparks: 0, shakes: 0, confetti: 0 });
      expect(d.otherSparks).toBeGreaterThan(0);
    }],
  ])('phát lại khi %s cho cùng điểm chạm, điểm rơi, phán quyết và tỷ số', async (_, look, check) => {
    const base = await recorded, again = await play(look, base.commands);
    // Landing spots within 1 mm is the case's allowance; the replay is in fact exact.
    expect(again.hits).toEqual(base.hits);
    expect(again.rallies).toEqual(base.rallies);
    expect(again.strayed).toEqual([]);
    expect(again.draws).toEqual(base.draws);
    expect(again.zones.length).toBe(base.zones.length);
    expect(again.zones.reduce((worst, v, i) => Math.max(worst, Math.abs(v - base.zones[i]!)), 0)).toBe(0);
    expect(again.frames).toBe(base.frames);
    check(again.drawn);
  }, 60_000);
});

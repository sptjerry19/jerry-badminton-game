import kaiUrl from '../public/models/athlete.glb?url&inline';
import maiUrl from '../public/models/roster/mai.glb?url&inline';
import { type Bone, SkinnedMesh, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { GameEvents } from '../src/game/GameEvents';
import { emptyIntent } from '../src/game/types';
import { motionStyles } from '../src/player/MotionStyle';
import { PlayerController } from '../src/player/PlayerController';
import { presentFigure } from '../src/player/motion/Presentation';
import { ShuttleController } from '../src/shuttle/ShuttleController';
import { poseSimulationFigure } from '../src/simulation/AdvanceFigure';
import { createSimulationFigure, parseSimulationTemplate } from '../src/simulation/SimulationFigure';

const DT = 1 / 120, START = .4, SECONDS = 2.2, ROOT = new Vector3();
/** A dive to the right and forward; `drawn` adds what the browser does for every picture. */
async function dive(url: string, id: 'kai' | 'mai', drawn: boolean) {
  const events = new GameEvents(), pl = new PlayerController(id, 'near'), shuttle = new ShuttleController(events); pl.motion = motionStyles[id]; pl.pos.set(0, 0, 4);
  const fig = await createSimulationFigure(await parseSimulationTemplate(await (await fetch(url)).arrayBuffer()), pl, shuttle, events, () => .5), { root, rig } = fig;
  const skins: SkinnedMesh[] = []; root.traverse(o => { if (o instanceof SkinnedMesh) skins.push(o); });
  const bones = skins[0]!.skeleton.bones, bone = (name: string): Bone => bones.find(b => b.name === 'bone_' + name)!;
  const shoes = ['L', 'R'].map(s => { let m!: SkinnedMesh; root.getObjectByName('Shoe_' + s)!.traverse(o => { if (o instanceof SkinnedMesh) m ??= o; }); const p = m.geometry.attributes.position!; let low = 0; for (let i = 0; i < p.count; i++) if (p.getZ(i) > .045 && p.getZ(i) < .07 && p.getY(i) < p.getY(low)) low = i; return { m, low }; });
  const seen = { slip: 0, under: 0, palm: 0, braced: 0, broken: 0, racket: [] as string[], states: new Set<string>() }, stood: (Vector3 | null)[] = [null, null]; let palm: Vector3 | null = null; const v = new Vector3();
  for (let n = 1; n < SECONDS / DT; n++) {
    const t = n * DT, intent = emptyIntent(); if (t >= START && t < START + .02) Object.assign(intent, { moveX: .6, moveY: 1, sprint: true, lungePressed: t - DT < START });
    fig.prev.copy(pl.pos); fig.yaw = pl.facingYaw; pl.step(DT, intent, null, false); seen.states.add(pl.lungeDive.state);
    poseSimulationFigure(pl, fig, intent, { dt: DT, time: t, reactionTime: 0, rallyWinner: null, server: null, waiting: false, bot: false, assist: false, shuttle, bodies: [], flightAge: Infinity });
    seen.racket.push(rig.racketFaceWorld(new Vector3()).toArray().join());
    if (!drawn || n % 2) continue;
    root.position.copy(pl.pos); root.rotation.y = pl.facingYaw; presentFigure(fig, pl, 2 * DT, {}); root.updateMatrixWorld(true);
    shoes.forEach(({ m, low }, k) => { const p = m.getVertexPosition(low, new Vector3()).applyMatrix4(m.matrixWorld); if (p.y > .012) { stood[k] = null; return; } const s = stood[k] ??= p; seen.slip = Math.max(seen.slip, Math.hypot(p.x - s.x, p.z - s.z)); });
    for (const b of bones) if (!Number.isFinite(b.matrixWorld.determinant())) seen.broken++;
    const hand = v.setFromMatrixPosition(bone(id === 'mai' ? 'finger3-1R' : 'finger3-1L').matrixWorld); if (hand.y < .06) { palm ??= hand.clone(); seen.braced++; seen.palm = Math.max(seen.palm, Math.hypot(hand.x - palm.x, hand.z - palm.z)); } else palm = null;
    if (n % 8 === 0) for (const m of skins) for (let i = 0; i < m.geometry.attributes.position!.count; i += 23) seen.under = Math.min(seen.under, m.getVertexPosition(i, ROOT).applyMatrix4(m.matrixWorld).y);
  }
  return { ...seen, end: pl.pos.toArray() };
}

describe.each([['kai', kaiUrl], ['mai', maiUrl]] as const)('a dive of %s as it is drawn', (id, url) => {
  let drawn: Awaited<ReturnType<typeof dive>>, plain: typeof drawn;
  beforeAll(async () => { [drawn, plain] = await Promise.all([dive(url, id, true), dive(url, id, false)]); }, 60_000);

  it('goes through the whole dive', () => { expect([...drawn.states]).toEqual(expect.arrayContaining(['dive', 'getUp', 'none'])); expect(drawn.broken).toBe(0); });
  it('leaves the racket and the place of the game alone', () => { expect(drawn.racket).toEqual(plain.racket); expect(drawn.end).toEqual(plain.end); });
  it('keeps every shoe that touches the court where it touched it', () => { expect(drawn.slip).toBeLessThan(.012); });
  it('braces on a palm that stays put', () => { expect(drawn.braced).toBeGreaterThan(10); expect(drawn.palm).toBeLessThan(.01); });
  it('sinks no part of the body into the floor', () => { expect(drawn.under).toBeGreaterThan(-.01); });
});

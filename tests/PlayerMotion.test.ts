import kaiUrl from '../public/models/athlete.glb?url&inline';
import maiUrl from '../public/models/roster/mai.glb?url&inline';
import { type Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ShotType } from '../src/game/types';
import { createControls } from '../src/player/motion/Controls';
import { ankleHeight, Footwork, gait, tipFoot, type StepInput } from '../src/player/motion/Footwork';
import { MatchPresenter } from '../src/player/motion/MatchPresenter';
import { clipFor, CLIPS, createSample, sampleClip } from '../src/player/motion/Strokes';
import { HeadlessSingles } from '../src/simulation/HeadlessSingles';
import { parseSimulationTemplate, type SimulationFigure } from '../src/simulation/SimulationFigure';

const DT = 1 / 120, SIDES = ['near', 'far'] as const, SECONDS = 24;
const bytes = async (url: string) => (await fetch(url)).arrayBuffer();

/** Heel and ball of a drawn shoe: the lowest points of its mesh there. */
function soles(root: Object3D): { key: string; at: () => Vector3 }[] {
  return ['L', 'R'].flatMap(side => {
    let shoe!: SkinnedMesh; root.getObjectByName('Shoe_' + side)!.traverse(o => { if (o instanceof SkinnedMesh) shoe ??= o; });
    const p = shoe.geometry.attributes.position!;
    return ([['heel', -.045, -.01], ['ball', .045, .07], ['toe', .09, .12]] as const).map(([part, a, b]) => {
      let low = -1; for (let i = 0; i < p.count; i++) if (p.getZ(i) >= a && p.getZ(i) < b && (low < 0 || p.getY(i) < p.getY(low))) low = i;
      return { key: side + part, at: () => shoe.getVertexPosition(low, new Vector3()).applyMatrix4(shoe.matrixWorld) };
    });
  });
}
/** Distance at this moment between the strings that are drawn and those that the game hits with. */
function offStrings({ rig }: SimulationFigure): number {
  const drawn = rig.racket!.matrixWorld.clone(), face = rig.racketFaceWorld(new Vector3());
  rig.racket!.updateWorldMatrix(true, false);
  return face.clone().applyMatrix4(rig.racket!.matrixWorld.clone().invert()).applyMatrix4(drawn).distanceTo(face);
}

describe('players of a match as they are drawn', () => {
  const seen = { drift: 0, under: 0, contact: 0, contacts: 0, broken: 0, stood: 0 }, gaps: number[] = [], log: Record<'drawn' | 'plain', string[]> = { drawn: [], plain: [] };
  beforeAll(async () => {
    const [near, far] = await Promise.all([parseSimulationTemplate(await bytes(kaiUrl)), parseSimulationTemplate(await bytes(maiUrl))]);
    const play = async (name: 'drawn' | 'plain') => {
      const match = await HeadlessSingles.create(near, { seed: 7, points: 11, difficulty: 'normal', autopilot: true }, far), out = log[name], presenter = new MatchPresenter(), shuttle = new Vector3();
      let hit: (typeof SIDES)[number] | null = null;
      match.events.on('shuttleHit', e => { hit = e.owner; out.push(`${match.time.toFixed(4)} ${e.owner} ${e.shot} ${e.pos.toArray()}`); });
      match.events.on('rallyEnded', e => { out.push(`${match.time.toFixed(4)} ${JSON.stringify(e)}`); });
      match.start();
      const feet = Object.fromEntries(SIDES.map(s => [s, soles(match.figures[s].root)])), stands = new Map<string, Vector3>(), was = { near: new Vector3(), far: new Vector3() };
      for (let i = 1; i <= SECONDS / DT; i++) {
        match.step(DT);
        if (name === 'plain' || i % 2 && !hit) continue;
        const { shuttle: s } = match; shuttle.copy(s.state.pos);
        for (const side of SIDES) { const f = match.figures[side], pl = match.players[side]; f.root.position.copy(pl.pos); f.root.rotation.y = pl.facingYaw; }
        presenter.frame(SIDES.map(side => [match.players[side], match.figures[side]] as const), s, shuttle, i % 2 ? DT : 2 * DT);
        for (const side of SIDES) {
          const f = match.figures[side], pl = match.players[side]; f.root.updateMatrixWorld(true);
          if (was[side].distanceTo(pl.pos) > .3) for (const { key } of feet[side]!) stands.delete(side + key);
          was[side].copy(pl.pos);
          if (pl.grounded && pl.lungeDive.state === 'none') gaps.push(...['L', 'R'].map(k => Math.max(...feet[side]!.filter(p => p.key === k + 'ball' || p.key === k + 'toe').map(p => p.at().y))));
          for (const { key, at } of feet[side]!) {
            const p = at(), id = side + key, stand = stands.get(id);
            if (!Number.isFinite(p.x + p.y + p.z)) seen.broken++;
            // A dive is the game's own pose, and there the body does slide.
            if (pl.lungeDive.state !== 'none' && pl.lungeDive.state !== 'lunge' && pl.lungeDive.state !== 'lungeRecover') { stands.delete(id); continue; }
            seen.under = Math.min(seen.under, p.y);
            if (p.y >= .006) stands.delete(id); else if (!stand) stands.set(id, p); else { seen.stood++; seen.drift = Math.max(seen.drift, Math.hypot(p.x - stand.x, p.z - stand.z)); }
          }
          if (hit === side) { seen.contact = Math.max(seen.contact, offStrings(f)); seen.contacts++; }
        }
        hit = null;
      }
      for (const side of SIDES) out.push(`${match.players[side].pos.toArray()} ${match.figures[side].rig.racketFaceWorld(new Vector3()).toArray()}`);
    };
    await play('plain'); await play('drawn');
  }, 60_000);

  it('leaves every stroke, rally and place of the match as it was', () => {
    expect(log.plain.length).toBeGreaterThan(8);
    expect(log.drawn).toEqual(log.plain);
  });
  it('keeps a standing shoe where it stands, and on the floor', () => {
    expect(seen.broken).toBe(0);
    expect(seen.stood).toBeGreaterThan(2000);
    expect(seen.drift).toBeLessThan(.02);
    expect(seen.under).toBeGreaterThan(-.01);
    // At least a quarter of the time the whole front of a shoe lies flat: nobody floats.
    expect(gaps.sort((a, b) => a - b)[gaps.length >> 2]!).toBeLessThan(.008);
  });
  it('meets the shuttle with the strings that the game hits it with', () => {
    expect(seen.contacts).toBeGreaterThan(5);
    expect(seen.contact).toBeLessThan(.02);
  });
});

describe('Footwork', () => {
  const stand = (x: number, z: number, more: Partial<StepInput> = {}): StepInput => ({ x, z, vx: 0, vz: 0, yaw: 0, hipYaw: 0, hand: 1, homes: { R: { right: .2, forward: 0, out: .2 }, L: { right: -.2, forward: 0, out: .2 } }, sinceHit: Infinity, stroke: false, lead: null, airborne: false, untilFloor: 0, ...more });
  it('moves only the foot that steps, and lands both under the body again', () => {
    const feet = new Footwork(); feet.reset(stand(0, 0)); let x = 0, steps = 0;
    for (let i = 0; i < 240; i++) {
      const before = (['R', 'L'] as const).map(s => ({ ...feet.feet[s] })), v = i < 120 ? 3 : 0; x += v / 120; feet.step(1 / 120, stand(x, 0, { vx: v }));
      (['R', 'L'] as const).forEach((s, n) => { const f = feet.feet[s], b = before[n]!; if (b.standing && f.standing) expect(Math.hypot(f.x - b.x, f.z - b.z)).toBe(0); else if (!b.standing && f.standing) steps++; });
      expect(feet.feet.R.lift + feet.feet.L.lift).toBeLessThan(.3);
    }
    expect(steps).toBeGreaterThan(3);
    expect(feet.feet.R.standing && feet.feet.L.standing).toBe(true);
    for (const [s, home] of [['R', .2], ['L', -.2]] as const) expect(Math.abs(feet.feet[s].x - x - home)).toBeLessThanOrEqual(gait.off.place + 1e-6);
  });
  it('stands still at once after being put somewhere else', () => {
    const feet = new Footwork(); feet.reset(stand(0, 0)); feet.reset(stand(3, 1)); const at = { ...feet.feet.R };
    feet.step(1 / 120, stand(3.01, 1, { hipYaw: .3 })); expect(Math.hypot(feet.feet.R.x - at.x, feet.feet.R.z - at.z)).toBe(0);
  });
  it('tips a shoe over its ball without moving the ball', () => {
    for (const tip of [.1, .5, .9]) { const p = createControls().free; p.at.set(0, ankleHeight, 0); p.turn.identity(); tipFoot(p, tip, 1); const ball = new Vector3(0, -ankleHeight, -.062).applyQuaternion(p.turn).add(p.at); expect(ball.distanceTo(new Vector3(0, 0, -.062))).toBeLessThan(1e-9); expect(p.at.y).toBeGreaterThan(ankleHeight); }
  });
});

describe('the library of strokes', () => {
  it('has a clip for every stroke at every height', () => {
    const shots: (ShotType | null)[] = ['serveShort', 'serveLong', 'clear', 'attackClear', 'drop', 'fastDrop', 'halfSmash', 'jumpSmash', 'drive', 'block', 'lift', 'netShot', null] as (ShotType | null)[];
    for (const shot of shots) for (const hand of ['fore', 'back'] as const) for (const air of [false, true]) for (let h = .1; h < 2.4; h += .1) for (const f of [0, .7]) expect(CLIPS[clipFor(shot, hand, h, f, air)]).toBeDefined();
  });
  it('runs from before the contact to after it without a jump', () => {
    for (const [name, clip] of Object.entries(CLIPS)) {
      const { keys } = clip, a = createSample(), b = createSample(), from = keys[0]!.t, to = keys.at(-1)!.t, step = 1 / 480;
      if (name !== 'win' && name !== 'lose') { expect(from, name).toBeLessThan(-.05); expect(to, name).toBeGreaterThan(.1); }
      expect(keys.every((k, i) => !i || k.t > keys[i - 1]!.t), name).toBe(true);
      sampleClip(clip, from, a);
      for (let t = from + step; t <= to; t += step) {
        sampleClip(clip, t, b);
        expect(Math.hypot(...b.grip.map((x, i) => x - a.grip[i]!)), `${name} grip ${t.toFixed(3)}`).toBeLessThan(.05);
        expect(new Quaternion().copy(a.racket).angleTo(b.racket), `${name} racket ${t.toFixed(3)}`).toBeLessThan(.3);
        for (const k of ['hips', 'at', 'chest', 'grip', 'free', 'head', 'racket', 'palm'] as const) { const v = b[k]; if (Array.isArray(v)) { (a[k] as number[]).splice(0, 3, ...v); } else (a[k] as Quaternion).copy(v); }
      }
    }
  });
});

import kaiUrl from '../public/models/athlete.glb?url&inline';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry, type BufferGeometry, Mesh, MeshStandardMaterial, Group, PerspectiveCamera, Scene, SkinnedMesh, TorusKnotGeometry, Vector3 } from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { describe, expect, it } from 'vitest';
import { SeatMarkers } from '../src/fx/SeatMarkers';
import { LEVELS, levelFor, thin } from '../src/player/FarDetail';
import phonePictures from '../src/player/phonePictures.json';
import { parseSimulationTemplate } from '../src/simulation/SimulationFigure';

const model = async () => parseSimulationTemplate(await (await fetch(kaiUrl)).arrayBuffer());
const skins = (root: Group) => { const out: SkinnedMesh[] = []; root.traverse(o => { if (o instanceof SkinnedMesh) out.push(o); }); return out; };

describe('levels of detail of a figure', () => {
  it('draws fewer triangles the smaller the figure is in the picture', () => {
    expect([2, .6, .4, .3, .2, .05].map(s => levelFor(s))).toEqual([0, 0, 1, 1, 2, 2]);
    expect(LEVELS.map(l => l.keep)).toEqual([...LEVELS.map(l => l.keep)].sort((a, b) => b - a));
  });
  it('does not flicker on the border between two levels', () => {
    const border = LEVELS[1].below; let level = levelFor(border * .99), changes = 0;
    for (let i = 0; i < 50; i++) { const next = levelFor(border * (1 + (i % 2 ? .02 : -.02)), level); if (next !== level) changes++; level = next; }
    expect(changes).toBe(0); expect(levelFor(border * 1.2, level)).toBe(0);
  });
  it('thins a surface between the vertices it has, and stays close to it', async () => {
    await MeshoptSimplifier.ready; const g: BufferGeometry = new TorusKnotGeometry(1, .3, 160, 24), whole = g.index!.count;
    for (const level of [1, 2]) { const few = thin(g, level, MeshoptSimplifier); expect(few.count).toBeLessThan(whole * (LEVELS[level]!.keep + .05)); expect(few.count).toBeGreaterThan(300); expect(Math.max(...few.array)).toBeLessThan(g.attributes.position!.count); expect(thin(g, level, MeshoptSimplifier)).toBe(few); }
    expect(g.index!.count).toBe(whole);
  });
});

describe('the model of an athlete', () => {
  it('has three joints in each finger of both hands, and vertices that follow them', async () => {
    const root = await model(), used = new Set<string>(), human = (root.userData.human ?? skins(root)[0]?.userData.human) as { fingers?: { open: unknown[]; grip: unknown[] } } | undefined;
    expect(human?.fingers?.open).toHaveLength(15); expect(human?.fingers?.grip).toHaveLength(15);
    root.traverse(o => { if (!(o instanceof Mesh)) return; const { skinIndex: at, skinWeight: w } = o.geometry.attributes; if (!at || !w) return; for (let i = 0; i < at.count; i++) { let sum = 0; for (let k = 0; k < 4; k++) { const s = w.getComponent(i, k); sum += s; if (s > .2) used.add(String(at.getComponent(i, k))); } expect(Math.abs(sum - 1)).toBeLessThan(.02); } });
    // Nineteen joints of the game, twelve helpers, then the fingers.
    for (let b = 31; b < 61; b++) expect(used.has(String(b)), 'bone ' + b).toBe(true);
  });
  it('has a WebP twin for every picture that phones read compressed', () => {
    for (const name of phonePictures) for (const kind of ['webp', 'ktx2']) expect(existsSync(join(import.meta.dirname, '../public/models/human', `${name}.${kind}`)), `${name}.${kind}`).toBe(true);
  });
});

describe('see-through figures', () => {
  it('have their shaders made before the first fade, one a picture, and look as before', () => {
    const scene = new Scene(), markers = new SeatMarkers(scene), body = new Mesh(new BoxGeometry(), new MeshStandardMaterial()), root = new Group().add(body), used: number[] = [], camera = new PerspectiveCamera(); let seen = false;
    const programs: { isReady(): boolean; getUniforms(): unknown }[] = [], info = { programs } as never; let ready = false;
    markers.prepare({ info, compile: () => { seen = body.material.transparent; for (const n of [0, 1]) programs.push({ isReady: () => ready, getUniforms: () => used.push(n) }); return new Set() } } as never, camera, [root]);
    expect(seen).toBe(true); expect(body.material.transparent).toBe(false); expect(body.material.opacity).toBe(1);
    const picture = () => markers.update([{ id: 's1', side: 'near', figure: { root } }], 's1', null, new Vector3(0, 5, 9), []);
    picture(); expect(used).toEqual([]); ready = true; picture(); expect(used).toEqual([0]); picture(); picture(); expect(used).toEqual([0, 1]);
  });
});

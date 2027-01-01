/**
 * Writes a Blender scene of an athlete: the meshes of the game's model with their pictures, its sixty-one bones as an
 * armature with the same weights, the racket in the hand, and a lit turntable camera. For looking, posing and as the target
 * of a retargeted capture (see retarget.mjs); the game itself reads only the GLB files.
 * Usage: BLENDER=<blender executable> node scripts/characters/human/blend.mjs <athlete|id of the roster> <out.blend> [turntable.png]
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const [id, out, picture = ''] = process.argv.slice(2), root = resolve(import.meta.dirname, '../../..');
if (!out) throw new Error('usage: blend.mjs <athlete|id> <out.blend> [turntable.png]');
const file = join(root, 'public/models', id === 'athlete' ? 'athlete.glb' : `roster/${id}.glb`), bytes = readFileSync(file), data = { id, pictures: join(root, 'public/models/human').replaceAll('\\', '/'), parts: [], bones: [] };
const vite = await createServer({ root, configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
try {
  const load = path => vite.ssrLoadModule(path), { parseSimulationTemplate, createSimulationFigure } = await load('/src/simulation/SimulationFigure.ts');
  const { PlayerController } = await load('/src/player/PlayerController.ts'), { GameEvents } = await load('/src/game/GameEvents.ts'), { ShuttleController } = await load('/src/shuttle/ShuttleController.ts');
  const parse = () => parseSimulationTemplate(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)), model = await parse(), events = new GameEvents();
  const figure = await createSimulationFigure(await parse(), new PlayerController('kai', 'near'), new ShuttleController(events), events, () => .5);
  let skeleton; figure.root.traverse(o => { skeleton ??= o.skeleton; });
  data.bones = skeleton.bones.map((b, i) => ({ name: b.name.replace(/^bone_/, ''), at: skeleton.boneInverses[i].elements.slice(12, 15).map(x => -x) }));
  data.rest = model.userData.human.rest; model.updateMatrixWorld(true);
  model.traverse(o => {
    if (!o.isMesh || o.name === 'Shadow' || o.parent.name === 'Forearm_L' && o.name.startsWith('SkinGrip') || o.parent.name === 'Forearm_R' && o.name.startsWith('SkinOpen')) return;
    const g = o.geometry, a = g.attributes, m = o.material, list = (x, n) => x && Array.from({ length: x.count * n }, (_, i) => x.getComponent(Math.floor(i / n), i % n)); let top = o; while (top.parent !== model && top.parent) top = top.parent;
    data.parts.push({ name: `${o.parent.name}_${o.name}`, group: top.name, at: list(a.position, 3), uv: list(a.uv, 2), colour: a.color && list(a.color, Math.min(3, a.color.itemSize)), joints: list(a.skinIndex, 4), weights: list(a.skinWeight, 4), index: g.index ? [...g.index.array] : null,
      material: { name: m.name, colour: m.color?.toArray() ?? [1, 1, 1], rough: m.roughness ?? 1, cut: m.alphaTest ?? 0, maps: m.userData.maps ?? {} } });
  });
} finally { await vite.close(); }
const folder = mkdtempSync(join(tmpdir(), 'athlete-')), json = join(folder, 'athlete.json');
try {
  writeFileSync(json, JSON.stringify(data));
  const run = spawnSync(process.env.BLENDER ?? 'blender', ['--background', '--factory-startup', '--python-exit-code', '1', '--python', join(import.meta.dirname, 'blend.py'), '--', json, resolve(out), picture && resolve(picture)], { encoding: 'utf8' });
  if (run.status !== 0) throw new Error(run.error?.message ?? run.stdout + run.stderr);
  console.log(run.stdout.split('\n').filter(l => /^(saved|parts|render)/.test(l)).join('\n'));
} finally { rmSync(folder, { recursive: true }); }

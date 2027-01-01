// Dresses CC0 MakeHuman bodies on the game's joints and writes public/models. Usage: node build.mjs [id…]; see README.md.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compress } from '../../compress-glb.mjs';
import { REST, athletic, dense, drawn, fit, followed, move } from './body.mjs';
import { glasses, headband, helmet, press, skull } from './extras.mjs';
import { grow } from './hair.mjs';
import { GEAR, LOOKS } from './looks.mjs';
import { rounded } from './subdivide.mjs';
import { bodyFaces, bodyQuads, bodyUv, joints, shape, wear, weights } from './mh.mjs';
import { BONES, FINGERS, FINGER_AT, build, centre, compact, cross, cut, dominant, filter, islands, join, smooth, unit } from './mesh.mjs';
import { racket } from './racket.mjs';
import { refine } from './rig.mjs';
import { armhole, evenRim, trimmedOff, waisted, sheet, fall, finer, iron, letOut, level, openings, over, shirtCut, shortsCut, eased, turnedIn } from './tailor.mjs';

// The exporter wants the browser's reader.
globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then(x => { this.result = x; this.onloadend?.(); }); } };
/** Folder for the data of the face painters; only then is it written. */
const HEADS = process.env.HEADS;
const out = path(fileURLToPath(new URL('../../../', import.meta.url)), 'public/models');
const V = (...a) => new T.Vector3(...a), dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])), bodyBind = weights.map(dense), WHITE = 0xffffff;

/** One render mesh; `paint(triangle)` gives its colour. A rigid mesh follows its joint without bones. */
function mesh(m, material, name, { paint, shade, lay = p => [p[6], p[7]], rigid = false, fingers = null } = {}) {
  if (!m.f.length) return null;
  const at = [], n = [], uv = [], rgb = [], ids = [], ks = [], index = [], seen = new Map();
  for (const t of m.f) {
    const c = paint?.(t.map(i => m.v[i])), col = c === undefined ? null : new T.Color(c);
    for (const i of t) {
      const key = i + '/' + c; let id = seen.get(key);
      if (id === undefined) {
        seen.set(key, id = seen.size); const p = m.v[i];
        at.push(...p.slice(0, 3)); n.push(...unit(p.slice(3, 6))); const [u, w] = lay(p); uv.push(u, 1 - w); if (col) { const k = shade?.(p, i) ?? 1; rgb.push(col.r * k, col.g * k, col.b * k); }
        const row = p.slice(8, 8 + BONES.length).map((k, b) => [k, b]);
        if (fingers) { const hand = row[BONES.indexOf('hand' + fingers)], part = p.slice(8 + BONES.length), all = hand[0]; part.forEach((k, f) => { const w = Math.min(hand[0], k); hand[0] -= w; row.push([w, FINGER_AT[fingers] + f]); }); if (hand[0] < all * .01) hand[0] = 0; }
        const best = row.sort((a, b) => b[0] - a[0]).slice(0, 4), sum = best.reduce((s, [k]) => s + k, 0) || 1;
        ids.push(...best.map(([k, b]) => k ? b : 0)); // Bytes that add up to 255 exactly: anything else would move the vertex.
        const part = best.map(([k]) => Math.round(k / sum * 255)); part[0] += 255 - part.reduce((s, k) => s + k, 0); ks.push(...part);
      }
      index.push(id);
    }
  }
  const g = new T.BufferGeometry().setIndex(index), set = (k, a, size) => g.setAttribute(k, new T.Float32BufferAttribute(a, size));
  set('position', at, 3); set('normal', n, 3); set('uv', uv, 2); if (rgb.length) set('color', rgb, 3);
  if (!rigid) { g.setAttribute('skinIndex', new T.Uint8BufferAttribute(ids, 4)); g.setAttribute('skinWeight', new T.Uint8BufferAttribute(ks, 4, true)); }
  const o = new T.Mesh(g, material); o.name = name; return o;
}
/** The head has a picture of its own, in which the face gets most of the room. Insides of mouth and eye sockets share a dark corner; the opposite corner stays white for what the wardrobe joins to the skin. */
export function headUv(p) {
  const [u, v] = [p[6], p[7]]; if (u < .63 || v < .135 || v > .83) return [.997, .003];
  const d = v - .48, w = Math.abs(d); return [u < .765 ? .01 + (u - .635) / .13 * .15 : .16 + (u - .765) / .2 * .83, .5 + Math.sign(d) * (w < .16 ? w * 2.5 : .4 + (w - .16) * .53)];
}
/** The browser alone loads the textures, files of public/models/human named in `maps`: src/player/HumanTextures.ts. */
function finish(name, maps, o = {}) { const m = new T.MeshStandardMaterial({ name, roughness: .8, metalness: 0, ...o }); m.userData = { maps }; return m; }

/** Points across a stroke, close enough to follow the folds. */
const ACROSS = [-1, -.6, -.2, .2, .6, 1];
/** Thick strokes of one colour laid on the front (`z` 1) or back (-1) of a surface. */
function strokes(surface, lines, width, z, paint, material, name) {
  const probe = mesh(surface, new T.MeshBasicMaterial({ side: T.DoubleSide }), ''), { position, skinIndex, skinWeight } = probe.geometry.attributes, ray = new T.Raycaster(), parts = [];
  for (const line of lines) {
    const pts = [line[0]], v = [], f = [];
    for (let i = 1; i < line.length; i++) { const steps = Math.ceil(dist(line[i - 1], line[i]) / .004); for (let k = 1; k <= steps; k++) pts.push(line[i - 1].map((q, a) => q + (line[i][a] - q) * k / steps)); }
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = dist(a, b) || 1;
      for (const q of ACROSS) {
        ray.set(V(p[0] - (b[1] - a[1]) / l * q * width / 2, p[1] + (b[0] - a[0]) / l * q * width / 2, z * .5), V(0, 0, -z));
        const [hit] = ray.intersectObject(probe); if (!hit) throw new Error(name + ' misses the shirt');
        const near = [hit.face.a, hit.face.b, hit.face.c].sort((x, y) => hit.point.distanceTo(V().fromBufferAttribute(position, x)) - hit.point.distanceTo(V().fromBufferAttribute(position, y)))[0], row = new Array(BONES.length).fill(0);
        for (let k = 0; k < 4; k++) row[skinIndex.getComponent(near, k)] += skinWeight.getComponent(near, k);
        const up = hit.face.normal.clone(); if (up.z * z < 0) up.negate();
        v.push([...hit.point.addScaledVector(up, .0017).toArray(), ...up.toArray(), 0, 0, ...row]);
      }
      const W = ACROSS.length; if (i) for (let o = i * W; o < i * W + W - 1; o++) f.push([o - W, o - W + 1, o], [o - W + 1, o + 1, o]);
    });
    const facing = f.reduce((s, t) => { const [a, b, c] = t.map(i => v[i]); return s + cross(b.slice(0, 3).map((x, i) => x - a[i]), c.slice(0, 3).map((x, i) => x - a[i]))[2]; }, 0); if (facing * z < 0) f.forEach(t => t.reverse());
    parts.push({ v, f });
  }
  return mesh(join(...parts), material, name, { paint: () => paint });
}
/** Parts of one material drawn in one go. */
const oneMesh = (name, ...parts) => { const some = parts.filter(Boolean); if (!some.length) return null; const m = new T.Mesh(mergeGeometries(some.map(p => p.geometry)), some[0].material); m.name = name; return m; };
const DIGITS = { 0: [[-1, 2], [1, 2], [1, -2], [-1, -2], [-1, 2]], 1: [[-.6, 1.3], [.3, 2], [.3, -2]], 5: [[1, 2], [-1, 2], [-1, .3], [.6, .3], [1, -.2], [1, -1.6], [.6, -2], [-1, -2]], 7: [[-1, 2], [1, 2], [-.3, -2]], 9: [[1, .1], [-1, .1], [-1, 2], [1, 2], [1, -2], [-.9, -2]] };
const digits = (text, h, y) => [...text].map((d, i) => DIGITS[d].map(([a, b]) => [-(a * h * .22 + (i - (text.length - 1) / 2) * h * .72), y + b * h / 4]));
/** Faces of the shirt, or of the trousers, in a garment file that holds both. */
const half = which => w => {
  const find = islands(w.faces, w.at.length), hi = new Map(), lo = new Map();
  for (const { c } of w.faces) for (const [i] of c) { const r = find(i), y = w.at[i][1]; hi.set(r, Math.max(hi.get(r) ?? -99, y)); lo.set(r, Math.min(lo.get(r) ?? 99, y)); }
  return ({ c }) => { const r = find(c[0][0]); return which === 'top' ? hi.get(r) > 4 : hi.get(r) < 3 && hi.get(r) - lo.get(r) > 4; };
};
const whole = p => build(p.at, p.uv, p.faces, p.bind);
/** The same surface with about `count` triangles: flat parts give theirs up, the folds and the places in `keep` hold on to them. */
const fewer = (m, count, keep, error = .01) => { keep ??= () => false; const [few] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(m.f.flat()), new Float32Array(m.v.flatMap(p => p.slice(0, 3))), 3, new Float32Array(m.v.flatMap(p => p.slice(3, 6))), 3, [.02, .02, .02], new Uint8Array(m.v.map(p => +keep(p))), Math.min(count, m.f.length) * 3, error, ['LockBorder']), f = []; for (let i = 0; i < few.length; i += 3) f.push([few[i], few[i + 1], few[i + 2]]); return compact({ v: m.v, f }); };

export function character(id, look = LOOKS[id]) {
  const figure = drawn(look.wide), paints = { ...GEAR, ...look.kit }, at = shape(look.shape), j = joints(at);
  let low = 99, top = -99; for (const { c } of bodyFaces) for (const [i] of c) { low = Math.min(low, at[i][1]); top = Math.max(top, at[i][1]); }
  const pose = grip => { const M = fit(j, top, low, grip); return { M, at: at.map((p, i) => move(p, weights[i], M)) }; };
  const open = pose(''), fists = { L: pose('L'), R: pose('R') };
  const piece = (kind, name, pick) => { const w = wear(kind, name, at), follow = followed(w); return { ...w, faces: pick ? w.faces.filter(pick(w)) : w.faces, at: w.at.map((p, i) => move(p, follow[i], open.M)), bind: follow.map(dense) }; };
  const scene = new T.Scene(), node = (name, ...ms) => { const g = new T.Group(); g.name = name; g.add(...ms.filter(Boolean)); scene.add(g); };
  scene.name = 'Court_Roster_' + id;
  scene.userData = { gameReady: true, rosterId: id, sourceRevision: 3, human: { rest: look.plain ? REST : figure, stature: look.stature ?? 1, ...(!look.plain && { fingers: { open: open.M.fingers(), grip: fists.L.M.fingers() } }) }, ...(look.kit && { gearPaints: look.kit }) };
  const skinMaps = { map: 'skin-' + look.skin, normalMap: 'skin-normal', roughnessMap: 'skin-rough' }, camo = look.camo && { map: 'camo' }, fabric = look.knit ? 'knit' : look.camo ? 'jacket' : look.top.startsWith('female') ? 'shirt-female' : 'shirt-male';
  const tone = look.tone ?? WHITE, skin = finish('Skin', skinMaps, { roughness: 1, color: tone }), trim = finish('Trim', {}, { vertexColors: true }), short = finish('Shorts', camo || { normalMap: 'cloth-normal' }, { vertexColors: true, roughness: .84, side: T.DoubleSide });
  const jacket = finish('Jacket', { normalMap: fabric + '-normal', aoMap: fabric + '-ao', ...camo }, { color: look.shirt, vertexColors: true, roughness: .86, side: T.DoubleSide });
  const shoe = finish('Shoes', { map: 'shoe', normalMap: 'shoe-normal' }, { vertexColors: true, roughness: .55 }), sock = finish('Sock', { normalMap: 'cloth-normal' }, { vertexColors: true, roughness: .95 });

  // Clothes: the close garments of the pack, let out to a sports cut. `hangs` are the ones the players wear.
  const rough = piece('clothes', look.top, half('top')), hangs = !camo && !look.plain, seed = Object.keys(LOOKS).indexOf(id) + 1;
  // Shorts, widened from close trousers; or the trousers themselves.
  let pants = piece('clothes', 'male_casualsuit06', half('bottom')); const hemY = look.trousers ? 0 : .325;
  if (!look.trousers) {
    smooth(pants.at, pants.faces, 9, .6, p => p[1] > .5);
    for (const p of pants.at) if (p[1] < .47) { const t = Math.min(1, (.47 - p[1]) / (.47 - hemY)), side = Math.sign(p[0]) || 1, cx = .052 + .004 * t, k = 1.07 + (look.hips ?? .38) * t ** .7; p[0] = Math.max(.0015, cx + (p[0] * side - cx) * k) * side; p[2] *= k; } else { const k = 1.07 - .19 * Math.min(1, (p[1] - .47) / .055); p[0] *= k; p[2] *= k; }
  }
  // The picture corners keep where the cloth was cut, so that the stripe follows the folds.
  if (hangs) { const sleek = iron(pants, 30); pants = { ...sleek, at: sleek.at.map((p, i) => p[1] > .5 ? pants.at[i] : p) }; const f = finer({ ...pants, uv: pants.at.map(p => [p[0], p[2]]), faces: pants.faces.map(({ c }) => ({ c: c.map(([i]) => [i, i]) })) }); pants = letOut(iron({ ...f, faces: f.faces.filter(({ c }) => c.some(([i]) => f.at[i][1] > hemY - .02)) }, 6), shortsCut({ seed, hem: hemY, waist: .47 })); }
  // The long jacket is one piece with its shirt; it only needs an even pull at the armpits.
  let shirt = camo ? finer(rough) : rough; if (camo) shirt.bind = eased(shirt, 14, i => shirt.at[i][1] > .56 && shirt.at[i][1] < .78);
  const tail = look.top.startsWith('female') ? .478 : .466;
  if (hangs) {
    const all = iron(finer(iron(rough, 14)), 10), even = { ...all, faces: all.faces.filter(({ c }) => c.some(([i]) => all.at[i][1] > .478 || Math.abs(all.at[i][0]) > .13)) }, sleeve = i => even.bind[i].reduce((t, w, b) => /^(arm|fore|twist|hand)/.test(BONES[b]) ? t + w : t, 0), trunk = i => sleeve(i) < .3, soft = smooth(even.at.map(p => [...p]), even.faces, 16, .6), hemOf = openings(even).sort((a, b) => a.mid[1] - b.mid[1])[0];
    // The source folds its hem up inside; that flap is left out and the new hem falls straight.
    // A sharp crease in the armpit would turn inside out as the arm goes up.
    even.at.forEach((p, i) => { const arm = sleeve(i), k = Math.min(1, arm / .06) * Math.min(1, Math.max(0, (.85 - arm) / .3)) * Math.min(1, Math.max(0, (.775 - p[1]) / .03)); soft[i].forEach((q, a) => { p[a] += (q - p[a]) * k; }); });
    shirt = letOut(fall(sheet(even, .50, .655, trunk), .540, trunk), shirtCut({ seed, arm: sleeve })); shirt = level(shirt, hemOf, tail, .60, trunk); if (!look.top.startsWith('female')) shirt = waisted(shirt, trunk, tail); shirt = over(shirt, pants, .0062, (p, i) => p[1] < .56 && trunk(i));
    shirt.bind = eased(shirt, 16, i => sleeve(i) > .001 || shirt.at[i][1] < .74);
    if (look.tank) {
      const isSleeve = shirt.at.map((_, i) => sleeve(i)); shirt = { ...shirt, faces: shirt.faces.filter(({ c }) => c.some(([i]) => isSleeve[i] < .6)) };
      shirt = trimmedOff(shirt, (p, i) => p[1] < .672 ? (.45 - isSleeve[i]) * .05 : armhole(p));
      // What is left of the sleeves hangs on by nothing.
      const root = islands(shirt.faces, shirt.at.length), size = new Map(); for (const { c } of shirt.faces) { const g = root(c[0][0]); size.set(g, (size.get(g) ?? 0) + 1); }
      const [main] = [...size].sort((a, b) => b[1] - a[1])[0]; shirt.faces = shirt.faces.filter(({ c }) => root(c[0][0]) === main);
      shirt = evenRim(shirt, ({ mid }) => Math.abs(mid[0]) > .06 && mid[1] < .775, (row, near) => {
        // A sleeveless shirt hangs from the shoulder: a raised arm pulls its edge along only a little.
        const out = [...row]; for (const side of ['L', 'R']) for (const b of ['arm', 'fore', 'twist', 'hand']) { const q = out[BONES.indexOf(b + side)] * .6 * near; out[BONES.indexOf(b + side)] -= q; out[BONES.indexOf('clav' + side)] += q * .5; out[BONES.indexOf('torso')] += q * .5; } return out;
      });
    }
  }
  // A raised thigh pushes the tail of the shirt up with it: down there the shirt follows the shorts it lies on.
  if (hangs) {
    const lap = [...new Set(pants.faces.flatMap(({ c }) => c.map(([i]) => i)))];
    shirt.bind = shirt.at.map((p, i) => {
      const sleeve = shirt.bind[i].reduce((t, w, b) => /^(arm|fore|twist|hand)/.test(BONES[b]) ? t + w : t, 0), k = .95 * Math.min(1, Math.max(0, (.535 - p[1]) / .06)) * Math.max(0, 1 - 2 * sleeve); if (!k) return shirt.bind[i];
      const close = lap.map(q => [Math.exp(-((dist(pants.at[q], p) / .032) ** 2)), q]).filter(([w]) => w > .02), sum = close.reduce((t, [w]) => t + w, 0) || 1;
      return shirt.bind[i].map((w, b) => w * (1 - k) + k * close.reduce((t, [w, q]) => t + pants.bind[q][b] * w, 0) / sum);
    });
  }
  // The pull runs on evenly along the tail, or its edge would be torn into teeth.
  if (hangs) shirt.bind = eased(shirt, 40, i => shirt.at[i][1] < .56 && Math.abs(shirt.at[i][0]) < .125);
  let hung = camo ? fewer(whole(shirt), 11000) : whole(shirt);
  if (!camo && !hangs) for (const p of hung.v) if (Math.abs(p[0]) < .115 || p[1] > .7) { const ease = .002 + .006 * Math.min(1, Math.max(0, (.66 - p[1]) / .2)); p[0] += p[3] * ease; p[2] += p[5] * ease; }
  // Trim runs round the collar and the ends of the sleeves.
  const holes = openings(shirt), ends = holes.filter(({ mid }) => mid[1] > .775 || Math.abs(mid[0]) > (look.tank ? .06 : .10)), sides = list => list.flatMap(({ pairs }) => pairs.map(e => e.map(i => shirt.at[i])));
  // Other people wear whatever the pack has, where one opening can run from the collar down the front.
  const rim = hangs ? sides(ends) : sides(holes).filter(([r]) => r[1] > .775 && Math.abs(r[0]) < .075 || Math.abs(r[0]) > .11 && r[1] < .74);
  const near = (p, [a, b]) => { const d = b.map((q, i) => q - a[i]), k = Math.min(1, Math.max(0, d.reduce((s, q, i) => s + q * (p[i] - a[i]), 0) / (d.reduce((s, q) => s + q * q, 0) || 1))); return dist(p, a.map((q, i) => q + d[i] * k)); };
  const wave = p => p[1] - (.514 + .021 * Math.sin(Math.atan2(p[0], p[2]) + .5));
  const hem = p => .0085 - rim.reduce((s, e) => Math.min(s, near(p, e)), 9), trimmed = c => !camo && hem(centre(c)) > 0;
  if (hangs) hung = fewer(hung, 7600, p => hem(p) > -.007 || p[1] < .60 && p[1] > .46 && Math.abs(wave(p) - .002) < .017 || p[1] < .53 && p[5] > .1); // The front of the tail stays dense: prints of the wardrobe lie on it.
  // The sleeve is set in along a clean seam, where the arm takes over from the shoulder.
  const reach = (p, side) => ['arm', 'fore', 'twist', 'hand'].reduce((s, b) => s + p[8 + BONES.indexOf(b + side)], 0) - .5;
  let cloth = hung; for (const side of ['L', 'R']) cloth = cut(cloth, (x, y, z, p) => reach(p, side)); if (!camo) cloth = cut(cloth, (x, y, z) => hem([x, y, z]));
  // Hem, cuffs and collar are turned in, so their edges have thickness.
  if (hangs) cloth = join(cloth, turnedIn(cloth, p => hem(p) > .0083 || Math.abs(p[1] - tail) < 1e-5, p => {
    const side = Math.abs(p[0]) > .10 && p[1] > .6 ? Math.sign(p[0]) : 0, up = p[1] > .775 ? [0, -.005, 0] : side ? [-side * .0035, .0045, 0] : [0, .006, 0]; return up.map((u, k) => p[k] + u - p[3 + k] * .0026);
  }));
  const part = c => { for (const side of ['L', 'R']) if (c.reduce((s, p) => s + reach(p, side), 0) > 0) { const d = dominant(c); return /^(fore|twist|hand)/.test(d) ? d : 'arm' + side; } return 'torso'; };
  let printed = null, banded = c => { const h = wave(centre(c)); return h < .013 && h > -.009; };
  if (paints.print !== null) {
    // Loose cloth folds over anything laid on it, so there the band is cut into the shirt itself.
    if (hangs) for (const o of [.013, 0, -.009]) cloth = cut(cloth, (x, y, z) => wave([x, y, z]) - o);
    let m = filter(cloth, c => part(c) === 'torso' && centre(c)[1] < .58);
    if (!hangs) for (const o of [.013, 0, -.009]) m = cut(m, (x, y, z) => wave([x, y, z]) - o);
    m = filter(m, banded);
    printed = mesh({ v: m.v.map(p => p.map((q, i) => i < 3 ? q + p[3 + i] * (hangs ? 0 : .0009) : q)), f: m.f }, trim, 'Print', { paint: c => wave(centre(c)) > 0 ? paints.print : paints.printEdge });
  }
  const chest = filter(cloth, c => part(c) === 'torso'), marks = camo ? [.735, .70, .665, .63, .595].map(y => strokes(chest, [[[.004, y], [.010, y]]], .006, 1, 0x2c3324, trim, 'Button')) : look.knit || look.plain ? [] : [strokes(chest, digits(look.number, .085, .665), .0125, -1, paints.tick, trim, 'Number'), strokes(chest, [[[.030, .722], [.038, .712], [.056, .735]]], .0055, 1, paints.tick, trim, 'Mark')];
  // Some shirts of the wardrobe take the band off, so the shirt goes on behind it, a hair further in.
  const inlaid = c => hangs && printed && part(c) === 'torso' && banded(c), behind = m => ({ v: m.v.map(p => p.map((q, i) => i < 3 ? q - p[3 + i] * .0006 : q)), f: m.f });
  const jersey = (test, name) => mesh(join(filter(cloth, c => test(part(c)) && !trimmed(c) && !inlaid(c)), behind(filter(cloth, c => test(part(c)) && !trimmed(c) && inlaid(c)))), jacket, name, { paint: () => WHITE });
  const border = (test, name) => mesh(filter(cloth, c => test(part(c)) && trimmed(c)), trim, name, { paint: () => look.cuff ?? paints.trim });

  // Skin. The shirt hides what is under it; its file also hides the legs, for the jeans that came with it.
  const under = p => look.tank && p[1] > .655 && (armhole(p) < .034 || p[1] > .765); // Skin that a sleeveless shirt leaves bare.
  // Bringing the arms down from the pose of the source folds the shoulder; bare shoulders are evened out, in shape and in the pull of the bones.
  let skinBind = bodyBind;
  if (look.tank) {
    const S = REST.S, near = p => Math.min(1, Math.max(0, (.074 - dist([Math.abs(p[0]), p[1], p[2]], [S[0] + .004, S[1] - .022, S[2]])) / .034)), body = { at: open.at, faces: bodyFaces, bind: bodyBind }, even = iron({ at: smooth(open.at.map(p => [...p]), bodyFaces, 3, .5), faces: bodyFaces }, 14).at;
    skinBind = eased(body, 9, i => near(open.at[i]) > 0);
    open.at = open.at.map((p, i) => { const k = near(p); return k ? p.map((q, a) => q + (even[i][a] - q) * k) : p; });
  }
  const bare = bodyFaces.filter(f => !f.c.some(([i]) => shirt.hidden.has(i) && open.at[i][1] > .47 && !under(open.at[i]))), plainSkin = p => build(p.at, bodyUv, bare, skinBind),
    // Where the camera comes close, the face and the hands, the skin is rounded off and then thinned where it is flat.
    shown = bodyQuads.filter(q => !q.some(([i]) => shirt.hidden.has(i) && open.at[i][1] > .47 && !under(open.at[i]))), hairless = open.at.map(p => p), close = q => { const own = b => q.every(([i]) => skinBind[i][BONES.indexOf(b)] > .5), c = q.reduce((s, [i]) => s.map((x, k) => x + hairless[i][k] / q.length), [0, 0, 0]); return own('handL') || own('handR') || own('head') && c[1] > .80 && (c[2] > .012 || Math.abs(c[0]) > .035 && c[2] > -.03 && c[1] < .895); },
    skinOf = look.plain ? plainSkin : p => { const r = rounded({ at: p.at, uv: bodyUv, quads: shown, bind: skinBind }, close); // The head is one stiff piece; the skin that joins it there hangs on nothing else, or the seam would open as the head turns.
      const H = BONES.indexOf('head'); return build(r.at, r.uv, r.faces, r.bind.map(w => w[H] > .985 ? w.map((_, b) => +(b === H)) : w)); }, HEAD = 8 + BONES.indexOf('head');
  const neat = m => {
    if (look.trousers) return m;
    const cutUp = cut([.300, .306, .312, .318, .326, .336, .346, .366].reduce((c, h) => cut(c, (x, y) => y - h), m), (x, y) => y - (REST.ankle[1] + .055));
    // Where the thigh goes up into the shorts it is a little thinner, so that it never comes through the cloth. It goes on well inside, for a raised thigh lets one look in.
    return { f: cutUp.f, v: cutUp.v.map(p => { if (p[1] < .3001 || p[1] > .3661) return p; const q = [...p], of = side => ['leg', 'knee'].reduce((s, b) => s + p[8 + BONES.indexOf(b + side)], 0), cx = (of('L') > of('R') ? 1 : -1) * .056, k = 1 - .13 * Math.min(1, (p[1] - .300) / .018) - .22 * Math.min(1, Math.max(0, (p[1] - .326) / .030)); q[0] = cx + (p[0] - cx) * k; q[2] *= k; return q; }) };
  };
  // A sleeve hides the arm but for the last centimetres before its end.
  const bareArm = p => !hangs || look.tank || ends.every(({ mid }) => { if (Math.abs(mid[0]) < .10 || mid[0] * p[0] < 0) return true; const from = [Math.sign(mid[0]) * .095, .745, -.01], way = unit(mid.map((x, i) => x - from[i])); return p.reduce((s, x, i) => s + (x - mid[i]) * way[i], 0) > -.022; });
  const body = neat(skinOf(open)), isHead = c => c.every(p => p[HEAD] > .985), on = (m, test) => filter(m, c => !isHead(c) && test(dominant(c), centre(c)));
  node('Torso', jersey(d => d === 'torso', 'Jersey'), oneMesh('Print', printed, ...marks, border(d => d === 'torso', 'Collar')), mesh(on(body, (d, p) => /^(torso|head|clav)/.test(d) && (p[1] > (hangs ? .765 : .6) || under(p))), skin, 'SkinNeck'));

  const stripe = p => Math.abs(p[7] + .002) - .0125, outer = p => !look.trousers && Math.abs(p[6]) > .060;
  let legs = hangs ? fewer(whole(pants), 4600, p => outer(p) && stripe(p) < .010) : whole(pants); if (camo) for (const p of legs.v) { p[6] = Math.atan2(p[0], p[2]) * .12; p[7] = p[1] * 1.6; }
  const mean = c => c[0].map((x, i) => (x + c[1][i] + c[2][i]) / 3), spread = hangs ? { lay: p => [Math.atan2(p[6], p[7]) * .8, p[1] * 8] } : {};
  if (!look.trousers) {
    legs = filter(cut(legs, (x, y) => y - hemY), c => centre(c)[1] > hemY);
    const flankOf = c => outer(mean(c));
    let flanks = cut(filter(legs, flankOf), (x, y, z, p) => p[7] + .002); for (const o of [0, .004]) flanks = cut(flanks, (x, y, z, p) => stripe(p) - o);
    legs = join(filter(legs, c => !flankOf(c)), flanks);
    // The hem is folded under too.
    const under = turnedIn(legs, p => Math.abs(p[1] - hemY) < 1e-5, p => { const cx = Math.sign(p[0]) * .056; return [cx + (p[0] - cx) * .93, p[1] + .006, p[2] * .93]; });
    for (const p of under.v) p[7] += 5; // Plain cloth: the stripe is only on the outside.
    legs = join(legs, under);
  }
  const shortPaint = c => { const p = mean(c), s = stripe(p); return camo ? paints.shorts : !outer(p) || s > .004 ? paints.shorts : s < 0 ? paints.side : paints.sideEdge; };
  const leg = (...ds) => mesh(filter(legs, c => ds.includes(dominant(c))), short, 'Shorts', { paint: shortPaint, ...spread });
  node('ShortsHip', mesh(filter(legs, c => !/^(leg|knee|ankle)/.test(dominant(c))), short, 'Shorts', { paint: shortPaint, ...spread }));

  // Shoes stand on y = 0. Their socks have a corner of the texture to themselves.
  const shoes = piece('clothes', 'shoes05'), sole = Math.min(...shoes.at.map(p => p[1])), ankle = REST.ankle[1];
  for (const p of shoes.at) if (p[1] < ankle) p[1] = (p[1] - sole) * ankle / (ankle - sole);
  const foot = whole(shoes), isSock = c => c.every(p => p[6] > .75 && p[7] < .16), sockTop = Math.max(...foot.v.map(p => p[1])), rings = [.012, .018, .024, .030].map(d => sockTop - d);
  let socks = filter(foot, isSock), upper = filter(foot, c => !isSock(c)); for (const r of rings) socks = cut(socks, (x, y) => y - r);
  const heel = p => p[2] + .030, flank = p => p[1] > .014 ? .010 - Math.abs(p[2] - .028 - (p[1] - .03) * .9) : -1; upper = cut(cut(upper, (...p) => heel(p)), (...p) => flank(p));
  const sockPaint = c => { const y = centre(c)[1]; return y < rings[0] && y > rings[1] || y < rings[2] && y > rings[3] ? (look.kit ? paints.shorts : 0x1c4fa8) : 0xf2f4f7; };
  const shoePaint = c => { const p = centre(c); return p[1] < .014 ? paints.upper : heel(p) < 0 ? paints.heel : flank(p) > 0 && c[0][4] < .72 ? paints.accent : paints.upper; };

  const handy = m => look.plain ? m : fewer(m, 5200, null, .0015);
  for (const side of ['L', 'R']) {
    const mine = m => filter(m, c => centre(c)[0] > 0 === (side === 'L')), arm = d => d === 'arm' + side, lower = d => ['fore', 'twist', 'hand'].some(b => d === b + side), calf = p => p[1] < .366 && p[1] > sockTop - .012;
    const sleeve = jersey(arm, 'Sleeve');
    if (look.sleeve !== undefined) { const c = sleeve.geometry.attributes.color, k = new T.Color(look.sleeve); sleeve.material = trim; for (let i = 0; i < c.count; i++) c.setXYZ(i, k.r, k.g, k.b); }
    node('Arm_' + side, sleeve, border(arm, 'Cuff'), mesh(on(body, (d, p) => arm(d) && bareArm(p)), skin, 'SkinArm'));
    // Two hands: open for the free side, a fist for the racket. src/player/HumanBody.ts keeps the one this player needs.
    node('Forearm_' + side, mesh(handy(on(body, lower)), skin, 'SkinOpen', { fingers: look.plain ? null : side }), mesh(handy(on(skinOf(fists[side]), lower)), skin, 'SkinGrip', { fingers: look.plain ? null : side }), jersey(lower, 'LongSleeve'), border(lower, 'LongCuff'));
    node('Leg_' + side, leg('leg' + side), look.trousers ? null : mesh(on(body, (d, p) => d === 'leg' + side && calf(p)), skin, 'SkinThigh'));
    const cloths = look.trousers ? leg('knee' + side, 'ankle' + side) : null; if (cloths) cloths.name = 'Trousers';
    node('Shin_' + side, mesh(mine(socks), sock, 'Sock', { paint: sockPaint }), cloths, look.trousers ? null : mesh(on(body, (d, p) => d === 'knee' + side && calf(p)), skin, 'SkinCalf'));
    node('Shoe_' + side, mesh(mine(upper), shoe, 'Shoe', { paint: shoePaint, shade: p => .72 + .28 * Math.min(1, p[1] / .022), rigid: true }));
  }

  // Head: plain skin comes first, then eyes, brows, lashes and hair.
  const face = look.plain ? filter(body, isHead) : fewer(filter(body, isHead), 11000, p => p[2] > .03 && p[1] > .82 && p[1] < .90, .002), band = skull(face.v), solid = (kind, name, material, label) => mesh(whole(piece(kind, name)), material, label, { rigid: true });
  const card = (name, map, tint, o = {}) => finish(name, { map }, { color: tint, alphaTest: .4, side: T.DoubleSide, roughness: .6, ...o });
  const eyes = ['L', 'R'].map(s => V(...j['eye.' + s].tail).applyMatrix4(open.M('eye.' + s)).toArray());
  // Players have hair grown lock by lock; the crowd keeps the light hair of the asset pack.
  const brows = piece('eyebrows', look.brows).at.map(p => p[1]), scalp = filter(plainSkin(open), c => c.every(p => p[HEAD] > .35 && p[1] > .80));
  const hair = look.cut ? grow(scalp, look.cut, { brow: (Math.min(...brows) + Math.max(...brows)) / 2, band: look.band && band, helmet: look.helmet ? band.y + .002 : null, seed: Object.keys(LOOKS).indexOf(id) + 1 }) : whole(piece('hair', look.hair)); if (look.band) press(hair.v, band);
  const locks = look.cut ? mesh(hair, finish('RosterHair', { map: 'hair-strands' }, { color: look.hairColor, vertexColors: true, alphaTest: .35, side: T.DoubleSide, roughness: .72 }), 'RosterHair', { paint: () => WHITE, shade: (_, i) => hair.shade[i], rigid: true })
    : mesh(hair, card('RosterHair', 'hair-' + look.hair, look.hairColor, { roughness: .5, alphaTest: .3 }), 'RosterHair', { rigid: true });
  scene.userData.human.band = band;
  // The upper lid and its lashes shade the eyeball.
  const eyeballs = () => {
    const m = whole(piece('eyes', 'high-poly')), box = [1, -1].map(s => { const mine = m.v.filter(p => p[0] * s > 0), at = k => [Math.min(...mine.map(p => p[k])), Math.max(...mine.map(p => p[k]))], [x, y] = [at(0), at(1)]; return { x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2, r: (y[1] - y[0]) / 2 }; }), up = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const shade = p => { const b = box[p[0] > 0 ? 0 : 1]; return 1 - .55 * up(.05, .62, (p[1] - b.y) / b.r) - .3 * up(.35, .85, Math.abs(p[0] - b.x) / b.r); };
    return mesh(m, finish('RosterEyes', { map: 'eye-' + look.eyes }, { roughness: .08, alphaTest: .05, vertexColors: !look.plain }), 'RosterFace', { rigid: true, ...(!look.plain && { paint: () => WHITE, shade }) });
  };
  // What head-bake.py and heads.py need to paint the face: the skin in its new picture, the hairline, brows, eyes and what stands round them.
  if (HEADS && look.cut) {
    const flat = (m, lay) => ({ at: m.v.flatMap(p => p.slice(0, 3).map(x => +x.toFixed(6))), index: m.f.flat(), ...(lay && { uv: m.v.flatMap(p => lay(p).map(x => +x.toFixed(6))), old: m.v.flatMap(p => p.slice(6, 8)), normal: m.v.flatMap(p => p.slice(3, 6).map(x => +x.toFixed(4))) }) });
    const trunk = filter(body, c => !isHead(c) && centre(c)[1] > .70), browCard = whole(piece('eyebrows', look.brows));
    writeFileSync(path(HEADS, id + '.json'), JSON.stringify({ id, skin: look.skin, tone, hairColor: look.hairColor, browColor: look.browColor ?? null, face: look.face ?? {}, cut: look.cut, tie: hair.tie, brow: (Math.min(...brows) + Math.max(...brows)) / 2, eyes, band: look.band ? band : null,
      head: { ...flat(face, headUv), depth: face.v.map(p => +hair.depth(p).toFixed(5)) }, around: [flat(trunk), flat({ v: cloth.v.map(p => p), f: cloth.f.filter(t => t.every(i => cloth.v[i][1] > .72)) }), flat(hair.shell), flat(whole(piece('eyes', 'high-poly')))], brows: { ...flat(browCard, p => [p[6], p[7]]), card: look.brows } }));
  }
  node('Head', mesh(face, look.plain ? finish('RosterSkin', skinMaps, { roughness: .94, color: tone }) : finish('RosterSkin', { map: 'head-' + id, normalMap: 'head-normal', roughnessMap: 'head-rough' }, { roughness: 1, color: tone }), 'RosterSkin', { rigid: true, ...(!look.plain && { lay: headUv }) }), eyeballs(),
    look.plain && solid('eyebrows', look.brows, card('Brows', look.brows, look.browColor ?? 0x2a211c, { alphaTest: .12 }), 'Brows'), solid('eyelashes', look.lashes, card('Lashes', look.lashes, 0x201a18), 'Lashes'), locks,
    look.band && headband(band, look.band), look.glasses && glasses(eyes), look.helmet && helmet(face.v));
  scene.getObjectByName('Torso').add(shadowBody(scene, hair.shell && mesh(hair.shell, new T.MeshBasicMaterial(), 'HairShell', { rigid: true })));
  if (!look.plain) scene.userData.human.band = athletic(scene, figure, o => o.name === 'Shoe' ? 'ankleL' : 'head', look.slim).band(band);
  if (!look.plain) refine(scene, figure);
  scene.add(racket(paints));
  return scene;
}

await MeshoptSimplifier.ready;
/** One coarse skin that only casts the shadow, a little inside the drawn one so that it never darkens it. */
function shadowBody(scene, shell) {
  const at = [], n = [], ids = [], ks = [], index = [], seen = new Map();
  scene.updateMatrixWorld(true);
  // Loose locks do not thin out, so a plain shell of the same outline stands in for them.
  const cast = o => {
    if (!o.isMesh || shell && o.name === 'RosterHair' || /^(Print|Cuff|LongCuff|Collar|Brows|Lashes|RosterFace|Glasses|SkinOpen)/.test(o.name)) return;
    const { position: p, normal, skinIndex, skinWeight } = o.geometry.attributes, rigid = o.name === 'Shoe' ? BONES.indexOf(p.getX(0) > 0 ? 'ankleL' : 'ankleR') : BONES.indexOf('head');
    const place = Array.from({ length: p.count }, (_, i) => {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map(x => Math.round(x * 2e3)).join(); let id = seen.get(key);
      if (id === undefined) { seen.set(key, id = seen.size); at.push(p.getX(i), p.getY(i), p.getZ(i)); n.push(0, 0, 0); for (let k = 0; k < 4; k++) { ids.push(skinIndex ? skinIndex.getComponent(i, k) : k ? 0 : rigid); ks.push(skinWeight ? Math.round(skinWeight.getComponent(i, k) * 255) : k ? 0 : 255); } }
      n[id * 3] += normal.getX(i); n[id * 3 + 1] += normal.getY(i); n[id * 3 + 2] += normal.getZ(i); return id;
    });
    for (let i = 0; i < o.geometry.index.count; i += 3) { const t = [0, 1, 2].map(k => place[o.geometry.index.getX(i + k)]); if (new Set(t).size === 3) index.push(...t); }
  };
  scene.traverse(cast); if (shell) cast(shell);
  const [few] = MeshoptSimplifier.simplify(new Uint32Array(index), new Float32Array(at), 3, 2600 * 3, .03), keep = new Map(), g = new T.BufferGeometry();
  g.setIndex([...few].map(i => keep.get(i) ?? (keep.set(i, keep.size), keep.size - 1)));
  const old = [...keep.keys()], pick = (a, w) => old.flatMap(i => a.slice(i * w, i * w + w)), inward = old.map(i => unit(n.slice(i * 3, i * 3 + 3)));
  g.setAttribute('position', new T.Float32BufferAttribute(pick(at, 3).map((x, i) => x - .004 * inward[Math.floor(i / 3)][i % 3]), 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(inward.flat(), 3));
  g.setAttribute('skinIndex', new T.Uint8BufferAttribute(pick(ids, 4), 4)); g.setAttribute('skinWeight', new T.Uint8BufferAttribute(pick(ks, 4), 4, true));
  const o = new T.Mesh(g, new T.MeshBasicMaterial({ name: 'Shadow' })); o.name = 'Shadow'; return o;
}

/**
 * Drops digits that nobody can see, which would be a fifth of the packed file: places to .03 mm, colours to 1/256 of
 * themselves. Equal places stay equal, so seams stay closed. The racket keeps its outermost places to the last bit: the
 * game takes the middle of the strings from them, and a seeded match must not change with the packing.
 */
function trim(scene) {
  const even = x => Math.round(x * 2 ** 14) / 2 ** 14, share = x => { if (!x) return 0; const step = 2 ** (7 - Math.floor(Math.log2(Math.abs(x)))); return Math.round(x * step) / step; };
  const racket = new Set(), done = new Set(); scene.traverse(o => { if (/racket|strings/i.test(o.name)) o.traverse(x => racket.add(x)); });
  scene.traverse(o => {
    const { position, color } = o.geometry?.attributes ?? {};
    if (color?.array instanceof Float32Array && !done.has(color)) { done.add(color); color.array.forEach((x, i, all) => { all[i] = share(x); }); }
    if (!position || done.has(position)) return; done.add(position);
    o.geometry.computeBoundingBox(); const { min, max } = o.geometry.boundingBox, edge = racket.has(o) ? [min, max].map(v => v.toArray()) : [];
    position.array.forEach((x, i, all) => { if (!edge.some(e => e[i % 3] === x)) all[i] = even(x); });
  });
}
export async function save(scene, name) { trim(scene); const bytes = compress(new Uint8Array(await new GLTFExporter().parseAsync(scene, { binary: true }))); writeFileSync(path(out, name), bytes); return bytes; }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path(out, 'roster/source-manifest.json'), old = existsSync(file) ? JSON.parse(readFileSync(file)) : {}, manifest = { revision: 3, source: 'scripts/characters/human on MakeHuman CC0 data', variants: old.revision === 3 ? old.variants : {} };
  mkdirSync(path(out, 'roster'), { recursive: true });
  for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(LOOKS)) {
    const scene = character(id), name = id === 'kai' ? 'athlete.glb' : `roster/${id}.glb`, bytes = await save(scene, name);
    let triangles = 0; scene.traverse(o => { if (o.isMesh) triangles += o.geometry.index.count / 3; });
    manifest.variants[id] = { file: name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), triangles }; console.log(name, bytes.length, triangles);
  }
  writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
}

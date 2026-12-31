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
import { REST, dense, fit, followed, move } from './body.mjs';
import { glasses, headband, helmet, press, skull } from './extras.mjs';
import { GEAR, LOOKS } from './looks.mjs';
import { bodyFaces, bodyUv, joints, shape, wear, weights } from './mh.mjs';
import { BONES, build, centre, cross, cut, dominant, filter, islands, join, smooth, unit } from './mesh.mjs';
import { racket } from './racket.mjs';

// The exporter wants the browser's reader.
globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then(x => { this.result = x; this.onloadend?.(); }); } };
const out = path(fileURLToPath(new URL('../../../', import.meta.url)), 'public/models');
const V = (...a) => new T.Vector3(...a), dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])), bodyBind = weights.map(dense), WHITE = 0xffffff;

/** One render mesh; `paint(triangle)` gives its colour. A rigid mesh follows its joint without bones. */
function mesh(m, material, name, { paint, shade, rigid = false } = {}) {
  if (!m.f.length) return null;
  const at = [], n = [], uv = [], rgb = [], ids = [], ks = [], index = [], seen = new Map();
  for (const t of m.f) {
    const c = paint?.(t.map(i => m.v[i])), col = c === undefined ? null : new T.Color(c);
    for (const i of t) {
      const key = i + '/' + c; let id = seen.get(key);
      if (id === undefined) {
        seen.set(key, id = seen.size); const p = m.v[i];
        at.push(...p.slice(0, 3)); n.push(...unit(p.slice(3, 6))); uv.push(p[6], 1 - p[7]); if (col) { const k = shade?.(p) ?? 1; rgb.push(col.r * k, col.g * k, col.b * k); }
        const best = p.slice(8).map((k, b) => [k, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = best.reduce((s, [k]) => s + k, 0) || 1;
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
/** The browser alone loads the textures, files of public/models/human named in `maps`: src/player/HumanTextures.ts. */
function finish(name, maps, o = {}) { const m = new T.MeshStandardMaterial({ name, roughness: .8, metalness: 0, ...o }); m.userData = { maps }; return m; }

/** Thick strokes of one colour laid on the front (`z` 1) or back (-1) of a surface. */
function strokes(surface, lines, width, z, paint, material, name) {
  const probe = mesh(surface, new T.MeshBasicMaterial({ side: T.DoubleSide }), ''), { position, skinIndex, skinWeight } = probe.geometry.attributes, ray = new T.Raycaster(), parts = [];
  for (const line of lines) {
    const pts = [line[0]], v = [], f = [];
    for (let i = 1; i < line.length; i++) { const steps = Math.ceil(dist(line[i - 1], line[i]) / .004); for (let k = 1; k <= steps; k++) pts.push(line[i - 1].map((q, a) => q + (line[i][a] - q) * k / steps)); }
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = dist(a, b) || 1;
      for (const q of [-1, 0, 1]) {
        ray.set(V(p[0] - (b[1] - a[1]) / l * q * width / 2, p[1] + (b[0] - a[0]) / l * q * width / 2, z * .5), V(0, 0, -z));
        const [hit] = ray.intersectObject(probe); if (!hit) throw new Error(name + ' misses the shirt');
        const near = [hit.face.a, hit.face.b, hit.face.c].sort((x, y) => hit.point.distanceTo(V().fromBufferAttribute(position, x)) - hit.point.distanceTo(V().fromBufferAttribute(position, y)))[0], row = new Array(BONES.length).fill(0);
        for (let k = 0; k < 4; k++) row[skinIndex.getComponent(near, k)] += skinWeight.getComponent(near, k);
        const up = hit.face.normal.clone(); if (up.z * z < 0) up.negate();
        v.push([...hit.point.addScaledVector(up, .0011).toArray(), ...up.toArray(), 0, 0, ...row]);
      }
      if (i) for (const o of [i * 3, i * 3 + 1]) f.push([o - 3, o - 2, o], [o - 2, o + 1, o]);
    });
    const [a, b, c] = f[0].map(i => v[i]); if (cross(b.slice(0, 3).map((x, i) => x - a[i]), c.slice(0, 3).map((x, i) => x - a[i]))[2] * z < 0) f.forEach(t => t.reverse());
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

export function character(id, look = LOOKS[id]) {
  const paints = { ...GEAR, ...look.kit }, at = shape(look.shape), j = joints(at);
  let low = 99, top = -99; for (const { c } of bodyFaces) for (const [i] of c) { low = Math.min(low, at[i][1]); top = Math.max(top, at[i][1]); }
  const pose = grip => { const M = fit(j, top, low, grip); return { M, at: at.map((p, i) => move(p, weights[i], M)) }; };
  const open = pose(''), fists = { L: pose('L'), R: pose('R') };
  const piece = (kind, name, pick) => { const w = wear(kind, name, at), follow = followed(w); return { ...w, faces: pick ? w.faces.filter(pick(w)) : w.faces, at: w.at.map((p, i) => move(p, follow[i], open.M)), bind: follow.map(dense) }; };
  const scene = new T.Scene(), node = (name, ...ms) => { const g = new T.Group(); g.name = name; g.add(...ms.filter(Boolean)); scene.add(g); };
  scene.name = 'Court_Roster_' + id;
  scene.userData = { gameReady: true, rosterId: id, sourceRevision: 3, human: { rest: REST, stature: look.stature ?? 1 }, ...(look.kit && { gearPaints: look.kit }) };
  const skinMaps = { map: 'skin-' + look.skin, normalMap: 'skin-normal' }, camo = look.camo && { map: 'camo' }, fabric = look.knit ? 'knit' : look.camo ? 'jacket' : look.top.startsWith('female') ? 'shirt-female' : 'shirt-male';
  const tone = look.tone ?? WHITE, skin = finish('Skin', skinMaps, { roughness: .58, color: tone }), trim = finish('Trim', {}, { vertexColors: true }), short = finish('Shorts', camo || { normalMap: 'cloth-normal' }, { vertexColors: true, roughness: .84, side: T.DoubleSide });
  const jacket = finish('Jacket', { normalMap: fabric + '-normal', aoMap: fabric + '-ao', ...camo }, { color: look.shirt, vertexColors: true, roughness: .86 });
  const shoe = finish('Shoes', { map: 'shoe', normalMap: 'shoe-normal' }, { vertexColors: true, roughness: .55 }), sock = finish('Sock', { normalMap: 'cloth-normal' }, { vertexColors: true, roughness: .95 });

  // Shirt. A garment cut close hangs off the body a little, more towards the hem.
  const shirt = piece('clothes', look.top, half('top')), hung = whole(shirt);
  if (!camo) for (const p of hung.v) if (Math.abs(p[0]) < .115 || p[1] > .7) { const ease = .002 + .006 * Math.min(1, Math.max(0, (.66 - p[1]) / .2)); p[0] += p[3] * ease; p[2] += p[5] * ease; }
  const edge = new Map(); for (const { c } of shirt.faces) c.forEach(([a], i) => { const b = c[(i + 1) % 3][0], key = Math.min(a, b) + '_' + Math.max(a, b); edge.set(key, (edge.get(key) ?? 0) + 1); });
  // Trim runs round the collar and the ends of the sleeves.
  const rim = [...edge].filter(([, n]) => n === 1).map(([e]) => e.split('_').map(i => shirt.at[+i])).filter(([r]) => r[1] > .775 && Math.abs(r[0]) < .075 || Math.abs(r[0]) > .11 && r[1] < .74);
  const near = (p, [a, b]) => { const d = b.map((q, i) => q - a[i]), k = Math.min(1, Math.max(0, d.reduce((s, q, i) => s + q * (p[i] - a[i]), 0) / (d.reduce((s, q) => s + q * q, 0) || 1))); return dist(p, a.map((q, i) => q + d[i] * k)); };
  const hem = p => .0085 - rim.reduce((s, e) => Math.min(s, near(p, e)), 9), trimmed = c => !camo && hem(centre(c)) > 0;
  // The sleeve is set in along a clean seam, where the arm takes over from the shoulder.
  const reach = (p, side) => ['arm', 'fore', 'twist', 'hand'].reduce((s, b) => s + p[8 + BONES.indexOf(b + side)], 0) - .5;
  let cloth = hung; for (const side of ['L', 'R']) cloth = cut(cloth, (x, y, z, p) => reach(p, side)); if (!camo) cloth = cut(cloth, (x, y, z) => hem([x, y, z]));
  const part = c => { for (const side of ['L', 'R']) if (c.reduce((s, p) => s + reach(p, side), 0) > 0) { const d = dominant(c); return /^(fore|twist|hand)/.test(d) ? d : 'arm' + side; } return 'torso'; };
  const wave = p => p[1] - (.505 + .024 * Math.sin(Math.atan2(p[0], p[2]) + .5)); let printed = null;
  if (paints.print !== null) {
    let m = filter(cloth, c => part(c) === 'torso' && centre(c)[1] < .58);
    for (const o of [.013, 0, -.009]) m = cut(m, (x, y, z) => wave([x, y, z]) - o);
    m = filter(m, c => { const h = wave(centre(c)); return h < .013 && h > -.009; });
    printed = mesh({ v: m.v.map(p => p.map((q, i) => i < 3 ? q + p[3 + i] * .0009 : q)), f: m.f }, trim, 'Print', { paint: c => wave(centre(c)) > 0 ? paints.print : paints.printEdge });
  }
  const chest = filter(cloth, c => part(c) === 'torso'), marks = camo ? [.735, .70, .665, .63, .595].map(y => strokes(chest, [[[.004, y], [.010, y]]], .006, 1, 0x2c3324, trim, 'Button')) : look.knit || look.plain ? [] : [strokes(chest, digits(look.number, .085, .665), .0125, -1, paints.tick, trim, 'Number'), strokes(chest, [[[.030, .722], [.038, .712], [.056, .735]]], .0055, 1, paints.tick, trim, 'Mark')];
  const jersey = (test, name) => mesh(filter(cloth, c => test(part(c)) && !trimmed(c)), jacket, name, { paint: () => WHITE });
  const border = (test, name) => mesh(filter(cloth, c => test(part(c)) && trimmed(c)), trim, name, { paint: () => look.cuff ?? paints.trim });

  // Skin. The shirt hides what is under it; its file also hides the legs, for the jeans that came with it.
  const bare = bodyFaces.filter(f => !f.c.some(([i]) => shirt.hidden.has(i) && open.at[i][1] > .47)), skinOf = p => build(p.at, bodyUv, bare, bodyBind), HEAD = 8 + BONES.indexOf('head');
  const neat = m => {
    if (look.trousers) return m;
    const cutUp = cut(cut(cut(m, (x, y) => y - .337), (x, y) => y - .320), (x, y) => y - (REST.ankle[1] + .055));
    // Where the thigh goes up into the shorts it is a little thinner, so that it never comes through the cloth.
    return { f: cutUp.f, v: cutUp.v.map(p => { if (p[1] < .3201 || p[1] > .3371) return p; const q = [...p], cx = Math.sign(p[0]) * .056; q[0] = cx + (p[0] - cx) * .9; q[2] *= .9; return q; }) };
  };
  const body = neat(skinOf(open)), isHead = c => c.every(p => p[HEAD] > .985), on = (m, test) => filter(m, c => !isHead(c) && test(dominant(c), centre(c)));
  node('Torso', jersey(d => d === 'torso', 'Jersey'), oneMesh('Print', printed, ...marks, border(d => d === 'torso', 'Collar')), mesh(on(body, (d, p) => /^(torso|head|clav)/.test(d) && p[1] > .6), skin, 'SkinNeck'));

  // Shorts, widened from close trousers; or the trousers themselves.
  const pants = piece('clothes', 'male_casualsuit06', half('bottom')), hemY = look.trousers ? 0 : .325;
  if (!look.trousers) {
    smooth(pants.at, pants.faces, 9, .6, p => p[1] > .5);
    for (const p of pants.at) if (p[1] < .47) { const t = Math.min(1, (.47 - p[1]) / (.47 - hemY)), side = Math.sign(p[0]) || 1, cx = .052 + .004 * t, k = 1.07 + .36 * t ** .7; p[0] = Math.max(.0015, cx + (p[0] * side - cx) * k) * side; p[2] *= k; } else { const k = 1.07 - .19 * Math.min(1, (p[1] - .47) / .035); p[0] *= k; p[2] *= k; }
  }
  let legs = whole(pants); if (!look.plain) for (const p of legs.v) { p[6] = Math.atan2(p[0], p[2]) * (camo ? .12 : .8); p[7] = p[1] * (camo ? 1.6 : 8); }
  const stripe = p => Math.abs(p[2] + .002) - .0125, outer = p => !look.trousers && Math.abs(p[0]) > .060;
  if (!look.trousers) {
    legs = filter(cut(legs, (x, y) => y - hemY), c => centre(c)[1] > hemY);
    const flankOf = c => outer(centre(c));
    let flanks = cut(filter(legs, flankOf), (x, y, z) => z + .002); for (const o of [0, .004]) flanks = cut(flanks, (x, y, z) => stripe([x, y, z]) - o);
    legs = join(filter(legs, c => !flankOf(c)), flanks);
    // The hem is folded under, so its edge has thickness.
    const once = new Map(), lip = { v: [], f: [] };
    for (const t of legs.f) t.forEach((a, i) => { const b = t[(i + 1) % 3], key = Math.min(a, b) + '_' + Math.max(a, b); once.set(key, once.has(key) ? null : [a, b]); });
    for (const e of once.values()) if (e?.every(i => Math.abs(legs.v[i][1] - hemY) < 1e-5)) { const o = lip.v.length; for (const i of e) { const p = legs.v[i], q = [...p], cx = Math.sign(p[0]) * .056; q[0] = cx + (p[0] - cx) * .93; q[2] *= .93; q[1] += .006; lip.v.push([...p], q); } lip.f.push([o + 2, o, o + 1], [o + 2, o + 1, o + 3]); }
    legs = join(legs, lip);
  }
  const shortPaint = c => { const p = centre(c), s = stripe(p); return camo ? paints.shorts : !outer(p) || s > .004 ? paints.shorts : s < 0 ? paints.side : paints.sideEdge; };
  const leg = (...ds) => mesh(filter(legs, c => ds.includes(dominant(c))), short, 'Shorts', { paint: shortPaint });
  node('ShortsHip', mesh(filter(legs, c => !/^(leg|knee|ankle)/.test(dominant(c))), short, 'Shorts', { paint: shortPaint }));

  // Shoes stand on y = 0. Their socks have a corner of the texture to themselves.
  const shoes = piece('clothes', 'shoes05'), sole = Math.min(...shoes.at.map(p => p[1])), ankle = REST.ankle[1];
  for (const p of shoes.at) if (p[1] < ankle) p[1] = (p[1] - sole) * ankle / (ankle - sole);
  const foot = whole(shoes), isSock = c => c.every(p => p[6] > .75 && p[7] < .16), sockTop = Math.max(...foot.v.map(p => p[1])), rings = [.012, .018, .024, .030].map(d => sockTop - d);
  let socks = filter(foot, isSock), upper = filter(foot, c => !isSock(c)); for (const r of rings) socks = cut(socks, (x, y) => y - r);
  const heel = p => p[2] + .030, flank = p => p[1] > .014 ? .010 - Math.abs(p[2] - .028 - (p[1] - .03) * .9) : -1; upper = cut(cut(upper, (...p) => heel(p)), (...p) => flank(p));
  const sockPaint = c => { const y = centre(c)[1]; return y < rings[0] && y > rings[1] || y < rings[2] && y > rings[3] ? (look.kit ? paints.shorts : 0x1c4fa8) : 0xf2f4f7; };
  const shoePaint = c => { const p = centre(c); return p[1] < .014 ? paints.upper : heel(p) < 0 ? paints.heel : flank(p) > 0 && c[0][4] < .72 ? paints.accent : paints.upper; };

  for (const side of ['L', 'R']) {
    const mine = m => filter(m, c => centre(c)[0] > 0 === (side === 'L')), arm = d => d === 'arm' + side, lower = d => ['fore', 'twist', 'hand'].some(b => d === b + side), calf = p => p[1] < .337 && p[1] > sockTop - .012;
    const sleeve = jersey(arm, 'Sleeve');
    if (look.sleeve !== undefined) { const c = sleeve.geometry.attributes.color, k = new T.Color(look.sleeve); sleeve.material = trim; for (let i = 0; i < c.count; i++) c.setXYZ(i, k.r, k.g, k.b); }
    node('Arm_' + side, sleeve, border(arm, 'Cuff'), mesh(on(body, arm), skin, 'SkinArm'));
    // Two hands: open for the free side, a fist for the racket. src/player/HumanBody.ts keeps the one this player needs.
    node('Forearm_' + side, mesh(on(body, lower), skin, 'SkinOpen'), mesh(on(skinOf(fists[side]), lower), skin, 'SkinGrip'), jersey(lower, 'LongSleeve'), border(lower, 'LongCuff'));
    node('Leg_' + side, leg('leg' + side), look.trousers ? null : mesh(on(body, (d, p) => d === 'leg' + side && calf(p)), skin, 'SkinThigh'));
    const cloths = look.trousers ? leg('knee' + side, 'ankle' + side) : null; if (cloths) cloths.name = 'Trousers';
    node('Shin_' + side, mesh(mine(socks), sock, 'Sock', { paint: sockPaint }), cloths, look.trousers ? null : mesh(on(body, (d, p) => d === 'knee' + side && calf(p)), skin, 'SkinCalf'));
    node('Shoe_' + side, mesh(mine(upper), shoe, 'Shoe', { paint: shoePaint, shade: p => .72 + .28 * Math.min(1, p[1] / .022), rigid: true }));
  }

  // Head: plain skin comes first, then eyes, brows, lashes and hair.
  const face = filter(body, isHead), band = skull(face.v), solid = (kind, name, material, label) => mesh(whole(piece(kind, name)), material, label, { rigid: true });
  const card = (name, map, tint, o = {}) => finish(name, { map }, { color: tint, alphaTest: .4, side: T.DoubleSide, roughness: .6, ...o });
  const eyes = ['L', 'R'].map(s => V(...j['eye.' + s].tail).applyMatrix4(open.M('eye.' + s)).toArray());
  const hair = whole(piece('hair', look.hair)); if (look.band) press(hair.v, band);
  scene.userData.human.band = band;
  node('Head', mesh(face, finish('RosterSkin', skinMaps, { roughness: .52, color: tone }), 'RosterSkin', { rigid: true }), solid('eyes', 'high-poly', finish('RosterEyes', { map: 'eye-' + look.eyes }, { roughness: .08, alphaTest: .05 }), 'RosterFace'),
    solid('eyebrows', look.brows, card('Brows', look.brows, look.browColor ?? 0x2a211c, { alphaTest: .12 }), 'Brows'), solid('eyelashes', look.lashes, card('Lashes', look.lashes, 0x201a18), 'Lashes'), mesh(hair, card('RosterHair', 'hair-' + look.hair, look.hairColor, { roughness: .5, alphaTest: .3 }), 'RosterHair', { rigid: true }),
    look.band && headband(band, look.band), look.glasses && glasses(eyes), look.helmet && helmet(face.v));
  scene.getObjectByName('Torso').add(shadowBody(scene));
  scene.add(racket(paints));
  return scene;
}

await MeshoptSimplifier.ready;
/** One coarse skin that only casts the shadow, a little inside the drawn one so that it never darkens it. */
function shadowBody(scene) {
  const at = [], n = [], ids = [], ks = [], index = [], seen = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh || /^(Print|Cuff|LongCuff|Collar|Brows|Lashes|RosterFace|Glasses|SkinOpen)/.test(o.name)) return;
    const { position: p, normal, skinIndex, skinWeight } = o.geometry.attributes, rigid = o.name === 'Shoe' ? BONES.indexOf(p.getX(0) > 0 ? 'ankleL' : 'ankleR') : BONES.indexOf('head');
    const place = Array.from({ length: p.count }, (_, i) => {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map(x => Math.round(x * 2e3)).join(); let id = seen.get(key);
      if (id === undefined) { seen.set(key, id = seen.size); at.push(p.getX(i), p.getY(i), p.getZ(i)); n.push(0, 0, 0); for (let k = 0; k < 4; k++) { ids.push(skinIndex ? skinIndex.getComponent(i, k) : k ? 0 : rigid); ks.push(skinWeight ? Math.round(skinWeight.getComponent(i, k) * 255) : k ? 0 : 255); } }
      n[id * 3] += normal.getX(i); n[id * 3 + 1] += normal.getY(i); n[id * 3 + 2] += normal.getZ(i); return id;
    });
    for (let i = 0; i < o.geometry.index.count; i += 3) { const t = [0, 1, 2].map(k => place[o.geometry.index.getX(i + k)]); if (new Set(t).size === 3) index.push(...t); }
  });
  const [few] = MeshoptSimplifier.simplify(new Uint32Array(index), new Float32Array(at), 3, 2600 * 3, .03), keep = new Map(), g = new T.BufferGeometry();
  g.setIndex([...few].map(i => keep.get(i) ?? (keep.set(i, keep.size), keep.size - 1)));
  const old = [...keep.keys()], pick = (a, w) => old.flatMap(i => a.slice(i * w, i * w + w)), inward = old.map(i => unit(n.slice(i * 3, i * 3 + 3)));
  g.setAttribute('position', new T.Float32BufferAttribute(pick(at, 3).map((x, i) => x - .004 * inward[Math.floor(i / 3)][i % 3]), 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(inward.flat(), 3));
  g.setAttribute('skinIndex', new T.Uint8BufferAttribute(pick(ids, 4), 4)); g.setAttribute('skinWeight', new T.Uint8BufferAttribute(pick(ks, 4), 4, true));
  const o = new T.Mesh(g, new T.MeshBasicMaterial({ name: 'Shadow' })); o.name = 'Shadow'; return o;
}

export async function save(scene, name) { const bytes = compress(new Uint8Array(await new GLTFExporter().parseAsync(scene, { binary: true }))); writeFileSync(path(out, name), bytes); return bytes; }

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

import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import { canvasTex } from './CourtTextures';
import { buildOutdoorApron } from './CourtView';
import { grove, sky, skyline } from './Park';
import { buildSpectators } from './Spectators';
import { bleachers, fence, Fixtures } from './Structures';
import { buildTournament } from './Tournament';

type Pen = CanvasRenderingContext2D;
type Point = readonly [number, number, number];
const TAU = 2 * Math.PI;
const ENDS = [-1, 1] as const;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function ground(g: THREE.Group, color: number, w = 160, l = w): void {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshLambertMaterial({ color }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -.018;
  g.add(mesh);
}

/** Copies of one unlit picture, each facing the point `to` picks for it. */
function panels(g: THREE.Group, map: THREE.Texture, w: number, h: number, at: readonly Point[], to: (p: THREE.Vector3) => THREE.Vector3): void {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, alphaTest: .5 }), at.length);
  const item = new THREE.Object3D();
  at.forEach((point, i) => {
    item.position.set(...point);
    item.lookAt(to(item.position));
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
  });
  g.add(mesh);
}

/** Small bright pieces hung on sagging wires along both sides of the court, clear of the flight path. */
function garlands(g: THREE.Group, piece: THREE.BufferGeometry, colors: readonly number[], x: number, y: number, posts: readonly number[]): void {
  const at: THREE.Vector3[] = [], f = new Fixtures();
  const perSpan = 9;
  for (const side of ENDS) for (let i = 1; i < posts.length; i++) {
    const wire = (t: number) => V(side * x, y - Math.sin(Math.PI * t) * .55, posts[i - 1] + (posts[i] - posts[i - 1]) * t);
    for (let j = 0; j < perSpan; j++) {
      f.pole(0x3c3f52, wire(j / perSpan), wire((j + 1) / perSpan), .012);
      at.push(wire((j + .5) / perSpan));
    }
  }
  const mesh = new THREE.InstancedMesh(piece, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), at.length);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  at.forEach((p, i) => {
    mesh.setMatrixAt(i, matrix.makeTranslation(p.x, p.y - .12, p.z));
    mesh.setColorAt(i, color.setHex(colors[i % colors.length]));
  });
  g.add(mesh);
  // Without shadows: thin lines across the mat would look like court lines.
  f.addTo(g, false);
}

/** One ring of a stadium seen from inside: radius and height at its foot, then at its top. Longer than wide, like the court. */
function ring(g: THREE.Group, map: THREE.Texture | null, repeat: number, r0: number, y0: number, r1: number, y1: number, color = 0xffffff): void {
  if (map) {
    // The inside of a cylinder shows its picture mirrored.
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.x = -repeat;
  }
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 64, 1, true),
    new THREE.MeshBasicMaterial({ map, color, side: THREE.BackSide }));
  mesh.position.y = (y0 + y1) / 2;
  mesh.scale.z = 1.2;
  g.add(mesh);
}

/** A block of distant seats and people, as large on screen as a shuttle, so kept dim: the shuttle has to stay brighter than all of them. */
function crowd(seed: number, seat: string, step: string, shirts: readonly string[]): THREE.CanvasTexture {
  const rand = mulberry32(seed);
  return canvasTex(1024, 512, c => {
    const rows = 12, h = 512 / rows, w = 1024 / 40;
    c.fillStyle = step; c.fillRect(0, 0, 1024, 512);
    for (let row = 0; row < rows; row++) {
      const y = row * h;
      c.fillStyle = seat; c.fillRect(0, y + h * .55, 1024, h * .45);
      for (let i = 2; i < 40; i++) {
        if (rand() < .16) continue;
        const x = (i + .5) * w + rand() * 5 - 2.5;
        c.fillStyle = shirts[Math.floor(rand() * shirts.length)];
        c.beginPath(); c.ellipse(x, y + h * .82, w * .4, h * .34, 0, 0, TAU); c.fill();
        c.fillStyle = ['#a8714f', '#8a5a40', '#b98260'][Math.floor(rand() * 3)];
        c.beginPath(); c.arc(x, y + h * .4, w * .27, 0, TAU); c.fill();
        c.fillStyle = '#231a26';
        c.beginPath(); c.arc(x, y + h * .34, w * .28, Math.PI, TAU); c.fill();
      }
    }
    c.globalAlpha = .72; c.fillStyle = step; c.fillRect(0, 0, 1024, 512); c.globalAlpha = 1;
    // Stairs between two blocks.
    c.fillStyle = step; c.fillRect(0, 0, w * 1.6, 512);
  });
}

/** Text running round a stadium. */
function ribbon(text: string, back: string, ink: string): THREE.CanvasTexture {
  return canvasTex(1024, 64, c => {
    c.fillStyle = back; c.fillRect(0, 0, 1024, 64);
    c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'italic 900 44px Arial Black, Arial';
    c.fillText(text, 512, 35, 960);
  });
}

function school(): THREE.Group {
  const g = new THREE.Group(), f = new Fixtures();
  ground(g, 0xd8b27c);
  g.add(sky(), buildOutdoorApron('#7f97b5'), buildSpectators(1, false));
  grove(g, ['#5c2747', '#7c3357', '#9f4870', '#c1628a', '#d97fa3', '#e898b6', '#f0b0c6', '#f7c6d6'], false);
  const length = 46, height = 10.5, z = 21;
  const front = canvasTex(2048, 512, c => {
    const rand = mulberry32(77);
    c.fillStyle = '#b4533b'; c.fillRect(0, 0, 2048, 512);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 86; x++) {
      if (rand() < .55) continue;
      c.fillStyle = rand() < .5 ? '#a34731' : '#c4644a';
      c.fillRect(x * 24 + (y % 2) * 12, y * 8, 22, 6);
    }
    for (const y of [0, 164, 328, 496]) { c.fillStyle = '#e9c9a0'; c.fillRect(0, y, 2048, 14); }
    for (let floor = 0; floor < 3; floor++) for (let i = 0; i < 20; i++) {
      const x = 22 + i * 102, y = 38 + floor * 164;
      if (floor === 2 && (i === 9 || i === 10)) continue;
      c.fillStyle = '#e9c9a0'; c.fillRect(x, y, 68, 100);
      c.fillStyle = '#35618f'; c.fillRect(x + 6, y + 6, 56, 88);
      c.fillStyle = '#5b8fbd'; c.beginPath(); c.moveTo(x + 6, y + 60); c.lineTo(x + 50, y + 6); c.lineTo(x + 62, y + 6); c.lineTo(x + 6, y + 82); c.fill();
      c.fillStyle = '#e9c9a0'; c.fillRect(x + 31, y + 6, 6, 88); c.fillRect(x + 6, y + 44, 56, 6);
    }
    c.fillStyle = '#e9c9a0'; c.fillRect(930, 344, 188, 168);
    c.fillStyle = '#2c4668'; c.fillRect(944, 358, 76, 154); c.fillRect(1028, 358, 76, 154);
  });
  const blocks: Point[] = ENDS.map(end => [0, height / 2, end * z]);
  panels(g, front, length, height, blocks, p => V(0, p.y, 0));
  const clock = canvasTex(256, 256, c => {
    c.fillStyle = '#f0d9b5'; c.beginPath(); c.arc(128, 128, 126, 0, TAU); c.fill();
    c.strokeStyle = c.fillStyle = '#2c3550'; c.lineWidth = 12; c.beginPath(); c.arc(128, 128, 116, 0, TAU); c.stroke();
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; c.beginPath(); c.arc(128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94, i % 3 ? 5 : 10, 0, TAU); c.fill(); }
    c.lineCap = 'round'; c.beginPath(); c.moveTo(128, 60); c.lineTo(128, 128); c.lineTo(172, 150); c.stroke();
  });
  panels(g, clock, 3, 3, ENDS.map(end => [0, 13, end * (z - .9)]), p => V(0, p.y, 0));
  for (const end of ENDS) {
    f.box(0x9c3a2c, 0, height + .5, end * (z + 1.6), length + 1.5, .45, 4.6, end * .42);
    f.box(0xb4533b, 0, height + 1.4, end * (z + 1.2), 4.6, 7.4, 4);
    f.box(0xe9c9a0, 0, height + 5.2, end * (z + 1.2), 5.2, .4, 4.6);
    f.box(0x9c3a2c, 0, height + 5.9, end * (z + 1.2), 3.8, 1.1, 3.4);
    f.box(0xe9c9a0, 0, .12, end * (z - 1), 5, .24, 2);
  }
  // Benches for the pupils, and a basketball hoop on each side.
  for (const side of ENDS) {
    f.box(0xc98a4b, side * 5.52, .42, 0, .86, .07, 17);
    for (let i = -8; i <= 8; i += 2) f.box(0x5b4638, side * 5.52, .2, i, .7, .4, .1);
    const at = side * 7.6, hoop = side * -6.8;
    f.pole(0x31507c, V(at, 0, hoop), V(at, 3.3, hoop), .09);
    f.box(0x2c6fb7, at - side * .35, 3.5, hoop, .08, 1.25, 1.9);
    f.box(0xffb13d, at - side * .41, 3.35, hoop, .05, .5, .7);
    f.box(0xff6a2b, at - side * .72, 3.12, hoop, .5, .05, .5);
  }
  garlands(g, new THREE.CircleGeometry(.26, 3, -Math.PI / 2).rotateY(Math.PI / 2), [0xff6a4d, 0xffc23d, 0x3f9be0, 0x57b86b], 8, 4.6, [-13, -6.5, 0, 6.5, 13]);
  f.addTo(g);
  return g;
}

function sunset(): THREE.Group {
  const g = new THREE.Group(), f = new Fixtures(), lit = new Fixtures();
  ground(g, 0xb58a4a);
  g.add(sky({
    stops: [[0, '#3b2a6b'], [.45, '#7a3f8c'], [.68, '#c2557d'], [.84, '#ee7a5a'], [.95, '#ffab57'], [1, '#ffd08a']],
    streak: 'rgba(255,190,150,.35)', cloud: ['#ffc59a', '#e88a86', '#8f5590'],
    // One sun at each end, a little to the side of the net. Orange, so a white shuttle still shows on it.
    paint: c => { for (const x of [3072 - 100, 1024 - 100]) {
      const glow = c.createRadialGradient(x, 415, 30, x, 415, 300);
      glow.addColorStop(0, 'rgba(255,160,70,.95)'); glow.addColorStop(.25, 'rgba(250,130,75,.5)'); glow.addColorStop(1, 'rgba(255,120,80,0)');
      c.fillStyle = glow; c.fillRect(x - 300, 115, 600, 600);
      c.fillStyle = '#ff9a35'; c.beginPath(); c.ellipse(x, 415, 68, 34, 0, 0, TAU); c.fill();
    } },
  }), buildOutdoorApron('#b4705c'));
  skyline(g, { wall: '#8a5a8e', window: '#5a3b74', lit: '#ffcf7a', litShare: .35, lintel: '#4a2f66',
    tints: [0xffffff, 0xe6c6ff, 0xffc9c0, 0xd9b8f0], glow: 0x6b3f66 });
  grove(g, ['#1f1733', '#2c1e3d', '#3d2544', '#522c47', '#6b3546', '#8c4340', '#b45a38', '#d97c36'], true, 0x8a6478);
  // Low timber fence, benches and lanterns: a park path rather than a stadium.
  const wood = 0x7a4a35, posts = [-10.5, -5.25, 0, 5.25, 10.5];
  for (const side of ENDS) {
    for (const y of [.45, .85]) { f.box(wood, side * 8.6, y, 0, .09, .13, 26.4); f.box(wood, 0, y, side * 13.2, 17.2, .13, .09); }
    for (let i = 0; i <= 10; i++) f.box(0x633a2b, side * 8.6, .52, -13.2 + i * 2.64, .16, 1.04, .16);
    for (let i = 0; i <= 6; i++) f.box(0x633a2b, -8.6 + i * 2.87, .52, side * 13.2, .16, 1.04, .16);
    for (const at of [-2.6, 2.6]) {
      f.box(0xb5713f, side * 6.5, .46, at, .62, .08, 2.6);
      f.box(0xb5713f, side * 6.86, .86, at, .07, .42, 2.6, 0);
      for (const d of [-1, 1]) f.box(0x3b3346, side * 6.6, .22, at + d, .6, .44, .08);
    }
    for (const at of posts) {
      f.pole(0x3b3346, V(side * 6.6, 0, at), V(side * 6.6, 3.5, at), .06);
      f.box(0x3b3346, side * 6.6, 3.3, at, .46, .07, .46);
      lit.box(0xffc46b, side * 6.6, 3.06, at, .3, .4, .3);
      f.box(0x3b3346, side * 6.6, 2.82, at, .36, .06, .36);
    }
  }
  garlands(g, new THREE.SphereGeometry(.07, 6, 5), [0xffd27a, 0xff9d5c], 6.6, 3.5, posts);
  f.addTo(g);
  lit.addTo(g, false, 1, new THREE.MeshBasicMaterial());
  return g;
}

function rooftop(): THREE.Group {
  const g = new THREE.Group(), f = new Fixtures(), lit = new Fixtures();
  // The roof itself; the towers around it start far below.
  ground(g, 0x596280, 30, 38);
  g.add(sky({
    stops: [[0, '#16225c'], [.5, '#2f4596'], [.74, '#6a62b4'], [.9, '#c77fa8'], [1, '#f0a38c']],
    streak: 'rgba(210,190,255,.3)',
    paint: c => { const rand = mulberry32(12); c.fillStyle = '#c9d4ff'; for (let i = 0; i < 260; i++) c.fillRect(rand() * 4096, rand() * 260, 2, 2); },
  }), buildOutdoorApron('#a39a94', false));
  skyline(g, { wall: '#2c3a78', window: '#1a2350', lit: '#ffc45e', litShare: .4, lintel: '#151c44',
    tints: [0xffffff, 0xa8d8ff, 0xd8b0ff, 0x88b4e8], near: .62, drop: 26 });
  fence(g, f);
  for (const side of ENDS) {
    // Parapet, air conditioners and a planter row inside the cage.
    f.box(0x4b5475, side * 10.3, .55, 0, .35, 1.1, 28); f.box(0x4b5475, 0, .55, side * 13.95, 21, 1.1, .35);
    f.box(0x6d7799, side * 10.3, 1.13, 0, .5, .08, 28); f.box(0x6d7799, 0, 1.13, side * 13.95, 21, .08, .5);
    for (const at of [-7.6, -5.8, 5.8, 7.6]) {
      f.box(0xaeb8cf, side * 8.9, .62, at, 1.1, 1.1, 1.45);
      f.box(0x39425f, side * 8.33, .64, at, .05, .8, .95);
      f.box(0x6d7799, side * 8.9, .05, at, 1.2, .1, 1.55);
    }
    f.box(0x8a5a44, side * 8.7, .28, 0, .7, .56, 6.4);
    for (let i = 0; i < 9; i++) f.box([0x2f7d5b, 0x3d9468, 0x28694f][i % 3], side * 8.7, .78, -2.8 + i * .7, .62, .5 + (i % 2) * .22, .62);
    // Stairwell and water tank outside the cage, one of each at both ends.
    const end = side * 16.2;
    f.box(0x737da0, side * -7.4, 1.6, end, 4, 3.2, 2.8); f.box(0x4b5475, side * -7.4, 3.28, end, 4.4, .16, 3.2);
    for (const dx of [-2.6, 2.6]) f.pole(0x39425f, V(side * -7.6 + dx, 0, side * 18.1), V(side * -7.6 + dx, 8.3, side * 18.1), .09);
    lit.box(0xffcf85, side * -7.4, 1.15, end - side * 1.42, 1.1, 2.1, .05);
    for (const dx of [-1.1, 1.1]) for (const dz of [-1.1, 1.1]) f.pole(0x39425f, V(side * 7.6 + dx, 0, end + dz), V(side * 7.6 + dx, 2.9, end + dz), .09);
    f.pole(0xb0654a, V(side * 7.6, 2.9, end), V(side * 7.6, 5.7, end), 1.7);
    f.pole(0x7c4232, V(side * 7.6, 5.7, end), V(side * 7.6, 6, end), 1.85);
  }
  const neon = canvasTex(512, 256, c => {
    c.fillStyle = '#1b1440'; c.fillRect(0, 0, 512, 256);
    c.strokeStyle = '#ff5fb0'; c.lineWidth = 10; c.strokeRect(14, 14, 484, 228);
    c.textAlign = 'center'; c.fillStyle = '#5fe3ff'; c.font = 'italic 900 118px Arial Black, Arial'; c.fillText('JERRY', 256, 132, 440);
    c.fillStyle = '#ff8ac6'; c.font = '900 54px Arial'; c.fillText('ROOFTOP', 256, 206, 440);
  });
  panels(g, neon, 7, 3.5, ENDS.map(side => [side * -7.6, 6.6, side * 18]), p => V(p.x, p.y, 0));
  garlands(g, new THREE.SphereGeometry(.075, 6, 5), [0xffd27a, 0x7fe0ff, 0xff9ad0], 7.6, 3.9, [-12, -6, 0, 6, 12]);
  for (const side of ENDS) for (const at of [-12, -6, 0, 6, 12]) f.pole(0x39425f, V(side * 7.6, 0, at), V(side * 7.6, 3.95, at), .05);
  f.addTo(g);
  lit.addTo(g, false, 1, new THREE.MeshBasicMaterial());
  return g;
}

function nightStadium(): THREE.Group {
  const g = new THREE.Group(), f = new Fixtures();
  ground(g, 0x2f7a48);
  g.add(sky({
    stops: [[0, '#050a20'], [.6, '#0c1a42'], [1, '#27407a']],
    paint: c => {
      // No stars: from the court they are as big as a high shuttle, and brighter.
      for (const x of [3072 + 300, 1024 + 300]) { c.fillStyle = '#f3e2ac'; c.beginPath(); c.ellipse(x, 210, 34, 17, 0, 0, TAU); c.fill(); }
    },
  }), buildOutdoorApron('#a8442f', false));
  buildTournament(g, false);
  for (const side of ENDS) bleachers(f, side);
  ring(g, ribbon('JERRY BADMINTON  ★  NIGHT CUP', '#12357e', '#ffb43d'), 9, 16.5, 0, 16.5, 1.5);
  ring(g, crowd(5, '#22407e', '#131f42', ['#2f62c4', '#c4562e', '#d19a2c', '#4a86c9', '#7f3a78', '#38527f']), 9, 16.5, 1.5, 26, 8.6);
  ring(g, ribbon('★  ★  ★  ★  ★  ★  ★  ★', '#0c1a3e', '#5fb4ff'), 12, 26, 8.6, 26, 9.4);
  // Roof edge over the back rows, open above the court.
  ring(g, null, 1, 26, 10.6, 21.5, 11.8, 0x1b2c58);
  const lamps = canvasTex(256, 160, c => {
    c.fillStyle = '#26345c'; c.fillRect(0, 0, 256, 160);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) {
      const at = c.createRadialGradient(28 + x * 50, 30 + y * 50, 4, 28 + x * 50, 30 + y * 50, 22);
      at.addColorStop(0, '#fff8dc'); at.addColorStop(.65, '#ffe9a6'); at.addColorStop(1, '#8a7a52');
      c.fillStyle = at; c.beginPath(); c.arc(28 + x * 50, 30 + y * 50, 21, 0, TAU); c.fill();
    }
  });
  const towers: Point[] = ENDS.flatMap(x => ENDS.map((z): Point => [x * 21, 17, z * 26]));
  panels(g, lamps, 6.4, 4, towers, () => V(0, 0, 0));
  for (const [x, y, z] of towers) f.pole(0x4d5b85, V(x * 1.04, 0, z * 1.04), V(x * 1.04, y, z * 1.04), .32);
  f.addTo(g);
  return g;
}

function championship(): THREE.Group {
  const g = new THREE.Group(), f = new Fixtures(), lit = new Fixtures();
  ground(g, 0x2a1024, 70, 80);
  g.add(buildOutdoorApron('#6d1a35', false));
  buildTournament(g, false, { hoarding: ['#5a0f2c', '#8f1c3c', '#470b24'], wedge: '#b62a4c', stripe: '#d99a2b', tip: '#ffd56a',
    flag: ['#8f1c3c', '#d99a2b'], dark: 0x35102a, main: 0x8f1c3c });
  for (const side of ENDS) bleachers(f, side);
  const seats = crowd(9, '#6b1836', '#2a0d22', ['#a83a3a', '#c98a2c', '#7a3f8f', '#4d5fae', '#b5527a', '#5c3a56']);
  ring(g, ribbon('CHAMPIONSHIP ARENA  ★  GRAND FINAL', '#3a0a20', '#ffc94d'), 8, 16, 0, 16, 1.6);
  ring(g, seats, 9, 16, 1.6, 23, 7);
  ring(g, ribbon('★  JERRY BADMINTON WORLD CHAMPIONSHIP  ★', '#2a0815', '#e8a838'), 8, 23, 7, 23, 8.5);
  ring(g, seats, 9, 23, 8.5, 31, 15, 0x9a7a94);
  const roof = new THREE.Mesh(new THREE.CircleGeometry(32, 48), new THREE.MeshBasicMaterial({ color: 0x170a1c }));
  roof.rotation.x = Math.PI / 2; roof.position.y = 15; roof.scale.y = 1.2;
  g.add(roof);
  // Lighting rig above the stands, not above the court, and spotlights falling on the crowd.
  for (const side of ENDS) {
    const x = side * 9.4;
    for (const y of [10.4, 11.1]) for (const dx of [-.35, .35]) f.pole(0xb98a3a, V(x + dx, y, -14), V(x + dx, y, 14), .05);
    for (let i = 0; i < 14; i++) f.pole(0xb98a3a, V(x - .35, i % 2 ? 10.4 : 11.1, -14 + i * 2), V(x + .35, i % 2 ? 11.1 : 10.4, -12 + i * 2), .035);
    for (let i = 0; i < 7; i++) { f.box(0x231427, x, 10.1, -12 + i * 4, .6, .5, .7); lit.box(0xffe2a0, x, 9.83, -12 + i * 4, .46, .06, .54); }
  }
  const pennant = canvasTex(256, 640, c => {
    const bg = c.createLinearGradient(0, 0, 0, 640); bg.addColorStop(0, '#a3203f'); bg.addColorStop(1, '#5c1030');
    c.fillStyle = bg; c.fill(new Path2D('M0 0 H256 V640 L128 560 L0 640 Z'));
    c.strokeStyle = c.fillStyle = '#ffc94d'; c.lineWidth = 12; c.stroke(new Path2D('M10 6 H246 V620 L128 546 L10 620 Z'));
    c.fill(new Path2D('M78 170 H178 V230 Q178 300 140 314 V352 H168 V376 H88 V352 H116 V314 Q78 300 78 230 Z'));
    c.lineWidth = 14; c.stroke(new Path2D('M78 188 H48 Q48 252 88 262 M178 188 H208 Q208 252 168 262'));
    c.textAlign = 'center'; c.font = '900 64px Arial'; c.fillText('JERRY', 128, 466, 200);
  });
  panels(g, pennant, 2, 5, [-11, -5.5, 5.5, 11].flatMap(x => ENDS.map((end): Point => [x, 9.6, end * 19])), p => V(p.x * .4, p.y, 0));
  // The cup on its stand, level with the scoreboard.
  const outline = ([[0, 0], [.34, 0], [.34, .08], [.1, .16], [.08, .42], [.2, .52], [.42, .78], [.5, 1.2], [.46, 1.2], [.36, .8], [0, .62]] as const)
    .map(([x, y]) => new THREE.Vector2(x, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(outline, 20), new THREE.MeshPhongMaterial({ color: 0xf0b030, emissive: 0x6a3f08, specular: 0xfff0b0, shininess: 60, side: THREE.DoubleSide }));
  cup.position.set(-4.9, 1.25, -10.1); cup.castShadow = true;
  g.add(cup);
  f.box(0x35102a, -4.9, .55, -10.1, 1.3, 1.1, 1.3); f.box(0xd99a2b, -4.9, 1.17, -10.1, 1.45, .14, 1.45);
  f.addTo(g);
  lit.addTo(g, false, 1, new THREE.MeshBasicMaterial());
  return g;
}

/** Scenery of the five courts added in G01. Nothing here is read by collisions, rules or bots. */
export const VENUES = {
  'school-court': school, 'sunset-park': sunset, 'rooftop-court': rooftop, 'night-stadium': nightStadium, 'championship-arena': championship,
};

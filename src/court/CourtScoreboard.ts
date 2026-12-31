import * as T from 'three';
import type { Side } from '../game/types';
import { canvasTex } from './CourtTextures';
import { Solids } from './Solids';

const AT = [4.27, 2.88, -9.93] as const;

/** LED board in a steel cabinet on two braced masts. */
export function createCourtScoreboard(title: string) {
  const root = new T.Group();
  root.name = 'court-scoreboard';
  let last: string | undefined;
  const draw = (c: CanvasRenderingContext2D, near: number, far: number, practice: boolean, labels?: Readonly<Record<Side, string>>) => {
    c.fillStyle = '#05070c'; c.fillRect(0, 0, 1024, 512);
    c.fillStyle = '#12305f'; c.fillRect(0, 0, 1024, 104);
    c.fillStyle = '#d8b04a'; c.fillRect(0, 104, 1024, 5);
    c.textAlign = 'center'; c.fillStyle = '#e8eef8';
    c.font = '600 58px Arial'; c.fillText(title.toUpperCase(), 512, 74, 930);
    if (practice) { c.font = 'bold 92px Arial'; c.fillText('TẬP LUYỆN', 512, 350); }
    else {
      for (const [x, name, points, tone] of [[256, labels?.near ?? 'KAI', near, '#ff9b52'], [768, labels?.far ?? 'MAI', far, '#6fb6ff']] as const) {
        c.fillStyle = '#0b1120'; c.fillRect(x - 238, 128, 476, 366);
        c.fillStyle = tone; c.fillRect(x - 238, 128, 476, 8);
        c.font = 'bold 60px Arial'; c.fillText(name, x, 212, 448);
        c.fillStyle = '#fff8e2'; c.font = 'bold 250px Arial'; c.fillText(String(points), x, 454);
      }
    }
    // Gaps between the LED modules.
    c.fillStyle = 'rgba(0,0,0,.34)';
    for (let x = 128; x < 1024; x += 128) c.fillRect(x - 1, 0, 2, 512);
    for (let y = 128; y < 512; y += 128) c.fillRect(0, y - 1, 1024, 2);
  };
  const map = canvasTex(1024, 512, c => draw(c, 0, 0, false));
  const board = new T.Mesh(new T.PlaneGeometry(3.8, 1.9), new T.MeshBasicMaterial({ map }));
  board.position.set(AT[0], AT[1], AT[2] + .083);
  root.add(board);
  const f = new Solids(), black = 0x15181e, steel = 0xa9b0b9;
  f.box('paint', black, 3.94, 2.04, .14, [...AT], .02);
  // A raised rim, so that the screen lies in its cabinet.
  for (const s of [-1, 1]) { f.box('paint', 0x23272f, 3.96, .07, .2, [AT[0], AT[1] + s * .985, AT[2]], .015); f.box('paint', 0x23272f, .07, 2.04, .2, [AT[0] + s * 1.945, AT[1], AT[2]], .015); }
  for (const x of [AT[0] - 1.25, AT[0] + 1.25]) {
    const corners = [[-.12, -.12], [.12, -.12], [.12, .12], [-.12, .12]] as const, z = AT[2] - .24;
    for (const [dx, dz] of corners) f.bar('steel', steel, [[x + dx, .03, z + dz], [x + dx, 3.6, z + dz]], .022, 8);
    for (let i = 0; i < 9; i++) corners.forEach(([ax, az], k) => { const [bx, bz] = corners[(k + 1) % 4], low = .1 + i * .38; f.bar('steel', steel, [[x + ax, low + (i % 2 ? .38 : 0), z + az], [x + bx, low + (i % 2 ? 0 : .38), z + bz]], .01, 5); });
    f.box('steel', 0x7d858f, .5, .03, .7, [x, .02, z], .006);
    f.box('rubber', 0x2b2f36, .4, .12, .2, [x, .09, z - .24], .02);
  }
  f.bar('rubber', 0x111317, [[AT[0] + 1.6, 1.95, AT[2] - .05], [AT[0] + 1.66, 1.2, AT[2] - .15], [AT[0] + 1.5, .1, AT[2] - .3], [AT[0] + 1.9, .02, AT[2] - .9]], .014, 6);
  root.add(f.build());
  return { root, update(score: Readonly<Record<Side, number>>, practice: boolean, labels?: Readonly<Record<Side, string>>) {
    const key = JSON.stringify([score.near, score.far, practice, labels?.near, labels?.far]);
    if (key === last) return;
    last = key;
    draw(map.image.getContext('2d')!, score.near, score.far, practice, labels);
    map.needsUpdate = true;
    root.userData.score = { ...score };
    root.userData.practice = practice; root.userData.labels = labels ? { ...labels } : undefined;
  } };
}

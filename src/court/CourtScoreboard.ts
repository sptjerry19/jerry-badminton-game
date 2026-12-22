import * as T from 'three';
import type { Side } from '../game/types';
import { canvasTex } from './CourtTextures';

export function createCourtScoreboard(title: string) {
  const root = new T.Group();
  root.name = 'court-scoreboard';
  let last: string | undefined;
  const draw = (c: CanvasRenderingContext2D, near: number, far: number, practice: boolean, labels?: Readonly<Record<Side, string>>) => {
    c.fillStyle = '#101a31';
    c.fillRect(0, 0, 1024, 512);
    c.fillStyle = '#204582';
    c.fillRect(0, 0, 1024, 142);
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = 'bold 68px Arial';
    c.fillText(title, 512, 91, 930);
    if (practice) c.fillText('TẬP LUYỆN', 512, 342);
    else {
      c.font = 'bold 55px Arial';
      c.fillText(labels?.near ?? 'KAI', 250, 240, 456);
      c.fillText(labels?.far ?? 'MAI', 774, 240, 456);
      c.font = 'bold 182px Arial';
      c.fillText(String(near), 250, 442);
      c.fillText(String(far), 774, 442);
    }
  };
  const map = canvasTex(1024, 512, c => draw(c, 0, 0, false));
  const board = new T.Mesh(new T.PlaneGeometry(3.8, 1.9), new T.MeshBasicMaterial({ map, side: T.DoubleSide }));
  board.position.set(4.27, 2.88, -9.845);
  root.add(board);
  const poles = new T.BoxGeometry(.10, 2, .10);
  const base = new T.MeshStandardMaterial({ color: 0x132542 });
  for (const x of [3.02, 5.52]) {
    const pole = new T.Mesh(poles, base);
    pole.position.set(x, 1, -9.91);
    root.add(pole);
  }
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
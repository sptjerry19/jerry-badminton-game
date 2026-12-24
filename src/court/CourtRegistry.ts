import * as T from 'three';
import type { Side } from '../game/types';
import { buildPlayableMat, buildOutdoorApron } from './CourtView';
import { buildNet } from './NetView';
import { buildPark } from './Park';
import { buildStructures } from './Structures';
import { buildHall } from './Hall';
import { buildLighting } from './Lighting';
import { VENUES } from './Venues';
import { buildTournament } from './Tournament';
import { createCourtScoreboard } from './CourtScoreboard';
import { releaseCourtResources } from './CourtSceneResources';

export const COURT_VISUALS = {
  'jerry-outdoor': { name: 'Jerry Outdoor', background: 0x9ec8e6 },
  'training-center': { name: 'Training Center', background: 0xdfe5ec },
  'professional-arena': { name: 'Professional Arena', background: 0x11182d },
  'school-court': { name: 'School Court', background: 0x9ec8e6 },
  'sunset-park': { name: 'Sunset Park', background: 0xee7a5a },
  'rooftop-court': { name: 'Rooftop Court', background: 0x2f4596 },
  'night-stadium': { name: 'Night Stadium', background: 0x0c1a42 },
  'championship-arena': { name: 'Championship Arena', background: 0x170a1c },
} as const;
export type CourtVisualId = keyof typeof COURT_VISUALS;
/** Haze that separates distant scenery from play. */
const HAZE: Partial<Record<CourtVisualId, number>> = {
  'jerry-outdoor': 0xc5e4ff, 'school-court': 0xc5e4ff, 'sunset-park': 0xf0a088, 'rooftop-court': 0x5a58a8,
};
type Scenery = { root: T.Group; board: ReturnType<typeof createCourtScoreboard>; fog: T.Fog | null; background: T.Color };

function scenery(id: CourtVisualId): Scenery {
  const root = new T.Group();
  root.name = id;
  try {
    if (id === 'jerry-outdoor') {
      root.add(buildPark(), buildStructures(), buildOutdoorApron());
      buildTournament(root, false);
    }
    else if (id !== 'training-center' && id !== 'professional-arena') root.add(VENUES[id]());
    else {
      const floor = new T.Mesh(new T.PlaneGeometry(18, 26), new T.MeshStandardMaterial({
        color: id === 'training-center' ? 0x647c99 : 0x263b56, roughness: 0.85,
      }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      root.add(floor, buildHall(id === 'professional-arena' ? 'arena' : 'training'));
      if (id === 'professional-arena') buildTournament(root, false);
    }
    const board = createCourtScoreboard(COURT_VISUALS[id].name);
    root.add(board.root);
    const { sun, hemi } = buildLighting(id);
    root.add(sun, sun.target, hemi);
    const haze = HAZE[id];
    return { root, board, fog: haze === undefined ? null : new T.Fog(haze, 14, 90),
      background: new T.Color(COURT_VISUALS[id].background) };
  } catch (error) {
    releaseCourtResources(root);
    throw error;
  }
}

/** Everything behind this line can stand between the far player's camera and the court: hoardings, canopy, scoreboard. */
const FAR_END = new T.Plane(new T.Vector3(0, 0, 1), 9.2);
/** Ground stays, however far back the camera goes. */
const isGround = (mesh: T.Mesh) => new T.Box3().setFromObject(mesh).max.y < .06;

/** Owns the graphics only. No simulation, model, canvas or event listeners. */
export class CourtScene {
  readonly root = new T.Group();
  readonly playable = new T.Group();
  private readonly originalFog: T.Scene['fog'];
  private readonly originalBackground: T.Scene['background'];
  private active: Scenery | undefined;
  private visualId: CourtVisualId | undefined;
  private score: Record<Side, number> = { near: 0, far: 0 };
  private practice = false;
  private labels: Readonly<Record<Side, string>> | undefined;
  private disposed = false;

  constructor(private readonly scene: T.Scene, initialId: CourtVisualId) {
    this.originalFog = scene.fog;
    this.originalBackground = scene.background;
    this.root.name = 'court-scene';
    this.playable.name = 'court-playable';
    const mat = buildPlayableMat();
    mat.name = 'court-mat';
    const net = buildNet();
    net.name = 'court-net';
    this.playable.add(mat, net);
    this.root.add(this.playable);
    try { this.switchTo(initialId); scene.add(this.root); }
    catch (error) { this.dispose(); throw error; }
  }

  get id(): CourtVisualId | undefined { return this.visualId; }

  switchTo(id: CourtVisualId): void {
    if (this.disposed) throw new Error('CourtScene is disposed');
    if (id === this.visualId) return;
    const next = scenery(id);
    try { next.board.update(this.score, this.practice, this.labels); }
    catch (error) { releaseCourtResources(next.root); throw error; }
    const previous = this.active;
    this.root.add(next.root);
    this.scene.fog = next.fog;
    this.scene.background = next.background;
    this.active = next;
    this.visualId = id;
    if (previous) releaseCourtResources(previous.root);
  }

  /** Leave out what stands behind the far baseline, for a camera on that side. Lasts until the court changes or it is turned off. */
  openFarEnd(open: boolean): void {
    this.active?.root.traverse(object => {
      if (!(object instanceof T.Mesh)) return;
      const planes = open && !isGround(object) ? [FAR_END] : null;
      for (const material of [object.material].flat() as T.Material[]) {
        if (Boolean(material.clippingPlanes) === Boolean(planes)) continue;
        material.clippingPlanes = planes;
        material.needsUpdate = true;
      }
    });
  }

  updateScore(score: Readonly<Record<Side, number>>, practice = false, labels?: Readonly<Record<Side, string>>): void {
    if (this.disposed) return;
    this.score = { ...score };
    this.practice = practice;
    this.labels = labels;
    this.active?.board.update(this.score, practice, labels);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.active && this.scene.fog === this.active.fog) this.scene.fog = this.originalFog;
    if (this.active && this.scene.background === this.active.background) this.scene.background = this.originalBackground;
    releaseCourtResources(this.root);
    this.active = undefined;
    this.visualId = undefined;
  }
}
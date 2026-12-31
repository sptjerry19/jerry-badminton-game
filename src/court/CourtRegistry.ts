import * as T from 'three';
import type { Side } from '../game/types';
import { buildPlayableMat, leafy, matPicture, type LeafyCourt } from './CourtView';
import { skyLight } from './Environment';
import { buildNet } from './NetView';
import { championship, nightStadium, professional } from './Arena';
import { buildHall } from './Hall';
import { buildLighting } from './Lighting';
import { loadIbl } from './Ibl';
import { park, rooftop, school, sunset } from './Venues';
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
/** Scenery of each court. Nothing here is read by collisions, rules or bots. */
const BUILD: Record<CourtVisualId, () => T.Group> = {
  'jerry-outdoor': park, 'training-center': buildHall, 'professional-arena': professional, 'school-court': school,
  'sunset-park': sunset, 'rooftop-court': rooftop, 'night-stadium': nightStadium, 'championship-arena': championship,
};
/** Haze that separates distant scenery from play. */
const HAZE: Partial<Record<CourtVisualId, number>> = {
  'jerry-outdoor': 0xc5e4ff, 'school-court': 0xc5e4ff, 'sunset-park': 0xf0a088, 'rooftop-court': 0x5a58a8,
};
type Scenery = { root: T.Group; board: ReturnType<typeof createCourtScoreboard>; fog: T.Fog | null; background: T.Color; hemi: T.HemisphereLight; ibl: number };

function scenery(id: CourtVisualId): Scenery {
  const root = new T.Group();
  root.name = id;
  try {
    root.add(BUILD[id]());
    const board = createCourtScoreboard(COURT_VISUALS[id].name);
    root.add(board.root);
    const { sun, hemi, ibl } = buildLighting(id);
    root.add(sun, sun.target, hemi);
    const haze = HAZE[id];
    return { root, board, hemi, ibl, fog: haze === undefined ? null : new T.Fog(haze, 22, 160),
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
  private readonly mat: T.MeshLambertMaterial;
  /** The court whose tree shadows are on the mat now. */
  private shaded: LeafyCourt | undefined;
  private active: Scenery | undefined;
  private light: T.Texture | undefined;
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
    this.shaded = leafy(initialId);
    const mat = buildPlayableMat(initialId);
    mat.name = 'court-mat';
    this.mat = mat.material as T.MeshLambertMaterial;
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
    this.dropLight();
    void loadIbl(id).then(map => this.lightWith(next, map));
    const shaded = leafy(id);
    if (shaded === this.shaded) return;
    this.shaded = shaded;
    this.mat.map?.dispose();
    this.mat.map = matPicture(shaded);
  }

  /** The picture replaces the plain fill light. One that arrives after its court has gone is thrown away. */
  private lightWith(court: Scenery, map: T.Texture | undefined): void {
    if (this.active !== court) { map?.dispose(); return; }
    if (!map) return;
    this.light = this.scene.environment = map;
    this.scene.environmentIntensity = court.ibl;
    court.hemi.visible = false;
    skyLight(court.ibl);
  }

  private dropLight(): void {
    if (this.scene.environment === this.light) this.scene.environment = null;
    skyLight(0);
    this.light?.dispose();
    this.light = undefined;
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
    this.dropLight();
    releaseCourtResources(this.root);
    this.active = undefined;
    this.visualId = undefined;
  }
}
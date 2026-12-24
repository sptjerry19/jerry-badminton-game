import * as THREE from 'three';
import type { CourtVisualId } from './CourtRegistry';

/** Changes from the daylight default: key light colour, strength and place, then the sky and ground fill. */
interface LightLook { sun?: number; power?: number; from?: readonly [number, number, number]; sky?: number; ground?: number; fill?: number }

const LOOKS: Partial<Record<CourtVisualId, LightLook>> = {
  'training-center': { sun: 0xf2f5ff, power: 1.65, from: [2, 10.5, 2] },
  'professional-arena': { sun: 0xdde6ff, power: 3.2, from: [-5, 11, -3], fill: .65 },
  'sunset-park': { sun: 0xffb27a, power: 2.5, from: [-12, 11, -7], sky: 0xffd9d6, ground: 0xd98a6a, fill: 1.3 },
  'rooftop-court': { sun: 0xffe2c8, power: 2, from: [7, 14, 5], sky: 0xc4ccff, ground: 0xe8a08c, fill: 1.2 },
  'night-stadium': { sun: 0xf3f7ff, power: 2.3, from: [8, 15, 8], sky: 0xdfe8ff, ground: 0x9fb4c8, fill: 1.7 },
  'championship-arena': { sun: 0xfff1de, power: 2.4, from: [4, 15, 5], sky: 0xf6ecff, ground: 0xc9a3ae, fill: 1.7 },
};

/** The one shadow-casting key light and the fill of a court. */
export function buildLighting(id: CourtVisualId = 'jerry-outdoor'): { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight } {
  const { sun: color = 0xfff2dc, power = 2.15, from = [10, 16, 7], sky = 0xe2f2ff, ground = 0xffd8b0, fill = 1.37 } = LOOKS[id] ?? {};
  const hemi = new THREE.HemisphereLight(sky, ground, fill);
  const sun = new THREE.DirectionalLight(color, power);
  sun.position.set(...from);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  c.left = -11; c.right = 11; c.top = 11; c.bottom = -11; c.near = 2; c.far = 40;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.012;
  return { sun, hemi };
}

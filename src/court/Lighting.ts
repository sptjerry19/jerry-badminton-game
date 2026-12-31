import * as THREE from 'three';
import type { CourtVisualId } from './CourtRegistry';

/** Changes from the daylight default: key light colour, strength and place, strength of the light picture, then the sky and ground fill that stands in until the picture is loaded. `stands`: rows of seats close the court in, and nothing behind them catches a shadow. */
interface LightLook { sun?: number; power?: number; from?: readonly [number, number, number]; ibl?: number; sky?: number; ground?: number; fill?: number; stands?: true }

const LOOKS: Partial<Record<CourtVisualId, LightLook>> = {
  'jerry-outdoor': { stands: true },
  'training-center': { sun: 0xf2f5ff, power: 1.5, from: [2, 10.5, 2], ibl: .62 },
  'professional-arena': { sun: 0xeaf0ff, power: 2.3, from: [-5, 13, 5], ibl: .34, sky: 0xe4ebff, ground: 0x8fa0c0, fill: 1.35, stands: true },
  'school-court': { from: [-6, 16, -9] },
  'sunset-park': { sun: 0xffb27a, power: 2.4, from: [-6, 10, -12], ibl: .55, sky: 0xffd9d6, ground: 0xd98a6a, fill: 1.3 },
  'rooftop-court': { sun: 0xffe2c8, power: 1.9, from: [7, 14, 5], ibl: .6, sky: 0xc4ccff, ground: 0xe8a08c, fill: 1.2 },
  'night-stadium': { sun: 0xf3f7ff, power: 2.5, from: [8, 15, 8], ibl: .38, sky: 0xdfe8ff, ground: 0x9fb4c8, fill: 1.7, stands: true },
  'championship-arena': { sun: 0xfff1de, power: 2.4, from: [4, 15, 5], ibl: .3, sky: 0xf6ecff, ground: 0xc9a3ae, fill: 1.7, stands: true },
};

/** Where the key light of a court shines from, towards the middle of the court. */
export function sunOf(id: CourtVisualId): readonly [number, number, number] { return LOOKS[id]?.from ?? [10, 16, 7]; }

/** The one shadow-casting key light and the fill of a court. */
export function buildLighting(id: CourtVisualId = 'jerry-outdoor'): { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; ibl: number } {
  const { sun: color = 0xfff2dc, power = 2.9, ibl = .5, sky = 0xe2f2ff, ground = 0xffd8b0, fill = 1.37, stands } = LOOKS[id] ?? {};
  const hemi = new THREE.HemisphereLight(sky, ground, fill);
  const sun = new THREE.DirectionalLight(color, power);
  sun.position.set(...sunOf(id));
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  c.left = -11; c.right = 11; c.top = 11; c.bottom = -11; c.near = 2; c.far = 40;
  // Turned to lie along the court, a narrower map covers it with as many points to a metre.
  if (stands) { c.up.set(0, 0, -1); c.left = -7; c.right = 7; sun.shadow.mapSize.x = 1304; }
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.012;
  return { sun, hemi, ibl };
}

/** Make three's soft shadow filter cheaper with the same result: one turn of the five sample points for a pixel instead of five, and no look-up on faces the light cannot reach. Call before the first picture. */
export function leanShadows(): void {
  const points = Array.from({ length: 5 }, (_, i) => { const r = Math.sqrt((i + .5) / 5), a = i * 2.399963229728653; return `vec2( ${(r * Math.cos(a)).toFixed(6)}, ${(r * Math.sin(a)).toFixed(6)} )`; });
  const chunk = THREE.ShaderChunk;
  chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment
    .replaceAll('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', '$& vec2 turn = vec2( cos( phi ), sin( phi ) ); mat2 spin = mat2( turn, - turn.y, turn.x );')
    .replace(/vogelDiskSample\( (\d), 5, phi \)/g, (_, i) => `( spin * ${points[+i]} )`);
  chunk.lights_fragment_begin = chunk.lights_fragment_begin
    .replace('( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', '( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap');
}

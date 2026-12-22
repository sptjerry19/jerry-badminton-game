import * as THREE from 'three';
import { buildCourt } from './CourtView';
import { buildNet } from './NetView';
import { buildPark } from './Park';
import { buildStructures } from './Structures';
import { buildLighting } from './Lighting';

/** Daylight outdoor court. Haze separates distant trees and buildings from play. */
export function buildEnvironment(scene: THREE.Scene): THREE.DirectionalLight {
  const { sun, hemi } = buildLighting();
  scene.fog = new THREE.Fog(0xc5e4ff, 14, 90);
  scene.add(buildPark(), buildStructures(), buildCourt(), buildNet(), hemi, sun, sun.target);
  return sun;
}

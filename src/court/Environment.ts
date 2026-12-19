import * as THREE from 'three';
import { buildCourt } from './CourtView';
import { buildNet } from './NetView';
import { buildHall } from './Hall';
import { buildLighting } from './Lighting';

/** Adds court, net, hall and lights to the scene; returns the sun for shadow tuning. */
export function buildEnvironment(scene: THREE.Scene): THREE.DirectionalLight {
  const { sun, hemi } = buildLighting();
  scene.add(buildHall(), buildCourt(), buildNet(), hemi, sun, sun.target);
  return sun;
}

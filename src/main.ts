import './style.css';
import './ui/match.css';
import * as THREE from 'three';
import { leanShadows } from './court/Lighting';
import { Game } from './game/Game';
import { usePhonePictures } from './player/HumanTextures';
import { endBoot } from './ui/BootScreen';
import { applyWaitingUpdate, keepOffline } from './pwa/offline';

// Before the game exists there is no match to disturb, so this is the only place a new version may take over.
if (import.meta.env.PROD) await applyWaitingUpdate();

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap removed in three r187 (falls back to PCF)
leanShadows();
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
if (matchMedia('(pointer: coarse)').matches) usePhonePictures(renderer);

try {
  new Game(canvas, renderer).start();
  window.setTimeout(endBoot, 15000);
} catch (error) {
  document.getElementById('boot-loading')?.classList.add('is-failed');
  const message = document.querySelector('#boot-loading p');
  if(message) message.textContent = 'Không tải được game. Vui lòng tải lại trang.';
  throw error;
}
if (import.meta.env.PROD) keepOffline();

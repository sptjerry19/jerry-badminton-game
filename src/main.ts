import './style.css';
import './ui/match.css';
import * as THREE from 'three';
import { Game } from './game/Game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap removed in three r187 (falls back to PCF)
renderer.outputColorSpace = THREE.SRGBColorSpace;

new Game(canvas, renderer).start();

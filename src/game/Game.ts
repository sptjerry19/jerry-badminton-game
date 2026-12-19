import * as THREE from 'three';
import { config } from './GameConfig';
import { GameLoop } from './GameLoop';
import { GameEvents } from './GameEvents';
import { InputManager } from '../core/InputManager';
import { wrapAngle } from '../core/math';
import { buildEnvironment } from '../court/Environment';
import { ShuttleController } from '../shuttle/ShuttleController';
import { ShuttleView } from '../shuttle/ShuttleView';
import { loadCharacter } from '../player/CharacterLoader';
import { KAI_RIG_DEF, type ChibiRig } from '../player/ChibiRig';
import { createPose } from '../player/Pose';
import { PlayerController } from '../player/PlayerController';
import { CameraController } from '../camera/CameraController';
import { AimRing, aimIsValid, computeAimPoint } from '../camera/AimRing';
import { emptyIntent, type PlayerIntent } from './types';
import { installDevHooks, type DevRuntime } from './DevHooks';

interface Figure { root: THREE.Object3D; rig: ChibiRig }

/** Wires scene, court, shuttle, Kai, camera, input and the fixed-step loop. */
export class Game {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(config.camera.fov, 1, 0.1, 200);
  readonly events = new GameEvents();
  readonly shuttle = new ShuttleController(this.events);
  readonly kai = new PlayerController('kai', 'near');
  readonly mai = new PlayerController('mai', 'far');
  readonly cam = new CameraController(this.camera);
  readonly input: InputManager;
  readonly runtime: DevRuntime = { forceRun: false, freeCam: false };
  readonly aimPoint = new THREE.Vector3(0, 0, -3);
  aimValid = false;

  private readonly shuttleView: ShuttleView;
  private readonly aimRing: AimRing;
  private readonly loop: GameLoop;
  private readonly overlay: HTMLElement | null;
  private kaiFig: Figure | null = null;
  private maiFig: Figure | null = null;
  private readonly kaiPrev = new THREE.Vector3();
  private kaiPrevYaw = 0;
  private readonly pose = createPose();
  private readonly intent: PlayerIntent = emptyIntent();
  private readonly maiIntent: PlayerIntent = emptyIntent();
  private readonly camPos = new THREE.Vector3();
  private readonly camFwd = new THREE.Vector3();
  private readonly pivot = new THREE.Vector3();

  constructor(private canvas: HTMLCanvasElement, readonly renderer: THREE.WebGLRenderer) {
    this.scene.background = new THREE.Color(0x9ec8e6);
    buildEnvironment(this.scene);
    this.shuttleView = new ShuttleView(this.shuttle);
    this.scene.add(this.shuttleView.root);
    this.aimRing = new AimRing(this.scene);

    this.kai.pos.set(0, 0, 3);
    this.mai.pos.set(0, 0, -3);
    this.mai.facingYaw = Math.PI;
    this.maiIntent.facingYaw = Math.PI;
    this.maiIntent.aim.set(0, 0, 3);
    this.kaiPrev.copy(this.kai.pos);
    this.cam.yaw = 0;

    this.input = new InputManager(canvas);
    this.overlay = document.getElementById('start-overlay');
    this.overlay?.addEventListener('click', () => this.input.requestPointerLock());
    window.addEventListener('resize', () => this.resize());
    this.resize();

    void this.loadFigure('/models/kai.glb', (f) => { this.kaiFig = f; });
    void this.loadFigure('/models/mai.glb', (f) => { this.maiFig = f; });

    installDevHooks({
      shuttle: this.shuttle, events: this.events, runtime: this.runtime, camera: this.camera,
      kai: this.kai, cam: this.cam, teleportKai: (x, z) => this.teleportKai(x, z), aim: () => ({ point: this.aimPoint, valid: this.aimValid }), renderer,
    });

    this.loop = new GameLoop({
      fixedDt: () => config.physics.fixedDt,
      maxFrameDt: () => config.physics.maxFrameDt,
      step: (dt) => this.step(dt),
      render: (alpha, frameDt) => this.render(alpha, frameDt),
    });
  }

  teleportKai(x: number, z: number): void {
    this.kai.pos.set(x, 0, z); this.kai.vel.set(0, 0, 0);
    this.kaiPrev.copy(this.kai.pos); this.kaiPrevYaw = this.kai.facingYaw;
  }

  start(): void { this.loop.start(); }

  private get running(): boolean { return this.input.pointerLocked || this.runtime.forceRun; }

  private async loadFigure(url: string, set: (f: Figure) => void): Promise<void> {
    try {
      const { root, rig } = await loadCharacter(url, KAI_RIG_DEF);
      rig.apply(createPose());
      this.scene.add(root);
      set({ root, rig });
      this.placeFigures(1);
    } catch (err) { console.error(`[character] failed to load ${url}`, err); }
  }

  private resize(): void {
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  private buildIntent(): PlayerIntent {
    const f = this.input.state.sampleFrame(this.cam.yaw, this.cam.pitch);
    const i = this.intent;
    i.moveX = f.moveX; i.moveY = f.moveY; i.sprint = f.sprint;
    i.jumpPressed = f.jumpPressed; i.lungePressed = f.lungePressed;
    i.powerHeld = f.powerHeld; i.powerPressed = f.powerPressed; i.powerReleased = f.powerReleased;
    i.softHeld = f.softHeld; i.softPressed = f.softPressed; i.softReleased = f.softReleased;
    i.backHeld = f.backHeld; i.cancel = f.cancelActions;
    i.facingYaw = this.cam.yaw;
    this.cam.poseNow(this.camPos, this.camFwd);
    computeAimPoint(this.camPos, this.camFwd, this.kai.side, i.aim);
    return i;
  }

  private step(dt: number): void {
    if (!this.running) {
      this.input.state.clear();
      this.kaiPrev.copy(this.kai.pos); this.kaiPrevYaw = this.kai.facingYaw; // no interpolation shimmer while paused
      return;
    }
    const intent = this.buildIntent();
    this.kaiPrev.copy(this.kai.pos);
    this.kaiPrevYaw = this.kai.facingYaw;
    this.kai.step(dt, intent);
    this.mai.step(dt, this.maiIntent);
    this.aimPoint.copy(intent.aim);
    this.aimValid = aimIsValid(this.aimPoint, this.kai.side);
    this.shuttle.step(dt, []);
    this.events.flush();
  }

  /** Character roots hold the (interpolated) body position and yaw; the pose is neutral until Task 8. */
  private placeFigures(alpha: number): void {
    if (this.kaiFig) {
      this.kaiFig.root.position.lerpVectors(this.kaiPrev, this.kai.pos, alpha);
      this.kaiFig.root.rotation.y = this.kaiPrevYaw + wrapAngle(this.kai.facingYaw - this.kaiPrevYaw) * alpha;
      this.kaiFig.rig.apply(this.pose);
    }
    if (this.maiFig) {
      this.maiFig.root.position.copy(this.mai.pos);
      this.maiFig.root.rotation.y = this.mai.facingYaw;
      this.maiFig.rig.apply(this.pose);
    }
  }

  private render(alpha: number, frameDt: number): void {
    if (this.running && !this.runtime.freeCam) { // mouse turns the camera every rendered frame, whatever the sim rate
      const m = this.input.consumeMouseDelta();
      this.cam.applyMouse(m.dx, m.dy, m.wheel);
    }
    this.placeFigures(alpha);
    this.shuttleView.sync(alpha);
    if (!this.runtime.freeCam) {
      this.pivot.lerpVectors(this.kaiPrev, this.kai.pos, alpha);
      this.pivot.y += config.camera.targetHeight;
      this.cam.update(frameDt, this.pivot, { sprinting: this.kai.sprinting });
    }
    this.aimRing.update(this.aimPoint, this.aimValid);
    this.aimRing.setVisible(this.running);
    this.overlay?.classList.toggle('hidden', this.running);
    this.renderer.render(this.scene, this.camera);
  }
}

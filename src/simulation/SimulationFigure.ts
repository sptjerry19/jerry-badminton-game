import * as THREE from 'three';
import { GLTFLoader } from '../core/GltfLoader';
import type { GameEvents } from '../game/GameEvents';
import { AnimationController } from '../player/AnimationController';
import { BodyHitbox } from '../player/BodyHitbox';
import { loadCharacter } from '../player/CharacterLoader';
import { ATHLETE_RIG_DEF, type ChibiRig } from '../player/ChibiRig';
import type { PlayerController } from '../player/PlayerController';
import { createPose } from '../player/Pose';
import type { ShuttleController } from '../shuttle/ShuttleController';
import { ServeSystem } from '../shots/ServeSystem';
import { SwingSystem } from '../shots/SwingSystem';

/** Model-derived kinematics and match-owned state; no renderer, scene or DOM required. */
export interface SimulationFigure {
  root: THREE.Group;
  rig: ChibiRig;
  animation: AnimationController;
  swing: SwingSystem;
  serve: ServeSystem;
  body: BodyHitbox;
  local: THREE.Vector3;
  prev: THREE.Vector3;
  yaw: number;
  action: PlayerController['lungeDive']['state'];
  distance: number;
  /** How the rally ended for this player while it is shown, and whether a service is being prepared. Only the picture reads them. */
  mood: 'celebrate' | 'sad' | null;
  tossing: boolean;
}

/** Parse the same self-contained, game-ready athlete model from an in-memory GLB. */
export async function parseSimulationTemplate(bytes: ArrayBuffer): Promise<THREE.Group> {
  const template = (await new GLTFLoader().parseAsync(bytes, '')).scene;
  if (template.userData.gameReady !== true) throw new Error('Expected a pre-batched simulation athlete GLB');
  return template;
}

/** Create the exact gameplay armature and sharing points used by replay and the rendered match. */
export async function createSimulationFigure(
  template: THREE.Group,
  player: PlayerController,
  shuttle: ShuttleController,
  events: GameEvents,
  rng: () => number,
  palette?: Record<string, number>,
  motion = player.motion,
): Promise<SimulationFigure> {
  const { root, rig } = await loadCharacter(template, ATHLETE_RIG_DEF, palette, motion.hand);
  rig.apply(createPose());
  root.position.copy(player.pos);
  root.rotation.y = player.facingYaw;
  const swing = new SwingSystem(player, rig, events, rng);
  return {
    root, rig, animation: new AnimationController(rig), swing,
    serve: new ServeSystem(player, swing, shuttle, events),
    body: new BodyHitbox(player.side), local: new THREE.Vector3(), prev: player.pos.clone(),
    yaw: player.facingYaw, action: 'none', distance: 0, mood: null, tossing: false,
  };
}

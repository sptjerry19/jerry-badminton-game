import type { PerspectiveCamera } from 'three';

type Point = readonly [x: number, y: number, z: number];
/** One fixed place to watch from. `farEnd`: stands behind the far baseline, where the scoreboard would be in the way. */
export interface ReplayAngle { readonly label: string; readonly from: Point; readonly at: Point; readonly up: Point; readonly fov: number; readonly farEnd?: boolean }
/** Camera tunables, in metres and degrees. The court sits above the middle, clear of the controls. The first one is shown first; from the side and from above, the near team is on the left as in the score. */
export const replayAngles: readonly ReplayAngle[] = [
  { label: 'Cuối sân gần', from: [0, 5.6, 12.4], at: [0, -.9, 0], up: [0, 1, 0], fov: 50 },
  { label: 'Cuối sân xa', from: [0, 5.6, -12.4], at: [0, -.9, 0], up: [0, 1, 0], fov: 50, farEnd: true },
  { label: 'Bên hông', from: [6.6, 5, 0], at: [.8, 0, 0], up: [0, 1, 0], fov: 70 },
  { label: 'Từ trên cao', from: [.85, 11.4, 0], at: [.85, 0, 0], up: [-1, 0, 0], fov: 50 },
];
/** Put the camera there. */
export function placeCamera(camera: PerspectiveCamera, { from, at, up, fov }: Omit<ReplayAngle, 'label'>): void {
  camera.position.set(...from); camera.up.set(...up); camera.lookAt(...at);
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

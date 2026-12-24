import * as THREE from 'three';
import { expect, it } from 'vitest';
import { SeatMarkers } from '../../src/fx/SeatMarkers';
import type { SeatId, Side } from '../../src/game/types';

const ids = ['s1', 's2', 's3', 's4'] as const;
const spots: Record<SeatId, [Side, number, number]> = { s1: ['near', 1.5, 4], s2: ['near', -1.5, 4], s3: ['far', -1.5, -4], s4: ['far', 1.5, -4] };
function court() {
  const scene = new THREE.Scene(), markers = new SeatMarkers(scene);
  const seats = ids.map(id => {
    const [side, x, z] = spots[id], root = new THREE.Group(); root.position.set(x, 0, z);
    return { id, side, figure: { root } };
  });
  const pin = () => scene.getObjectByName('ServerPin');
  return { markers, pin, show: (viewer: SeatId, server: SeatId | null) => markers.update(seats, viewer, server, new THREE.Vector3(0, 3, 9), []) };
}

it('E02-05 mũi tên trên đầu chỉ người giao từ cả bốn ghế, kể cả khi thân mình che mất vòng chân', () => {
  const { show, pin } = court();
  for (const server of ['s1', 's4'] as const) for (const viewer of ids) {
    show(viewer, server);
    // The server sees the serve prompt instead of an arrow over their own head.
    expect(pin()?.visible ?? false).toBe(viewer !== server);
    if (viewer !== server) expect(pin()!.position.toArray()).toEqual([spots[server]![1], expect.any(Number), spots[server]![2]]);
  }
});
it('E02-05 mũi tên tắt khi hết lượt giao và khi rời trận', () => {
  const { markers, show, pin } = court();
  show('s1', 's4'); expect(pin()!.visible).toBe(true);
  show('s1', null); expect(pin()!.visible).toBe(false);
  show('s1', 's3'); markers.clear(); expect(pin()!.visible).toBe(false);
});

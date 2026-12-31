import crowdUrl from '../public/models/crowd.glb?url&inline';
import { afterEach, expect, it, vi } from 'vitest';
import { BatchedMesh, Color, Matrix4, Texture, TextureLoader } from 'three';
import { GLTFLoader } from '../src/core/GltfLoader';
import { seatSpectators, standSeats, type Seat } from '../src/court/Spectators';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('gives neighbouring officials different bodies and leaves the guests as they were', async () => {
  const model = await new GLTFLoader().parseAsync(await (await fetch(crowdUrl)).arrayBuffer(), '');
  vi.stubGlobal('document', {});
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  vi.spyOn(TextureLoader.prototype, 'loadAsync').mockResolvedValue(new Texture<HTMLImageElement>());
  const seated = async (seats: Seat[]) => {
    let root!: ReturnType<typeof seatSpectators>;
    await new Promise<void>(done => { root = seatSpectators(seats, done); });
    return root.children.map(part => seats.map((_, i) => {
      const mesh = part as BatchedMesh, at = new Matrix4(), colour = new Color();
      mesh.getMatrixAt(i, at); mesh.getColorAt(i, colour);
      return { body: mesh.getGeometryIdAt(i), at: at.toArray(), colour: colour.getHex() };
    }));
  };
  const guests = standSeats(1), officials = Array.from({ length: 8 }, (_, i): Seat => ({ x: i, y: 0, z: 0, yaw: 0, official: true }));
  const alone = await seated(guests), together = await seated([...officials, ...guests]);
  together.forEach((part, p) => {
    const row = part.slice(0, officials.length);
    expect(new Set(row.map(o => o.body)).size).toBe(3);
    row.slice(1).forEach((o, i) => expect(o.body).not.toBe(row[i]!.body));
    expect(new Set(row.map(o => o.colour)).size).toBe(1);
    expect(part.slice(officials.length)).toEqual(alone[p]);
  });
});

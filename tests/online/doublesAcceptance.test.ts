import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraController } from '../../src/camera/CameraController';
import { COURT } from '../../src/court/CourtGeometry';
import { blocksView, SeatMarkers } from '../../src/fx/SeatMarkers';
import { config } from '../../src/game/GameConfig';
import { GameEvents } from '../../src/game/GameEvents';
import { emptyIntent, other, type SeatId, type Side } from '../../src/game/types';
import { seatSide } from '../../src/net/LobbyProtocol';
import type { PlayerKey } from '../../src/net/Protocol';
import { OnlineMatch } from '../../src/online/OnlineMatch';
import { PlayerController } from '../../src/player/PlayerController';
import { solveByApex } from '../../src/shots/ShotSolver';
import { SwingSystem } from '../../src/shots/SwingSystem';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { createSimulationFigure, type SimulationFigure } from '../../src/simulation/SimulationFigure';
import { openRally, place } from '../acceptance/doublesMatch';
import { athlete, doublesMatch, OnlineTable, TICK_MS, type Seat } from './onlineTable';

const ALL: SeatId[] = ['s1', 's2', 's3', 's4'];
type Device = 'pc' | 'phone';

/** Game's figures and shuttle for one member, without a renderer, drawn every `every` ticks. */
async function screen(seat: Seat, every: number) {
  const events = new GameEvents(), shuttle = new ShuttleController(events), me = seat.state.seat!;
  const players = Object.fromEntries(ALL.map(id => [id, new PlayerController('kai', seatSide('doubles', id), id)])) as Record<SeatId, PlayerController>;
  const figures = {} as Record<SeatId, SimulationFigure>, struck: { by: PlayerKey; own: boolean }[] = [], drawn: Vector3[] = [];
  for (const id of ALL) figures[id] = await createSimulationFigure(await athlete(), players[id], shuttle, events, () => .5);
  const match = new OnlineMatch(seat.session, seatSide('doubles', me), {
    player: key => players[key as SeatId], figure: key => figures[key as SeatId], shuttle, effects: {},
    placed() {}, missed() {}, landed() {}, called() {}, struck: ({ by, own }) => { struck.push({ by, own }); },
  }, me);
  return { every, match, shuttle, struck, drawn };
}

/**
 * A high shuttle comes down between A1 and A2 and both go for it with real commands over the network, A1's first.
 * Where they stand decides when each racket meets it.
 */
async function contest(rttMs: number, devices: { s1: Device; s2: Device }, at: { s1: [number, number]; s2: [number, number] }) {
  const table = new OnlineTable();
  table.mode = 'stream'; table.profile = { rttMs, jitterMs: 0, lossPercent: 0 };
  const { seats, match } = await doublesMatch(table, 4), d = match.doubles!;
  for (const s of seats) { s.auto = false; s.session.client!.set({ moveX: 0, moveY: 0, buttons: 0 }); }
  // 30, 60, 120 and 40 pictures per second.
  const screens = await Promise.all(seats.map((s, n) => screen(s, [4, 2, 1, 3][n])));
  let frame = 0;
  const path: Vector3[] = [], draw = () => {
    frame++; path.push(d.shuttle.state.pos.clone());
    for (const s of screens) if (frame % s.every === 0) { s.match.frame(s.every * TICK_MS / 1000); if (s.struck.length) s.drawn.push(s.shuttle.state.pos.clone()); }
  };
  await table.run(1, draw);
  openRally(d);
  place(d, 's1', ...at.s1); place(d, 's2', ...at.s2); place(d, 's3', -1.5, -5); place(d, 's4', 1.5, -5);
  const start = match.tick, logged = match.log.length, contacts: { id: SeatId; ms: number }[] = [], arrived: SeatId[] = [];
  for (const { id, figure: { swing } } of d.seats) {
    const probe = swing.probeContact.bind(swing), queue = swing.update.bind(swing);
    swing.probeContact = s => { const hit = probe(s); if (hit) contacts.push({ id, ms: (match.tick - 1 + hit.t - start) * TICK_MS }); return hit; };
    swing.update = (dt, intent, ...rest) => { if (intent.powerPressed) arrived.push(id); queue(dt, intent, ...rest); };
  }
  await table.run(.3, draw);
  // The scripted opening strokes.
  for (const s of screens) s.struck.length = s.drawn.length = 0;
  for (const n of [0, 1] as const) {
    const c = seats[n].session.client!;
    c.set({ aimX: 0, aimZ: -5, yaw: 0 }); c.press('powerPressed');
    await table.run(.05, draw);
    c.press('powerReleased');
    // Letting go of the touch stroke button.
    if (devices[(['s1', 's2'] as const)[n]] === 'phone') c.press('autoStroke');
  }
  const got = seats.map(s => s.got.length);
  await table.until(() => match.log.length > logged, 5, draw);
  await table.run(.9, draw);
  // A screen draws ahead of the server, so the server flies on for a comparison.
  await table.run(.3, () => { path.push(d.shuttle.state.pos.clone()); });
  return { contacts, arrived, screens, path, hits: match.log.slice(logged).filter(e => e.type === 'hit'),
    told: seats.map((s, n) => [...new Map(s.got.slice(got[n]).flatMap(m => m.type === 'snapshot' ? m.snapshot.events : []).map(e => [e.id, e])).values()].filter(e => e.id > logged && e.type === 'hit')) };
}
/** How far a drawn point is from the line the server's shuttle flew. */
function gap(point: Vector3, path: readonly Vector3[]): number {
  let least = Infinity;
  for (let n = 1; n < path.length; n++) {
    const a = path[n - 1], ab = path[n].clone().sub(a), t = Math.min(1, Math.max(0, point.clone().sub(a).dot(ab) / (ab.lengthSq() || 1)));
    least = Math.min(least, a.clone().addScaledVector(ab, t).distanceTo(point));
  }
  return least;
}

const PC_FIRST = { devices: { s1: 'pc', s2: 'phone' }, at: { s1: [0, 5.75], s2: [.6, 5.55] } } as const;
const PHONE_FIRST = { devices: { s1: 'phone', s2: 'pc' }, at: { s1: [.1, 5.7], s2: [.6, 5.5] } } as const;

describe('E05-02 · hai đồng đội giành một quả qua mạng thật có độ trễ', () => {
  it.each([[40, 'A1 máy tính, A2 điện thoại', PC_FIRST], [100, 'A1 máy tính, A2 điện thoại', PC_FIRST],
    [40, 'đổi thiết bị', PHONE_FIRST], [100, 'đổi thiết bị', PHONE_FIRST]] as const)('E05-02 RTT %i ms, %s: lệnh A1 tới trước nhưng A2 chạm sớm hơn 2 ms nên chỉ A2 đánh trúng, bốn máy vẽ một quỹ đạo', async (rtt, _name, { devices, at }) => {
    const { contacts, arrived, hits, told, screens, path } = await contest(rtt, devices, { s1: [...at.s1], s2: [...at.s2] });
    expect(arrived).toEqual(['s1', 's2']);
    const [first, second] = [...contacts].sort((a, b) => a.ms - b.ms);
    expect([first.id, second.id]).toEqual(['s2', 's1']);
    expect(second.ms - first.ms).toBeGreaterThan(1.5); expect(second.ms - first.ms).toBeLessThan(2.5);
    // Inside one tick, so the order of seats or of commands could have decided it.
    expect(Math.floor(first.ms / TICK_MS)).toBe(Math.floor(second.ms / TICK_MS));
    expect(hits).toHaveLength(1); expect(hits[0]).toMatchObject({ seat: 's2' });
    for (const events of told) expect(events).toEqual(hits);
    const report = screens.map((s, n) => {
      expect(s.struck).toEqual([{ by: 's2', own: n === 1 }]);
      const off = s.drawn.map(p => gap(p, path));
      // A1's screen showed A1's own stroke until the server's word came; that fades within .6 s of it.
      return { most: Math.max(...off), settled: Math.max(...off.slice(Math.ceil(72 / s.every))) };
    });
    console.log(`E05-02 RTT ${rtt}`, devices, 'chênh', (second.ms - first.ms).toFixed(2), 'ms; hình lệch đường bay của máy chủ, lớn nhất / sau 0,6 s (m)', report.map(r => `${r.most.toFixed(2)} / ${r.settled.toFixed(3)}`).join(', '));
    for (const { settled } of report) expect(settled).toBeLessThan(.1);
  }, 60_000);
});

// Game.render draws the wardrobe's own trail only for the seat that struck, so the drawn shuttle has to name it, not just its side.
it('cầu vẽ trên bốn máy ghi đúng ghế vừa đánh, để vệt cầu của tủ đồ hiện đúng người', async () => {
  const { screens } = await contest(40, PC_FIRST.devices, { s1: [...PC_FIRST.at.s1], s2: [...PC_FIRST.at.s2] });
  expect(screens.map(s => [s.shuttle.lastHitter, s.shuttle.lastHitterSeat])).toEqual(ALL.map(() => ['near', 's2']));
}, 60_000);

describe('E05-02 · hỗ trợ ngắm và camera', () => {
  /** Whether one overhead stroke meets a falling shuttle that passes `dx` beside the racket face. */
  function meets(dx: number, assist: boolean, receiveAssist: boolean): boolean {
    const events = new GameEvents(), shuttle = new ShuttleController(events), player = new PlayerController('kai', 'near', 's2');
    player.pos.set(.3, 0, 5.2); player.facingYaw = 0;
    const face = new Vector3(dx, 2, 4.8), swing = new SwingSystem(player, { racketFaceWorld: out => out.copy(face) }, events, () => .5);
    const options = { bot: false, assist, inputBuffer: false, receiveAssist }, aim = new Vector3(0, 0, -5);
    shuttle.launch(new Vector3(0, 1.8, 4.8), new Vector3(0, -5, .5), 'far', 's3');
    swing.update(0, { ...emptyIntent(), aim, powerPressed: true, powerHeld: true }, shuttle, options);
    swing.update(config.physics.fixedDt, { ...emptyIntent(), aim, powerReleased: true }, shuttle, options);
    for (let n = 0; n < 24; n++) {
      face.y -= .02;
      swing.update(config.physics.fixedDt, { ...emptyIntent(), aim }, shuttle, options);
      if (swing.probeContact(shuttle)) return true;
    }
    return false;
  }
  it('E05-02: hỗ trợ ngắm không làm vùng chạm cầu rộng hơn', () => {
    const offsets = Array.from({ length: 121 }, (_, n) => n / 100), widest = (assist: boolean, receive: boolean) => Math.max(...offsets.filter(dx => meets(dx, assist, receive)));
    const reach = config.swing.hitRadius + config.shuttle.corkRadius;
    // Without the receive circle the racket's own size, with it the same wider one for everybody.
    expect(widest(false, false)).toBeCloseTo(Math.floor(reach * 100) / 100, 5);
    expect(widest(false, true)).toBeGreaterThan(widest(false, false));
    for (const receive of [false, true]) expect(offsets.map(dx => meets(dx, true, receive))).toEqual(offsets.map(dx => meets(dx, false, receive)));
  });

  it.each([['1280×720', 1280 / 720], ['844×390', 844 / 390]] as const)('E05-02 màn hình %s: đồng đội đứng che camera thì mờ đi, điểm nhận cầu vẫn trong khung hình', (_name, aspect) => {
    const camera = new PerspectiveCamera(config.camera.fov, aspect, .1, 200), scene = new Scene(), seen = new Vector3();
    const figures = ALL.map(id => ({ id, side: seatSide('doubles', id), figure: { root: new Group().add(new Mesh(undefined, new MeshBasicMaterial())) } }));
    const marks = new SeatMarkers(scene), opacity = (id: SeatId) => ((figures.find(f => f.id === id)!.figure.root.children[0] as Mesh).material as MeshBasicMaterial).opacity;
    let covered = 0;
    for (const x of [-2.5, -1, 0, 1, 2.5]) for (const z of [1.5, 3.5, 5.5]) for (const aimX of [-3, 0, 3]) for (const aimZ of [-1, -6]) for (const [dx, dz] of [[0, -.9], [.6, -.6], [-.6, -.6], [0, 0]]) {
      const view = new CameraController(camera), pivot = new Vector3(x, config.camera.targetHeight, z);
      // As Game.updateCameraAim turns the camera with the aim point.
      view.yaw = -.18 * aimX / COURT.singlesHalfWidth; view.pitch = -.14 + .12 * -aimZ / COURT.halfLength;
      view.update(0, pivot, { sprinting: false }); camera.updateMatrixWorld();
      const receive = new Vector3(x + dx, 1.7, z + dz), partner = camera.position.clone().lerp(receive, .6).setY(0);
      figures[0].figure.root.position.copy(partner); figures[1].figure.root.position.set(x, 0, z);
      figures[2].figure.root.position.set(-1.5, 0, -4); figures[3].figure.root.position.set(1.5, 0, -4);
      marks.update(figures, 's2', null, camera.position, [pivot, receive]);
      if (blocksView(camera.position, [pivot, receive], partner)) { covered++; expect(opacity('s1')).toBe(config.camera.fadeOpacity); }
      expect(opacity('s2')).toBe(1);
      seen.copy(receive).project(camera);
      expect([Math.abs(seen.x) < 1, Math.abs(seen.y) < 1, seen.z < 1], JSON.stringify({ x, z, aimX, aimZ, dx, dz, seen })).toEqual([true, true, true]);
    }
    expect(covered).toBeGreaterThan(300);
    marks.update(figures.map(f => { f.figure.root.position.set(20, 0, 0); return f; }), 's2', null, camera.position, [new Vector3()]);
    expect(opacity('s1')).toBe(1);
  });
});

describe('E05-03 · mất kết nối và vào lại, RTT 100 ms', () => {
  /** What a member's screen knows of the match. */
  const state = ({ session }: Seat) => { const { score, serverSeat, receiverSeat, rally, winner } = session.client!.latest!; return { score, serverSeat, receiverSeat, rally, winner }; };
  const far = () => { const table = new OnlineTable(); table.mode = 'stream'; table.profile = { rttMs: 100, jitterMs: 20, lossPercent: 1 }; return table; };

  it('E05-03: B2 mất mạng giữa pha 5 giây rồi 29 giây đều giữ ghế, chưa hết hạn thì không ai bị xử thua, cả bốn máy về cùng trạng thái', async () => {
    const table = far(), { seats, match } = await doublesMatch(table, 4), b2 = seats[3];
    for (const seconds of [5, 29]) {
      const before = match.log.filter(e => e.type === 'hit').length;
      await table.until(() => match.match.flow.state === 'rally' && match.log.filter(e => e.type === 'hit').length > before + 2, 60);
      b2.lose();
      await table.run(seconds);
      expect(table.records).toEqual([]); expect(match.winner).toBeNull();
      expect(seats[0].room).toMatchObject({ state: 'playing' });
      b2.online = true;
      await table.until(() => b2.session.client?.latest != null && b2.state.status === 'room', 10);
      expect(b2.state).toMatchObject({ seat: 's4', side: 'far' });
      const points = match.score.near + match.score.far;
      await table.until(() => match.score.near + match.score.far > points && match.match.flow.state === 'serving', 120);
      await table.run(.3);
      for (const s of seats) expect(state(s)).toEqual(state(seats[0]));
      expect(state(b2).score).toEqual(match.score);
    }
    expect(table.matches).toHaveLength(1);
  }, 60_000);

  it('E05-03: A1 mất mạng ngay sau điểm cuối, 25 giây sau vào lại: bốn máy cùng kết quả, không mở lại pha cũ, vẫn một bản ghi', async () => {
    const table = far(), { seats } = await doublesMatch(table, 4), [a1] = seats;
    await table.until(() => table.match.winner !== null, 900); a1.lose();
    const got = a1.got.length;
    await table.run(25); a1.online = true;
    await table.until(() => a1.state.status === 'room' && a1.room?.state === 'over', 10); await table.run(2);
    const [record] = table.records;
    expect(table.records).toHaveLength(1); expect(record).toMatchObject({ end: 'score', won: table.match.winner });
    for (const s of seats) expect(s.room).toMatchObject({ state: 'over', result: { winner: record.won, score: table.match.score } });
    // Nothing playable reaches the screen that came back.
    expect(a1.got.slice(got).filter(m => m.type === 'start' || m.type === 'snapshot' && m.snapshot.winner === null)).toEqual([]);
    for (const s of seats) expect(s.of('start')).toHaveLength(1);
  }, 120_000);
});

describe('E05-05 · đánh đơn qua mạng ngay sau trận đôi, cùng một phiên đang mở', () => {
  it.each(['near', 'far'] as const)('E05-05: chỉ hai người, không tin đội cũ, %s đánh tới x = 2,80 m là ra ngoài', async side => {
    const table = new OnlineTable(), { seats } = await doublesMatch(table, 4), [a, b] = seats;
    a.session.chat('defend', 'team');
    table.match.match.flow.rules.score.near = 10;
    await table.until(() => seats.every(s => s.room?.state === 'over'), 900);
    expect(b.heard.length).toBeGreaterThan(0);
    for (const s of seats) s.session.leave();
    await table.until(() => seats.every(s => s.room === null), 5);
    // The same two sessions, which have been open since before the doubles match.
    const heard = [a, b].map(s => s.heard.length), got = [a, b].map(s => s.got.length);
    a.session.create({ points: 11, court: 'jerry-outdoor', character: 'kai' });
    await table.until(() => a.room !== null, 5);
    b.session.join(a.room!.code, 'mai');
    await table.until(() => a.room!.players.length === 2 && b.room !== null, 5);
    a.session.setReady(true); b.session.setReady(true);
    await table.until(() => table.matches.length === 2 && [a, b].every(s => s.session.client?.latest), 10);
    const { match } = table, { flow, shuttle, players, events } = match.match;
    expect(match.doubles).toBeNull();
    for (const s of [a, b]) { expect(s.room).toMatchObject({ format: 'singles' }); expect(s.room!.players.map(p => p.id)).toEqual([1, 2]); s.auto = false; }
    a.session.chat('defend', 'team');
    await table.run(1);
    flow.onServeOutcome('served');
    const send = (by: Side, x: number, z: number) => {
      const from = new Vector3(0, 1.4, by === 'near' ? 4 : -4), vel = solveByApex(from, new Vector3(x, 0, z), 4, config.shuttle, new Vector3());
      shuttle.launch(from, vel, by);
      events.emit('shuttleHit', { owner: by, pos: from, speed: vel.length(), shot: 'clear', grade: 'good', errorMs: 0 }); events.flush();
    };
    const { server } = flow.rules, deep = (by: Side) => by === 'near' ? -5 : 5;
    send(other(server), 0, deep(other(server)));
    if (side !== other(server)) send(server, 0, deep(server));
    // Out of the way, so that only the floor decides.
    players.near.pos.set(-2.4, 0, 1); players.far.pos.set(-2.4, 0, -1);
    send(side, 2.8, side === 'near' ? -4 : 4);
    await table.until(() => match.log.some(e => e.type === 'rally'), 5); await table.run(.2);
    expect(match.log.find(e => e.type === 'rally')).toMatchObject({ winner: other(side), call: 'out' });
    for (const [n, s] of [a, b].entries()) {
      expect(s.session.client!.latest!.score).toEqual({ near: 0, far: 0, [other(side)]: 1 });
      const packets = s.got.slice(got[n]).flatMap(m => m.type === 'snapshot' ? [m.snapshot] : []);
      expect(packets.length).toBeGreaterThan(10);
      for (const p of packets) for (const key of ['others', 'taker', 'call', 'serverSeat', 'receiverSeat'] as const) expect(p[key]).toBeUndefined();
      // Neither old lines nor a team channel.
      expect(s.heard).toHaveLength(heard[n]);
    }
  }, 60_000);
});

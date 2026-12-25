import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { GameEvents } from '../../src/game/GameEvents';
import type { Side } from '../../src/game/types';
import type { Snapshot } from '../../src/net/Protocol';
import { ShuttleTimeline, timelineConfig } from '../../src/online/ShuttleTimeline';
import { ShuttleController } from '../../src/shuttle/ShuttleController';

const DT = 1 / 120;
const HITS = [
  { tick: 100, by: 'near' as Side, vel: new Vector3(0, 9, -17) },
  { tick: 210, by: 'far' as Side, vel: new Vector3(1, 9, 17) },
];
/** The server's shuttle and its snapshots for every sixth tick and every hit. */
function rally(until: number, hits = HITS): { snaps: Snapshot[]; pos: Map<number, Vector3> } {
  const shuttle = new ShuttleController({ emit() {} } as unknown as GameEvents), snaps: Snapshot[] = [], pos = new Map<number, Vector3>();
  shuttle.launch(new Vector3(0, 2.4, -4), new Vector3(0, 11, 15), 'far');
  for (let tick = 1; tick <= until; tick++) {
    const hit = hits.find(h => h.tick === tick);
    if (hit) shuttle.launch(shuttle.state.pos.clone(), hit.vel, hit.by);
    shuttle.step(DT, []);
    pos.set(tick, shuttle.state.pos.clone());
    if (tick % 6 && !hit) continue;
    snaps.push({ tick, placement: 1, phase: 'rally', server: 'near', shuttle: { pos: shuttle.state.pos.toArray(), vel: shuttle.state.vel.toArray(),
      hitter: shuttle.lastHitter, live: shuttle.inPlay, held: false } } as unknown as Snapshot);
  }
  return { snaps, pos };
}
/** Play it to one screen: `lead` ticks ahead of the server, the opponent `behind` ticks in its past. */
function watch(me: Side, lead: number, behind: number, until = 330, hits = HITS, each: (t: ShuttleTimeline, own: number) => void = () => {}) {
  const { snaps, pos } = rally(until, hits), timeline = new ShuttleTimeline(me), drawn: { own: number; foe: number; at: number; pos: Vector3 }[] = [];
  // Players stand where they will meet the shuttle.
  const reach = { near: 4, far: 4 };
  for (const h of hits) reach[h.by] = Math.abs(pos.get(h.tick)!.z);
  for (let own = lead + 12; own < until; own += 2) {
    while (snaps.length && snaps[0].tick <= own - lead - 3) timeline.receive(snaps.shift()!);
    each(timeline, own);
    timeline.advance(own, own - lead - behind, reach, DT * 2);
    drawn.push({ own, foe: own - lead - behind, at: timeline.at, pos: timeline.position(new Vector3()) });
  }
  return { drawn, pos };
}

describe('ShuttleTimeline', () => {
  for (const [lead, behind] of [[6, 18], [14, 26]]) {
    it(`meets each racket on its own clock, ${lead} ticks ahead and ${behind} behind`, () => {
      const { drawn, pos } = watch('far', lead, behind);
      // The far player's own stroke at 210 is on their clock; the near one's at 100 on the opponent's.
      const own = drawn.find(d => d.own >= 200)!, foe = drawn.find(d => d.foe >= 100)!;
      expect(own.at).toBeCloseTo(own.own, 5);
      expect(foe.at).toBeGreaterThanOrEqual(100); expect(foe.at).toBeLessThan(103);
      expect(foe.pos.distanceTo(pos.get(100)!)).toBeLessThan(.6);
    });
    it(`never shows the opponent's stroke before their racket moves, ${lead}/${behind}`, () => {
      for (const d of watch('near', lead, behind).drawn) if (d.foe < 210) expect(d.at).toBeLessThan(210);
    });
    it(`moves without jumps or going back, ${lead}/${behind}`, () => {
      const { drawn } = watch('far', lead, behind);
      for (let n = 1; n < drawn.length; n++) {
        expect(drawn[n].at).toBeGreaterThanOrEqual(drawn[n - 1].at);
        expect(drawn[n].at).toBeLessThanOrEqual(drawn[n].own);
        expect(drawn[n].at - drawn[n - 1].at).toBeLessThanOrEqual(2 * timelineConfig.maxRate + 1e-6);
      }
    });
  }

  it('shows an own stroke at once and keeps it when the server agrees', () => {
    let told = false;
    const { drawn, pos } = watch('near', 14, 26, 330, HITS, (timeline, own) => {
      if (told || own < 100) return;
      told = true;
      const state = { pos: timeline.shuttle.state.pos.clone(), vel: HITS[0].vel.clone() };
      timeline.predict(own, state, false);
      expect(timeline.guessing).toBe(true);
    });
    const at = drawn.findIndex(d => d.own >= 100);
    expect(drawn[at + 4].pos.z).toBeLessThan(drawn[at].pos.z);
    expect(drawn.at(-1)!.pos.distanceTo(pos.get(Math.round(drawn.at(-1)!.at))!)).toBeLessThan(.3);
  });

  it('names the seat that struck in doubles, own guess and server alike, and no seat in singles', () => {
    const shot = (tick: number, hitter: Side, seat?: string) => ({ tick, placement: 1, phase: 'rally', server: 'near', serverSeat: seat && 's1', shuttle: { pos: [0, 2, 0], vel: [0, 5, 5], hitter, seat, live: true, held: false } }) as unknown as Snapshot;
    const reach = { near: 4, far: 4 }, state = { pos: new Vector3(0, 2, 3), vel: new Vector3(0, 5, -9) };
    for (const [me, theirs] of [['s2', 's4'], ['near', undefined]] as const) {
      const timeline = new ShuttleTimeline('near', me), { shuttle } = timeline;
      timeline.receive(shot(6, 'far', theirs)); timeline.advance(20, 6, reach, DT);
      expect([shuttle.lastHitter, shuttle.lastHitterSeat]).toEqual(['far', theirs]);
      timeline.predict(22, state, false);
      expect([shuttle.lastHitter, shuttle.lastHitterSeat]).toEqual(['near', theirs && 's2']);
    }
  });

  it('takes an own stroke back when the server saw none', () => {
    let told = false, rejected = false;
    const { drawn, pos } = watch('near', 6, 18, 200, [], (timeline, own) => {
      if (own >= 80 && !told) { told = true; timeline.predict(own, { pos: timeline.shuttle.state.pos.clone(), vel: new Vector3(0, 5, -20) }, false); }
      rejected ||= timeline.rejected;
    });
    expect(rejected).toBe(true);
    const last = drawn.at(-1)!;
    expect(last.pos.distanceTo(pos.get(Math.min(199, Math.round(last.at)))!)).toBeLessThan(.1);
  });

  it('follows an own toss on the own clock', () => {
    const timeline = new ShuttleTimeline('near');
    timeline.receive({ tick: 6, placement: 1, phase: 'serving', server: 'near', shuttle: { pos: [0, 1, 3], vel: [0, 0, 0], hitter: null, live: false, held: true } } as unknown as Snapshot);
    const reach = { near: 3, far: 3 };
    timeline.advance(20, 0, reach, DT);
    timeline.predict(22, { pos: new Vector3(0, 1, 3), vel: new Vector3(0, 4, 0) }, true);
    for (let own = 24; own < 40; own += 2) { timeline.advance(own, own - 20, reach, DT * 2); expect(timeline.at).toBe(own); }
    expect(timeline.position(new Vector3()).y).toBeGreaterThan(1.2);
  });
});

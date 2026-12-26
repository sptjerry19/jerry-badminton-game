import type { Group } from 'three';
import { AssistControl, type AssistOrder } from '../../src/assist/AssistControl';
import { mulberry32 } from '../../src/core/rng';
import { COURT } from '../../src/court/CourtGeometry';
import { config, type Difficulty } from '../../src/game/GameConfig';
import { emptyIntent, type ShotType } from '../../src/game/types';
import { predictLanding } from '../../src/shuttle/ShuttlePhysics';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';

export interface AssistedRun { won: number; lost: number; faced: number; returned: number; shots: Partial<Record<ShotType, number>>; calls: Record<string, number>; hits: number[];
  /** Where ordered returns were heading: depth past the net and sideways towards the ordered side, in metres. */
  aimed: { stroke: AssistOrder['stroke']; depth: number; sideways: number }[] }

/** Seconds a simulated player waits on their own serve before ordering it. */
const SERVE_WAIT = .8;

/**
 * A player who only orders strokes: `delay` seconds after the bot has struck, a random drop or clear to a random side.
 * Matches of 21 points follow each other until `seconds` of play or `rallies` have passed.
 */
export async function playAssisted(template: Group, o: { seed: number; difficulty: Difficulty; delay: number; seconds: number; rallies?: number }): Promise<AssistedRun> {
  const dt = config.physics.fixedDt, rnd = mulberry32(o.seed + 7), control = new AssistControl();
  const run: AssistedRun = { won: 0, lost: 0, faced: 0, returned: 0, shots: {}, calls: {}, hits: [], aimed: [] };
  let hits = 0, since = 0, faced = false, due = false, last: AssistOrder | null = null;
  const order = (): AssistOrder => ({ stroke: rnd() < .5 ? 'drop' : 'clear', side: rnd() < .5 ? 'left' : 'right' });
  const begin = async () => {
    const match = await HeadlessSingles.create(template, { seed: o.seed + run.hits.length, points: 21, difficulty: o.difficulty });
    match.events.on('shuttleHit', e => {
      hits++; since = 0;
      if (e.owner === 'near') {
        if (faced) { run.returned++; run.shots[e.shot] = (run.shots[e.shot] ?? 0) + 1; }
        const at = predictLanding(match.shuttle.state, config.shuttle)?.pos;
        if (at && last && !e.shot.startsWith('serve')) run.aimed.push({ stroke: last.stroke, depth: -at.z, sideways: at.x * (last.side === 'right' ? 1 : -1) });
        faced = due = false; return;
      }
      const p = predictLanding(match.shuttle.state, config.shuttle)?.pos;
      due = true; faced = Boolean(p && p.z > 0 && p.z <= COURT.halfLength && Math.abs(p.x) <= COURT.singlesHalfWidth);
      if (faced) run.faced++;
    });
    match.events.on('rallyEnded', e => {
      const won = e.result.winner === 'near', key = `${won ? 'thắng' : 'thua'} ${e.result.call}`;
      if (won) run.won++; else run.lost++;
      run.calls[key] = (run.calls[key] ?? 0) + 1; run.hits.push(hits); hits = 0; faced = due = false; since = 0;
    });
    match.start();
    return match;
  };
  let match = await begin();
  for (let t = 0; t < o.seconds / dt && run.hits.length < (o.rallies ?? Infinity); t++) {
    if (match.stage === 'result') { control.clear(); match = await begin(); }
    const i = emptyIntent(), { flow, players, figures, shuttle } = match, { state } = flow;
    since += dt;
    const phase = state === 'rally' ? 'rally' : state === 'serving' && flow.rules.server === 'near' ? 'serve' : 'waiting';
    if (phase === 'serve' ? since > SERVE_WAIT && figures.near.serve.state === 'holding' : due && since >= o.delay) { control.order(last = order()); due = false; since = phase === 'serve' ? 0 : since; }
    control.apply(dt, { phase, player: players.near, shuttle, racketReady: figures.near.swing.state === 'ready' }, i);
    match.step(dt, { near: i });
  }
  return run;
}

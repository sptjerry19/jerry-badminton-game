import { describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { MatchFlow } from '../src/match/MatchFlow';
import { MatchRules } from '../src/match/MatchRules';
import { RallyReferee } from '../src/match/RallyReferee';
const setup = () => {
  const rules = new MatchRules(21);
  const emit = vi.fn();
  return { rules, emit, flow: new MatchFlow(rules, new RallyReferee(), { emit }) };
};
const point = (flow: MatchFlow) => {
  flow.onServeOutcome('served');
  flow.onHit('near', 'clear', 24, 'good', 35);
  flow.onLanded(new Vector3(0, 0, -3), 'near');
};
describe('MatchFlow', () => {
  it('awards, pauses, scales time and prepares the next service', () => {
    const { flow, rules, emit } = setup();
    point(flow);
    expect(flow.state).toBe('pointEnd');
    expect(rules.score.near).toBe(1);
    expect(flow.requestTimeScale()).toBe(0.3);
    flow.paused = true; flow.update(5);
    expect(flow.requestTimeScale()).toBe(0.3);
    flow.paused = false; flow.update(0.35);
    expect(flow.requestTimeScale()).toBe(1);
    flow.update(1.65);
    expect(flow.state).toBe('serving');
    expect(rules.serviceCourt()).toBe('left');
    expect(emit).toHaveBeenCalledWith('serveReady', { server: 'near' });
  });
  it('re-serves without points, enters interval, and can skip it', () => {
    const { flow, rules } = setup();
    flow.onServeOutcome('reserve');
    expect(rules.score).toEqual({ near: 0, far: 0 });
    rules.score.near = 10;
    point(flow); flow.update(2);
    expect(flow.state).toBe('interval');
    flow.skipInterval();
    expect(flow.state).toBe('serving');
  });
  it('wins by two and emits final stats only once', () => {
    const { flow, rules, emit } = setup();
    rules.score.near = rules.score.far = 20;
    point(flow); flow.update(2);
    expect(flow.state).toBe('serving');
    point(flow); flow.update(2); flow.update(2);
    expect(flow.state).toBe('gameOver');
    expect(flow.stats.winners.near).toBe(2);
    expect(emit.mock.calls.filter(([k]) => k === 'gameOver')).toHaveLength(1);
  });
});

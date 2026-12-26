import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { GameEvents } from '../src/game/GameEvents';
import { ShuttleController } from '../src/shuttle/ShuttleController';
import { MatchFlow } from '../src/match/MatchFlow';
import { MatchRules } from '../src/match/MatchRules';
import { DoublesRules } from '../src/match/DoublesRules';
import { RallyReferee } from '../src/match/RallyReferee';
import { lobbyDoublesRoster, withPartners } from '../src/game/DoublesLineup';
import { other, type Side } from '../src/game/types';

function match(hitter: Side, doubles: boolean, service = false) {
  const events = new GameEvents(), shuttle = new ShuttleController(events);
  const roster = lobbyDoublesRoster(withPartners({ near: 'kai', far: 'mai' }));
  const server = service ? hitter : other(hitter);
  const rules = doubles ? new DoublesRules(21, roster, server === 'near' ? 's1' : 's3', server === 'near' ? 's3' : 's1') : new MatchRules(21, server);
  const flow = new MatchFlow(rules, new RallyReferee(), events, doubles ? roster : undefined);
  events.on('shuttleUnderNet', e => flow.onUnderNet(e.pos, e.lastHitter));
  events.on('shuttleNet', () => flow.onNet());
  events.on('shuttleLanded', e => flow.onLanded(e.pos, e.lastHitter));
  events.on('shuttleBody', e => flow.onBody(e.owner));
  flow.onServeOutcome('served');
  if (!service) flow.onHit(hitter, 'drive', 10, 'good', 0, doubles ? rules.receiverSeat() : undefined);
  return { events, shuttle, rules, flow };
}

describe('under-net rally fault', () => {
  for (const hitter of ['near', 'far'] as const) for (const doubles of [false, true]) {
    it('awards the other side once for a fast below-net crossing '+hitter+' doubles='+doubles, () => {
      const { events, shuttle, rules, flow } = match(hitter, doubles);
      const sign = hitter === 'near' ? 1 : -1;
      shuttle.launch(new Vector3(0, .5, sign*.2), new Vector3(0, 0, -sign*45), hitter);
      for (let i=0; i<120; i++) { shuttle.step(1/120, []); events.flush(); }
      expect(flow.lastResult).toMatchObject({ winner: other(hitter), call: 'net' });
      expect(rules.score[hitter]).toBe(0);
      expect(rules.score[other(hitter)]).toBe(1);
      expect(events.recent.filter(e=>e.type==='shuttleUnderNet')).toHaveLength(1);
      expect(shuttle.state.pos.z*sign).toBeLessThan(0);
    });
  }
  it('calls an under-net serve a serve fault', () => {
    const { events, shuttle, flow, rules } = match('near', false, true);
    shuttle.launch(new Vector3(.7,.6,.2),new Vector3(0,0,-22),'near');
    shuttle.step(1/30,[]);events.flush();
    expect(flow.lastResult).toMatchObject({winner:'far',call:'serveFault'});
    expect(rules.score).toEqual({near:0,far:1});
  });
  it('does not fault a legal flight above the tape', () => {
    const { events, shuttle, flow } = match('near', false);
    shuttle.launch(new Vector3(0,2,.2),new Vector3(0,0,-5),'near');
    shuttle.step(1/10,[]);events.flush();
    expect(events.recent.some(e=>e.type==='shuttleUnderNet')).toBe(false);
    expect(flow.state).toBe('rally');
  });
});
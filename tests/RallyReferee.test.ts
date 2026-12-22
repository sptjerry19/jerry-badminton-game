import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { serviceBox } from '../src/court/CourtGeometry';
import { RallyReferee } from '../src/match/RallyReferee';

describe('RallyReferee', () => {
  const nearServe = () => {
    const r = new RallyReferee();
    r.beginRally('near', serviceBox('far', 'right'));
    return r;
  };
  it('counts cork overlap, rejects a fault and never accepts a serve in its own half', () => {
    const r = nearServe();
    r.onHit('near');
    expect(r.judgeLanded(new Vector3(-2.602, 0, -3), 'near')).toMatchObject({ call: 'in', winner: 'near' });
    expect(r.judgeLanded(new Vector3(-2.62, 0, -3), 'near')).toMatchObject({ call: 'serveFault', winner: 'far' });
    expect(r.judgeLanded(new Vector3(-1, 0, 3), 'near')).toMatchObject({ call: 'serveFault', winner: 'far' });
  });
  it('judges net, ordinary out and court edges after the return', () => {
    const r = nearServe();
    r.onHit('far');
    r.onNet();
    expect(r.judgeLanded(new Vector3(0, 0, -3), 'far')).toMatchObject({ call: 'net', winner: 'near' });
    r.onHit('near');
    expect(r.judgeLanded(new Vector3(0, 0, 3), 'near')).toMatchObject({ call: 'out', winner: 'far' });
    expect(r.judgeLanded(new Vector3(3, 0, -3), 'near')).toMatchObject({ call: 'out', winner: 'far' });
    expect(r.judgeLanded(new Vector3(2.6, 0, -3), 'near')).toMatchObject({ call: 'in', winner: 'near' });
  });
  it('awards body, out-of-hall and missed-serve faults to the other side', () => {
    const r = new RallyReferee();
    expect(r.judgeBody('far')).toEqual({ call: 'body', winner: 'near' });
    expect(r.judgeOutOfHall('near')).toEqual({ call: 'outOfHall', winner: 'far' });
    expect(r.judgeServeMiss('far')).toEqual({ call: 'serveFault', winner: 'near' });
  });
});

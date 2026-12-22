import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { predictTimingCue, type TimingCueInput } from '../src/ui/TimingCue';
import { config } from '../src/game/GameConfig';

const input = (overrides: Partial<TimingCueInput> = {}): TimingCueInput => ({
  shuttle: { pos: new Vector3(0.3, 1.25, 1.7), vel: new Vector3(0, 0, 4) },
  playerPos: new Vector3(0, 0, 3), playerYaw: 0, side: 'near',
  ...overrides,
});

describe('predictTimingCue', () => {
  it('recommends a downstroke for a high contact and an upstroke for low or backhand contacts', () => {
    const cue = (x:number, y:number) => predictTimingCue(input({
      button:'auto', shuttle:{ pos:new Vector3(x,y,2.5), vel:new Vector3() },
    }))!;
    expect(cue(.25,1.5).button).toBe('power');
    expect(cue(.25,1.05).button).toBe('power');
    expect(cue(-.25,1.05).button).toBe('soft');
    expect(cue(.25,.4).button).toBe('soft');
    expect(cue(.25,.4).countdownSeconds).toBeCloseTo(-.09);
  });
  it('predicts the first contact window and accounts for the selected stroke', () => {
    const args = input();
    const p = predictTimingCue(args)!;
    const s = predictTimingCue({ ...args, button: 'soft' })!;
    expect(p.contactSeconds).toBeGreaterThan(0);
    expect(p.contactSeconds).toBeCloseTo(s.contactSeconds, 8);
    expect(s.countdownSeconds - p.countdownSeconds).toBeCloseTo(0.03);
    expect(p.progress).toBeGreaterThan(0);
    expect(p.progress).toBeLessThanOrEqual(1);
    expect(args.shuttle.pos.z).toBe(1.7);
    expect(args.shuttle.vel.z).toBe(4);
  });
  it.each(['power','soft'] as const)('waits for forward-phase reach when buffering a descending %s',button=>{
    const args=input({button,shuttle:{pos:new Vector3(.4,2.2,2.5),vel:new Vector3(0,-1,0)}});
    expect(predictTimingCue({...args,horizonSeconds:.13})).not.toBeNull();
    expect(predictTimingCue({...args,horizonSeconds:.13,useForwardContact:true})).toBeNull();
    const cue=predictTimingCue({...args,useForwardContact:true})!;
    expect(cue.contactSeconds).toBeGreaterThan(.13);
    expect(cue.countdownSeconds).toBeGreaterThan(0);
    expect(cue.contactPos.y).toBeLessThanOrEqual(button==='power'?config.swing.bufferedPowerContactMaxY:config.swing.bufferedSoftContactMaxY);
  });
  it('projects a rising player into an airborne contact without allowing a below-net smash',()=>{
    const args=input({button:'power',playerPos:new Vector3(0,.75,3),playerVy:3,
      shuttle:{pos:new Vector3(.45,2.68,2.5),vel:new Vector3(0,-1,0)},
      horizonSeconds:.13,useForwardContact:true,airSmash:true});
    expect(predictTimingCue(args)?.contactPos.y).toBeGreaterThan(2);
    expect(predictTimingCue({...args,shuttle:{pos:new Vector3(.45,1.6,2.5),vel:new Vector3(0,-1,0)}})).toBeNull();
  });
  it('handles a mirrored far-side player and contact already inside reach', () => {
    const p = predictTimingCue(input({ side: 'far', playerPos: new Vector3(0, 0, -3),
      playerYaw: Math.PI, shuttle: { pos: new Vector3(-0.32, 1.13, -2.5), vel: new Vector3() } }))!;
    expect(p.contactSeconds).toBe(0);
    expect(p.countdownSeconds).toBeCloseTo(-0.12);
    expect(p.progress).toBe(1);
  });
  it('does not cue the wrong half, low floor, distant or out-of-window shots', () => {
    const check = (x: number, y: number, z: number) => predictTimingCue(input({ shuttle: { pos: new Vector3(x, y, z), vel: new Vector3() } }));
    expect(check(0, 1.2, -2.5)).toBeNull();
    expect(check(0, 0, 2.5)).toBeNull();
    expect(check(2, 1.2, 2.5)).toBeNull();
    expect(check(0, 1.2, 1)).toBeNull();
    expect(predictTimingCue(input({ horizonSeconds: 0.01 }))).toBeNull();
  });
  it('stops predicting when a below-floor sample would otherwise enter the envelope', () => {
    expect(predictTimingCue(input({ shuttle: { pos: new Vector3(0.3, 0.001, 2.5), vel: new Vector3(0, 7, 0) } }))).toBeNull();
  });
});

it('can schedule an airborne receive behind the feet only in the assisted footprint',()=>{
 const args=input({
  button:'power', useForwardContact:true, horizontalScale:config.swing.receiveHorizontalScale,
  shuttle:{pos:new Vector3(0,1.5,3.6),vel:new Vector3(0,-1,0)},
 });
 expect(predictTimingCue(args)).toBeNull();
 const assisted={...args,receiveFootZone:true};
 expect(predictTimingCue(assisted)?.contactPos.z).toBeCloseTo(3.6);
 expect(predictTimingCue({...assisted,shuttle:{pos:new Vector3(0,config.shuttle.corkRadius,3.6),vel:new Vector3(0,-1,0)}})).toBeNull();
 expect(predictTimingCue({...assisted,shuttle:{pos:new Vector3(0,1.5,-3.6),vel:new Vector3(0,-1,0)}})).toBeNull();
});

it('keyboard timing permits a high cork but never plans a shoulder-level cork',()=>{
 const base={playerPos:new Vector3(0,0,3),playerYaw:0,side:'near' as const,keyboardSmash:'ground' as const};
 const falling=(y:number)=>({pos:new Vector3(0,y,2.7),vel:new Vector3(0,-.4,0)});
 expect(predictTimingCue({...base,shuttle:falling(1.65)})).not.toBeNull();
 expect(predictTimingCue({...base,shuttle:falling(1.02)})).toBeNull();
});

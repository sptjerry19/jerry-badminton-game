import { describe, it, expect, vi } from 'vitest';
import { Vector3 } from 'three';
import { GameEvents, type GameEventMap } from '../src/game/GameEvents';
import { Feedback, feedbackFor } from '../src/game/Feedback';

const hit: GameEventMap['shuttleHit'] = { owner: 'near', pos: new Vector3(), speed: 52, shot: 'jumpSmash', grade: 'perfect', errorMs: 0 };
describe('badminton feedback', () => {
  it('routes perfect smashes and softer strokes without changing gameplay', () => {
    expect(feedbackFor(hit)).toEqual({ sounds: ['racketHit', 'smashBoom', 'ting'], hitStop: 0.05, shake: 0.25, trailColor: 0xff7a2f });
    const soft = feedbackFor({ ...hit, shot: 'drop', grade: 'good' });
    expect(soft.sounds).toContain('softTap');
    expect(soft.hitStop).toBe(0);
    expect(soft.trailColor).toBe(0xe8ff4a);
  });
  it('plays the long-rally gasp only at hit eleven and resets on a point', () => {
    const crowd = vi.fn();
    const events = new GameEvents();
    const feedback = new Feedback(events, { audio: { crowd } });
    for (let n = 0; n < 10; n++) events.emit('shuttleHit', hit);
    events.flush();
    expect(crowd).not.toHaveBeenCalled();
    events.emit('shuttleHit', hit); events.flush();
    expect(crowd.mock.calls).toEqual([['ooh']]);
    events.emit('shuttleHit', hit); events.flush();
    expect(crowd).toHaveBeenCalledTimes(1);
    feedback.pointScored();
    for (let n = 0; n < 11; n++) events.emit('shuttleHit', hit);
    events.flush();
    expect(crowd.mock.calls).toEqual([['ooh'], ['cheer'], ['ooh']]);
  });
});

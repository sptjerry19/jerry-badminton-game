import { expect, it } from 'vitest';
import type { OnlineEnd, OnlineProblem } from '../../src/online/OnlineSession';
import { clockText, endText, problemText, roomCode } from '../../src/online/texts';
import { inviteText, inviteUrl } from '../../src/social/links';

it.each([
  ['ABC234', 'ABC234'], ['abc234', 'ABC234'], [' abc-234 ', 'ABC234'], ['A B C 2 3 4', 'ABC234'],
  [inviteUrl('https://jbam.test', 'ABC234'), 'ABC234'], [inviteText('https://jbam.test', 'ABC234'), 'ABC234'],
  ['http://localhost:5181/badminton/?a=1&room=abc234#x', 'ABC234'],
  ['ABC23', null], ['ABC0O1', null], ['', null], ['https://jbam.test/badminton/', null], ['https://jbam.test/?room=', null], ['https://x/?room=ABC2345', null],
])('reads the code in %j', (text, code) => { expect(roomCode(text)).toBe(code); });

it('has a text for every problem and every ending', () => {
  const problems: OnlineProblem[] = ['version', 'auth', 'signed-out', 'auth-unavailable', 'bad-request', 'no-room', 'room-full', 'server-full', 'replaced', 'rate-limited', 'lost', 'policy'];
  expect(new Set(problems.map(problemText)).size).toBe(problems.length);
  const ends: OnlineEnd['reason'][] = ['left', 'forfeit', 'expired', 'shutdown', 'error', 'gone'];
  expect(new Set(ends.map(reason => endText({ reason, mine: false, room: null }))).size).toBe(ends.length);
  expect(endText({ reason: 'forfeit', mine: true, room: null })).not.toBe(endText({ reason: 'forfeit', mine: false, room: null }));
});

it('shows waiting time as minutes and seconds', () => { expect([0, 9999, 65_000, 600_000].map(clockText)).toEqual(['0:00', '0:09', '1:05', '10:00']); });

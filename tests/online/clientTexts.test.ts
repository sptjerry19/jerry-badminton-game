import { expect, it } from 'vitest';
import type { OnlineEnd, OnlineProblem } from '../../src/online/OnlineSession';
import { clockText, endText, lastMatchText, problemText, replayProblemText, roomCode } from '../../src/online/texts';
import { ReplayError } from '../../src/replay/Replay';
import { JbamError, type JbamErrorKind } from '../../src/social/JbamClient';
import { inviteText, inviteUrl, linkParts } from '../../src/social/links';
import type { MatchResult } from '../../src/net/MatchResult';

it.each([
  ['ABC234', 'ABC234'], ['abc234', 'ABC234'], [' abc-234 ', 'ABC234'], ['A B C 2 3 4', 'ABC234'],
  [inviteUrl('https://jbam.test', 'ABC234'), 'ABC234'], [inviteText('https://jbam.test', 'ABC234'), 'ABC234'],
  ['http://localhost:5181/badminton/?a=1&room=abc234#x', 'ABC234'],
  ['ABC23', null], ['ABC0O1', null], ['', null], ['https://jbam.test/badminton/', null], ['https://jbam.test/?room=', null], ['https://x/?room=ABC2345', null],
])('reads the code in %j', (text, code) => { expect(roomCode(text)).toBe(code); });

it('has a text for every problem and every ending', () => {
  const problems: OnlineProblem[] = ['version', 'auth', 'signed-out', 'auth-unavailable', 'bad-request', 'no-room', 'room-full', 'server-full', 'replaced', 'rate-limited', 'lost', 'policy', 'busy', 'invite-expired', 'online-off', 'matchmaking-off', 'chat-off'];
  expect(new Set(problems.map(problemText)).size).toBe(problems.length);
  const ends: OnlineEnd['reason'][] = ['left', 'forfeit', 'expired', 'shutdown', 'error', 'gone', 'removed'];
  expect(new Set(ends.map(reason => endText({ reason, mine: false, room: null }))).size).toBe(ends.length);
  expect(endText({ reason: 'forfeit', mine: true, room: null })).not.toBe(endText({ reason: 'forfeit', mine: false, room: null }));
});

it('shows waiting time as minutes and seconds', () => { expect([0, 9999, 65_000, 600_000].map(clockText)).toEqual(['0:00', '0:09', '1:05', '10:00']); });


it('reads an invite like a code, and its message does not give the room code away', () => {
  const invite = 'ABCD2345EFGH', text = inviteText('https://jbam.test', invite);
  expect(roomCode(inviteUrl('https://jbam.test', invite))).toBe(invite);
  expect(text).toContain('hết hạn'); expect(text).not.toContain('Mã phòng');
  expect(linkParts(text, 'https://jbam.test').at(-1)).toEqual({ type: 'invite', code: invite });
  expect(roomCode('ABCD2345EFG')).toBeNull();
});

it('tells apart how a match ended, and never calls a server fault a loss', () => {
  const player = (id: number, side: 'near' | 'far', score: number) => ({ id, seat: side === 'near' ? 's1' as const : 's2' as const, side, character: 'kai' as const, score, smashKmh: 0 });
  const end = (change: Partial<MatchResult>): OnlineEnd => ({ reason: 'forfeit', mine: false, room: null, result: { v: 2, match: 'm', kind: 'private', points: 11, court: 'jerry-outdoor',
    end: 'left', won: 'near', winner: 1, gone: 2, players: [player(1, 'near', 3), player(2, 'far', 5)], longestRally: 4, seconds: 60, startedAt: '', endedAt: '', ...change } });
  expect(endText(end({}), 1)).toContain('Bạn thắng'); expect(endText(end({}), 2)).toContain('xử thua');
  expect(endText(end({ end: 'timeout' }), 2)).toContain('mất kết nối quá lâu');
  for (const id of [1, 2]) expect(endText(end({ end: 'service', won: null, winner: null, gone: null }), id)).toContain('Không ai bị xử thua');
  expect(endText({ ...end({ end: 'score', gone: null }), reason: 'gone' }, 2)).toContain('thua 5–3');
});

it('E04-05: sau trận đôi, mỗi người đọc đúng phần của đội mình và tên người đã rời', () => {
  const player = (id: number, side: 'near' | 'far', score: number) => ({ id, seat: (['s1', 's2', 's3', 's4'] as const)[id - 1], side, character: 'kai' as const, score, smashKmh: 0 });
  const record: MatchResult = { v: 2, match: 'm', kind: 'private', points: 11, court: 'jerry-outdoor', end: 'left', won: 'near', winner: null, gone: 3,
    players: [player(1, 'near', 3), player(2, 'near', 3), player(3, 'far', 5), player(4, 'far', 5)], longestRally: 4, seconds: 60, startedAt: '', endedAt: '' };
  const text = (id: number, change: Partial<MatchResult> = {}) => lastMatchText({ ...record, ...change }, id, 'Lan');
  for (const id of [1, 2]) expect(text(id)).toBe('Lan đã rời trận. Đội bạn thắng!');
  expect(text(4)).toBe('Lan đã rời trận nên đội bạn bị xử thua.');
  expect(text(4, { end: 'timeout' })).toBe('Lan mất kết nối quá lâu nên đội bạn bị xử thua.');
  expect(text(3, { end: 'timeout' })).toBe('Bạn mất kết nối quá lâu nên đội bạn bị xử thua.');
  expect(text(2, { end: 'service', won: null, gone: null })).toContain('Không ai bị xử thua');
  expect(text(1, { end: 'score', gone: null, won: 'far' })).toContain('đội bạn thua 3–5'); expect(text(4, { end: 'score', gone: null, won: 'far' })).toContain('đội bạn thắng 5–3');
  // Somebody who came later has no part in it.
  expect(text(9)).toBe('');
  // Who was away when it ended reads the same on return.
  expect(endText({ reason: 'gone', mine: null, room: null, result: { ...record, end: 'score', gone: null, won: 'far' } }, 4)).toContain('đội bạn thắng 5–3');
});

it('G02-03, G02-04: says why a match cannot be watched again', () => {
  const failed = (kind: JbamErrorKind, status: number) => replayProblemText(new JbamError(kind, 'x', status));
  expect(replayProblemText(new ReplayError('version'))).toContain('không tương thích');
  expect(replayProblemText(new ReplayError('damaged'))).toContain('thiếu hoặc hỏng');
  // An answer that is no JSON at all is damage as well.
  expect(failed('server', 200)).toBe(replayProblemText(new ReplayError('damaged')));
  expect(failed('server', 410)).toContain('hết hạn');
  expect(failed('not-found', 404)).toContain('Không có bản ghi');
  for (const other of [failed('network', 0), failed('server', 503), replayProblemText(new Error('model'))]) expect(other).toContain('thử lại');
});

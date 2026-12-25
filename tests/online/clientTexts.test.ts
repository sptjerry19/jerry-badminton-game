import { expect, it } from 'vitest';
import type { OnlineEnd, OnlineProblem } from '../../src/online/OnlineSession';
import { aboutQueue, clockText, endText, lastMatchText, nextQueue, problemText, queueText, replayProblemText, roomCode, slowText, stoppedText } from '../../src/online/texts';
import type { RoomState, SearchStopped } from '../../src/net/LobbyProtocol';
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
  const problems: OnlineProblem[] = ['version', 'auth', 'signed-out', 'auth-unavailable', 'bad-request', 'no-room', 'room-full', 'server-full', 'replaced', 'rate-limited', 'lost', 'policy', 'busy', 'invite-expired', 'online-off', 'matchmaking-off', 'chat-off', 'text-off', 'ranked-off', 'room-searching'];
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

it('F02: bốn hàng có tên và lời giới thiệu riêng', () => {
  const queues = (['singles', 'doubles'] as const).flatMap(format => [{ format }, { format, ranked: true }]);
  expect(queues.map(queueText)).toEqual(['Đấu thường · đánh đơn', 'Xếp hạng · đánh đơn', 'Đấu thường · đánh đôi', 'Xếp hạng · đánh đôi']);
  expect(new Set(queues.map(aboutQueue)).size).toBe(4);
  expect(queues.map(q => /11 điểm|21 điểm/.exec(aboutQueue(q))![0])).toEqual(['11 điểm', '21 điểm', '11 điểm', '21 điểm']);
});

it('F02: mỗi lý do dừng tìm có câu riêng, đúng tên người gây ra; mạng chậm nói rõ của ai', () => {
  const player = (id: number, name: string) => ({ seat: 's1' as const, side: 'near' as const, id, name, avatar: null, character: 'kai' as const, connected: true, rematch: false });
  const room = (stopped?: SearchStopped): RoomState => ({ format: 'doubles', code: 'ABC234', points: 11, court: 'jerry-outdoor', state: 'waiting', players: [player(1, 'Lan'), player(2, 'Mai')], stopped });
  const reasons: SearchStopped['reason'][] = ['cancelled', 'declined', 'expired', 'left', 'lost', 'ranked-off', 'too-long'];
  expect(new Set(reasons.map(reason => stoppedText(room({ reason, by: [2] }), 1))).size).toBe(reasons.length);
  expect(stoppedText(room(), 1)).toBe('');
  expect(stoppedText(room({ reason: 'expired', by: [2, 1] }), 1)).toBe('Bạn và Mai chưa nhận trận kịp nên đội đã dừng tìm.');
  expect(stoppedText(room({ reason: 'left', by: [9] }), 1, 'Hoa')).toMatch(/^Hoa đã rời phòng/);
  const slow = { format: 'singles' as const, ranked: true as const, ms: 0, slow: { id: 1, pingMs: 170, maxMs: 100 } };
  expect(slowText(slow, 1)).toMatch(/^Mạng của bạn đang chậm \(170 ms\).*100 ms/); expect(slowText(slow, 2, 'Lan')).toMatch(/^Mạng của Lan /); expect(slowText({ ...slow, slow: undefined }, 1)).toBe('');
});

it('F02: người rời trước hay sau trận đôi được gọi đúng là đồng đội hay đối thủ; trận xếp hạng đã xong luôn cho đọc kết quả, đơn thường như cũ', () => {
  const room = (format: RoomState['format'], state: RoomState['state']) => ({ format, code: 'ABC234', points: 11, court: 'jerry-outdoor', state, players: [] }) as RoomState;
  for (const [mine, who] of [[true, 'Đồng đội'], [false, 'Đối thủ']] as const) {
    expect(endText({ reason: 'left', mine, room: room('doubles', 'loading') }, 1)).toBe(`${who} đã rời trước khi trận bắt đầu.`);
    expect(endText({ reason: 'left', mine, room: room('doubles', 'over') }, 1)).toBe(`${who} đã rời phòng.`);
  }
  const player = (id: number, side: 'near' | 'far', score: number) => ({ id, seat: 's1' as const, side, character: 'kai' as const, score, smashKmh: 0 });
  const end = (kind: MatchResult['kind'], reason: OnlineEnd['reason']): OnlineEnd => ({ reason, mine: false, room: room('singles', 'over'), result: { v: 2, match: 'm', kind, points: 21, court: 'jerry-outdoor',
    end: 'score', won: 'near', winner: 1, gone: null, players: [player(1, 'near', 21), player(2, 'far', 17)], longestRally: 4, seconds: 60, startedAt: '', endedAt: '' } });
  expect(endText(end('ranked', 'left'), 1)).toBe('Trận vừa kết thúc: bạn thắng 21–17. Đối thủ đã rời phòng.'); expect(endText(end('ranked', 'expired'), 2)).toBe('Trận vừa kết thúc: bạn thua 17–21.');
  expect(endText(end('ranked', 'gone'), 2)).toBe('Trận đã kết thúc trong lúc bạn mất kết nối: bạn thua 17–21.');
  expect(endText(end('ranked', 'shutdown'), 1)).toBe('Trận vừa kết thúc: bạn thắng 21–17. Máy chủ đang bảo trì, hãy thử lại sau ít phút.');
  expect(endText(end('quick', 'left'), 1)).toBe('Đối thủ đã rời phòng.'); expect(endText(end('quick', 'expired'), 1)).toBe('Phòng đã đóng vì chưa ai bấm đấu lại.');
});

it('F02: sảnh online mời tìm tiếp hàng vừa tìm, nhưng về đấu thường khi xếp hạng đã đóng', () => {
  const idle = { search: null, problem: null, room: null, service: [] }, casual = { format: 'doubles' as const }, ranked = { format: 'doubles' as const, ranked: true }, closed = { format: 'doubles', ranked: false };
  expect(nextQueue(casual, { ...idle, search: { format: 'doubles', ranked: true, ms: 0 } })).toMatchObject(ranked);
  expect(nextQueue(ranked, idle)).toEqual(ranked); expect(nextQueue(casual, { ...idle, problem: 'ranked-off' })).toEqual(casual);
  // Refused, told in the party's room, or heard on signing in again.
  expect(nextQueue(ranked, { ...idle, problem: 'ranked-off' })).toEqual(closed); expect(nextQueue(ranked, { ...idle, service: ['ranked'] })).toEqual(closed);
  expect(nextQueue(ranked, { ...idle, room: { stopped: { reason: 'ranked-off', by: [] } } as unknown as RoomState })).toEqual(closed);
});

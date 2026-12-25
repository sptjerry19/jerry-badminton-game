import { INVITE_CODE, ROOM_CODE, type RoomState, type SearchState } from '../net/LobbyProtocol';
import { other } from '../game/types';
import type { MatchResult } from '../net/MatchResult';
import { rankingConfig } from '../ranking/Ranking';
import { ReplayError } from '../replay/Replay';
import { JbamError } from '../social/JbamClient';
import type { HistoryMatch, HistorySummary } from './history';
import type { OnlineEnd, OnlineProblem, OnlineState } from './OnlineSession';
import { serviceProblem } from './service';

/** Room code or invite from what a player typed or pasted: any case, spaces or dashes, a link or a whole invite. Null when there is none. */
export function roomCode(text: string): string | null {
  const code = (/[?&]room=([^&#\s]*)/i.exec(text)?.[1] ?? text.replace(/[\s-]/g, '')).toUpperCase();
  return ROOM_CODE.test(code) || INVITE_CODE.test(code) ? code : null;
}

const PROBLEMS: Record<OnlineProblem, string> = {
  version: 'Game đã có bản mới. Hãy tải lại trang để chơi online.',
  auth: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.',
  'signed-out': 'Bạn cần đăng nhập Jbam để chơi online.',
  'auth-unavailable': 'Chưa kiểm tra được tài khoản với Jbam. Hãy thử lại sau ít phút. Bạn vẫn đấu máy được.',
  'bad-request': 'Không thực hiện được lúc này. Hãy thử lại.',
  'no-room': 'Không tìm thấy phòng. Có thể mã sai hoặc phòng đã đóng.',
  'room-full': 'Phòng này đã đủ người.',
  'server-full': 'Máy chủ đang kín sân. Hãy thử lại sau ít phút.',
  replaced: 'Tài khoản này đang chơi ở một tab hoặc thiết bị khác.',
  'invite-expired': 'Lời mời đã hết hạn. Hãy nhờ bạn mời lại hoặc nhập mã phòng.',
  busy: 'Tài khoản này đang ở trong một phòng hoặc trận trên thiết bị khác.',
  'rate-limited': 'Bạn đã thử sai mã nhiều lần. Hãy đợi vài giây rồi thử lại.',
  lost: 'Không kết nối được máy chủ trận đấu. Hãy kiểm tra mạng rồi thử lại. Bạn vẫn đấu máy được.',
  'online-off': 'Chơi online đang tạm tắt. Bạn vẫn đấu máy được.',
  'matchmaking-off': 'Tìm trận đang tạm tắt. Bạn vẫn chơi được trong phòng riêng.',
  'chat-off': 'Quick Chat đang tạm tắt.',
  'text-off': 'Nhắn chữ trong phòng đang tạm tắt.',
  'ranked-off': 'Xếp hạng đang đóng. Bạn vẫn chơi được đấu thường và phòng riêng.',
  'room-searching': 'Phòng này đang tìm đối thủ nên chưa vào được. Hãy thử lại sau.',
  policy: 'Máy chủ đã ngắt kết nối. Hãy tải lại trang rồi thử lại.',
};
/** What went wrong, for the player. */
export const problemText = (problem: OnlineProblem): string => PROBLEMS[problem];

/** What the record of a match means for one of its players. */
function resultText({ end, winner, gone, players }: MatchResult, own: number): string {
  const won = winner === own, [a, b] = [...players].sort(p => p.id === own ? -1 : 1);
  switch (end) {
    case 'left': return gone === own ? 'Bạn đã rời trận nên bị xử thua.' : 'Đối thủ đã rời trận. Bạn thắng!';
    case 'timeout': return gone === own ? 'Bạn mất kết nối quá lâu nên bị xử thua.' : 'Đối thủ mất kết nối quá lâu. Bạn thắng!';
    case 'service': return 'Trận bị hủy vì máy chủ gặp sự cố. Không ai bị xử thua.';
    case 'score': return `Trận đã kết thúc trong lúc bạn mất kết nối: bạn ${won ? 'thắng' : 'thua'} ${a.score}–${b.score}.`;
  }
}

/** What the last match meant for one of its players, in doubles or, once played out, in singles; empty for who was not in it. `who`: name of the one who left. */
export function lastMatchText({ end, won, gone, players }: MatchResult, own: number, who = 'Một người chơi'): string {
  const me = players.find(p => p.id === own && !p.bot);
  if (!me) return '';
  const foe = players.find(p => p.side === other(me.side))!, wins = won === me.side, name = gone === own ? 'Bạn' : who;
  const outcome = wins ? '. Đội bạn thắng!' : ' nên đội bạn bị xử thua.';
  switch (end) {
    case 'left': return `${name} đã rời trận${outcome}`;
    case 'timeout': return `${name} mất kết nối quá lâu${outcome}`;
    case 'service': return 'Trận bị hủy vì máy chủ gặp sự cố. Không ai bị xử thua.';
    case 'score': return `Trận vừa kết thúc: ${players.length > 2 ? 'đội bạn' : 'bạn'} ${wins ? 'thắng' : 'thua'} ${me.score}–${foe.score}.`;
  }
}

/** One of the four queues for strangers. */
export type Queue = Pick<SearchState, 'format'> & { ranked?: boolean };
/** Which queue it is, such as "Xếp hạng · đánh đôi". */
export const queueText = ({ format, ranked }: Queue): string => `${ranked ? 'Xếp hạng' : 'Đấu thường'} · ${format === 'doubles' ? 'đánh đôi' : 'đánh đơn'}`;

/** What one gets in a queue. */
export const aboutQueue = ({ format, ranked }: Queue): string => {
  const who = format === 'doubles' ? 'Đánh cùng và gặp những người chơi bất kỳ, đủ bốn người thật mới vào trận' : 'Gặp một người chơi bất kỳ';
  return `${who}, trận ${ranked ? rankingConfig.queues[format].points + ' điểm có tính hạng. Sân và luật chung cho mọi người' : '11 điểm'}.`;
};

/** The queue to offer next: the one just searched in, or its casual twin once ranked play has closed. */
export function nextQueue(queue: Queue, { search, problem, room, service }: Pick<OnlineState, 'search' | 'problem' | 'room' | 'service'>): Queue {
  if (search) return { format: search.format, ranked: search.ranked };
  const closed = problem === 'ranked-off' || room?.stopped?.reason === 'ranked-off' || serviceProblem(service, true, true) === 'ranked-off';
  return queue.ranked && closed ? { ...queue, ranked: false } : queue;
}

/** Why nobody is found in ranked play for now; empty when nothing is in the way. `who`: name of the friend, when it is their connection. */
export function slowText({ slow }: SearchState, own: number | undefined, who = 'bạn cùng đội'): string {
  if (!slow) return '';
  const mine = slow.id === own;
  return `Mạng của ${mine ? 'bạn' : who} đang chậm (${slow.pingMs} ms), mà xếp hạng chỉ ghép người từ ${slow.maxMs} ms trở xuống. ${mine ? 'Bạn' : 'Đội'} sẽ chưa được ghép cho tới khi mạng nhanh hơn. Hãy đổi mạng hoặc chọn đấu thường.`;
}

/** Why the party stopped searching, for one of its two; empty when it did not. `who`: name of somebody who is no longer in the room. */
export function stoppedText({ stopped, players }: RoomState, own: number | undefined, who = 'Bạn cùng đội'): string {
  if (!stopped) return '';
  const { reason, by } = stopped, name = by.map(id => id === own ? 'Bạn' : players.find(p => p.id === id)?.name ?? who).sort(n => n === 'Bạn' ? -1 : 1).join(' và ');
  switch (reason) {
    case 'cancelled': return `${name} đã dừng tìm trận.`;
    case 'declined': return `${name} đã từ chối trận vừa tìm được nên đội đã dừng tìm.`;
    case 'expired': return `${name} chưa nhận trận kịp nên đội đã dừng tìm.`;
    case 'left': return `${name} đã rời phòng nên đội dừng tìm trận.`;
    case 'lost': return `${name} mất kết nối quá lâu nên đội dừng tìm trận.`;
    case 'ranked-off': return 'Xếp hạng vừa đóng nên đội đã dừng tìm trận. Không ai bị trừ điểm.';
    case 'too-long': return 'Đã tìm khá lâu mà chưa có đối thủ nên đội đã dừng tìm. Hai bạn có thể tìm lại.';
  }
}

/** Title of the waiting room of a reserved match. */
export const eventTitle = (event: NonNullable<RoomState['event']>): string => event === 'club' ? 'Giao hữu câu lạc bộ' : 'Trận giải đấu';

/** How the last room ended, for the player. `own`: their account. */
export function endText({ reason, mine, room, result, again }: OnlineEnd, own: number | null = null): string {
  if (again) return `${reason === 'declined' ? 'Có người đã từ chối trận này' : 'Có người chưa nhận trận kịp'}. Đang tìm tiếp cho bạn, thời gian đã chờ vẫn được tính.`;
  const leaver = mine && room?.format === 'doubles' ? 'Đồng đội' : 'Đối thủ';
  if (result && own !== null) {
    const finished = result.end === 'score' && reason !== 'gone';
    // The first one to leave closes the finished match for all, so the others read here how it ended. Casual singles only says who left.
    if (result.players.length > 2 || finished && result.kind === 'ranked')
      return lastMatchText(result, own, room?.players.find(p => p.id === result.gone)?.name) + (!finished ? '' : reason === 'left' ? ` ${leaver} đã rời phòng.` : reason === 'shutdown' ? ' Máy chủ đang bảo trì, hãy thử lại sau ít phút.' : '');
    if (!finished) return resultText(result, own);
  }
  // Nobody made this room and nobody can make another by hand.
  if (reason === 'expired' && room?.event) return `Phòng đã đóng. Nếu trận chưa đấu, hãy mở lại từ mục ${room.event === 'club' ? 'Câu lạc bộ' : 'Giải đấu'}.`;
  switch (reason) {
    case 'declined': return mine ? '' : 'Đối thủ đã từ chối trận này. Bạn có thể tìm lại.';
    case 'unanswered': return mine ? 'Bạn chưa nhận trận kịp nên đã rời hàng đợi.' : 'Đối thủ chưa nhận trận kịp. Bạn có thể tìm lại.';
    case 'forfeit': return mine ? 'Bạn đã rời trận quá lâu nên bị xử thua.' : 'Đối thủ đã rời trận. Bạn thắng!';
    case 'left': return room?.state === 'loading' ? `${leaver} đã rời trước khi trận bắt đầu.` : room?.state === 'waiting' ? 'Phòng đã đóng.' : `${leaver} đã rời phòng.`;
    case 'expired': return room?.state === 'loading' ? 'Trận chưa bắt đầu được vì có người chưa tải xong sân.' : room?.state === 'over' ? 'Phòng đã đóng vì chưa ai bấm đấu lại.' : 'Phòng đã đóng vì chờ quá lâu. Hãy tạo phòng mới.';
    case 'shutdown': return 'Máy chủ đang bảo trì nên trận đã dừng. Hãy thử lại sau ít phút.';
    case 'error': return 'Trận đã dừng vì máy chủ gặp lỗi. Kết quả không được tính.';
    case 'removed': return 'Chủ phòng đã mời bạn ra khỏi phòng.';
    case 'gone': return 'Phòng đã đóng trong lúc bạn mất kết nối.';
  }
}
/** Minutes and seconds, such as 1:05. */
export const clockText = (ms: number): string => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

/** Why a match cannot be watched again. Whatever is wrong with the recording, nothing of it is shown. */
export function replayProblemText(error: unknown): string {
  const status = error instanceof JbamError ? error.status : 0;
  if (error instanceof ReplayError && error.reason === 'version') return 'Bản ghi này không tương thích với phiên bản game hiện tại nên không phát được.';
  // A good answer that is no JSON is a file cut short.
  if (error instanceof ReplayError || status === 200) return 'Bản ghi bị thiếu hoặc hỏng dữ liệu nên không phát được.';
  if (status === 410) return 'Bản ghi đã hết hạn xem lại.';
  if (status === 403 || status === 404) return 'Không có bản ghi của trận này.';
  // A file the browser cannot unpack looks like a lost connection.
  return 'Chưa tải được bản ghi. Hãy kiểm tra mạng rồi thử lại. Nếu vẫn lỗi, bản ghi có thể đã hỏng.';
}

const OUTCOMES = { won: 'Thắng', lost: 'Thua', cancelled: 'Đã hủy' } as const;
/** One match of the history, for the player it belongs to. */
export function historyText({ outcome, end, partnerLeft, longestRally, smashKmh, seconds }: HistoryMatch): { outcome: string; how: string; details: string } {
  const foe = outcome === 'won';
  return { outcome: OUTCOMES[outcome],
    how: end === 'left' ? foe ? 'Đối thủ rời trận' : partnerLeft ? 'Đồng đội rời trận' : 'Bạn đã rời trận'
      : end === 'timeout' ? foe ? 'Đối thủ mất kết nối' : partnerLeft ? 'Đồng đội mất kết nối quá lâu' : 'Bạn mất kết nối quá lâu'
      : end === 'service' ? 'Máy chủ gặp sự cố, không tính thắng thua' : '',
    details: `Loạt cầu dài nhất ${longestRally} chạm · Đập nhanh nhất ${smashKmh ? Math.round(smashKmh) + ' km/h' : '–'} · Thời gian ${clockText(seconds * 1000)}` };
}
/** Who was on the other side, one name or two. */
export const opponentText = ({ opponent, opponents = opponent ? [opponent] : [] }: Pick<HistoryMatch, 'opponent' | 'opponents'>): string => opponents.map(p => p.name).join(' và ');
/** Totals above the history. */
export const summaryText = ({ played, won, streak, smashKmh }: HistorySummary): string =>
  `Đã đấu ${played} trận · Thắng ${won} · Chuỗi thắng ${streak} · Đập nhanh nhất ${smashKmh ? Math.round(smashKmh) + ' km/h' : '–'}`;

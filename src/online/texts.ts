import { INVITE_CODE, ROOM_CODE } from '../net/LobbyProtocol';
import { other } from '../game/types';
import type { MatchResult } from '../net/MatchResult';
import { ReplayError } from '../replay/Replay';
import { JbamError } from '../social/JbamClient';
import type { HistoryMatch, HistorySummary } from './history';
import type { OnlineEnd, OnlineProblem } from './OnlineSession';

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

/** What the last doubles match meant for one of its players; empty for who was not in it. `who`: name of the one who left. */
export function lastMatchText({ end, won, gone, players }: MatchResult, own: number, who = 'Một người chơi'): string {
  const me = players.find(p => p.id === own && !p.bot);
  if (!me) return '';
  const foe = players.find(p => p.side === other(me.side))!, wins = won === me.side, name = gone === own ? 'Bạn' : who;
  const outcome = wins ? '. Đội bạn thắng!' : ' nên đội bạn bị xử thua.';
  switch (end) {
    case 'left': return `${name} đã rời trận${outcome}`;
    case 'timeout': return `${name} mất kết nối quá lâu${outcome}`;
    case 'service': return 'Trận bị hủy vì máy chủ gặp sự cố. Không ai bị xử thua.';
    case 'score': return `Trận vừa kết thúc: đội bạn ${wins ? 'thắng' : 'thua'} ${me.score}–${foe.score}.`;
  }
}

/** How the last room ended, for the player. `own`: their account. */
export function endText({ reason, mine, room, result }: OnlineEnd, own: number | null = null): string {
  if (result && own !== null && (result.end === 'score' ? reason === 'gone' : true)) return result.players.length > 2 ? lastMatchText(result, own) : resultText(result, own);
  switch (reason) {
    case 'declined': return mine ? '' : 'Đối thủ đã từ chối trận này. Bạn có thể tìm lại.';
    case 'unanswered': return mine ? 'Bạn chưa nhận trận kịp nên đã rời hàng đợi.' : 'Đối thủ chưa nhận trận kịp. Bạn có thể tìm lại.';
    case 'forfeit': return mine ? 'Bạn đã rời trận quá lâu nên bị xử thua.' : 'Đối thủ đã rời trận. Bạn thắng!';
    case 'left': return room?.state === 'loading' ? 'Đối thủ đã rời trước khi trận bắt đầu.' : room?.state === 'waiting' ? 'Phòng đã đóng.' : 'Đối thủ đã rời phòng.';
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

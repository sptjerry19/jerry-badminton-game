import { ROOM_CODE } from '../net/LobbyProtocol';
import type { OnlineEnd, OnlineProblem } from './OnlineSession';

/** Room code from what a player typed or pasted: any case, spaces or dashes, a link or a whole invite. Null when there is none. */
export function roomCode(text: string): string | null {
  const code = (/[?&]room=([^&#\s]*)/i.exec(text)?.[1] ?? text.replace(/[\s-]/g, '')).toUpperCase();
  return ROOM_CODE.test(code) ? code : null;
}

const PROBLEMS: Record<OnlineProblem, string> = {
  version: 'Game đã có bản mới. Hãy tải lại trang để chơi online.',
  auth: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.',
  'signed-out': 'Bạn cần đăng nhập Jbam để chơi online.',
  'auth-unavailable': 'Chưa kiểm tra được tài khoản với Jbam. Hãy thử lại sau ít phút.',
  'bad-request': 'Không thực hiện được lúc này. Hãy thử lại.',
  'no-room': 'Không tìm thấy phòng. Có thể mã sai hoặc phòng đã đóng.',
  'room-full': 'Phòng này đã đủ hai người.',
  'server-full': 'Máy chủ đang kín sân. Hãy thử lại sau ít phút.',
  replaced: 'Tài khoản này đang chơi ở một tab hoặc thiết bị khác.',
  'rate-limited': 'Bạn đã thử sai mã nhiều lần. Hãy đợi vài giây rồi thử lại.',
  lost: 'Mất kết nối với máy chủ trận đấu. Hãy kiểm tra mạng rồi thử lại.',
  policy: 'Máy chủ đã ngắt kết nối. Hãy tải lại trang rồi thử lại.',
};
/** What went wrong, for the player. */
export const problemText = (problem: OnlineProblem): string => PROBLEMS[problem];

/** How the last room ended, for the player. */
export function endText({ reason, mine, room }: OnlineEnd): string {
  switch (reason) {
    case 'forfeit': return mine ? 'Bạn đã rời trận quá lâu nên bị xử thua.' : 'Đối thủ đã rời trận. Bạn thắng!';
    case 'left': return room?.state === 'waiting' ? 'Phòng đã đóng.' : 'Đối thủ đã rời phòng.';
    case 'expired': return room?.state === 'over' ? 'Phòng đã đóng vì chưa ai bấm đấu lại.' : 'Phòng đã đóng vì chờ quá lâu. Hãy tạo phòng mới.';
    case 'shutdown': return 'Máy chủ đang bảo trì nên trận đã dừng. Hãy thử lại sau ít phút.';
    case 'error': return 'Trận đã dừng vì máy chủ gặp lỗi. Kết quả không được tính.';
    case 'gone': return 'Phòng đã đóng trong lúc bạn mất kết nối.';
  }
}
/** Minutes and seconds, such as 1:05. */
export const clockText = (ms: number): string => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

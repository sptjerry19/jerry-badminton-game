import type { How, TournamentEntry, TournamentLog, TournamentMatch, TournamentPage, TournamentState } from './TournamentApi';

/** What the screens of tournaments and friendlies show and allow, from an answer of the server alone. The server decides again. */
export const STATE_NAMES: Record<TournamentState, string> = { registration: 'Đang đăng ký', locked: 'Đã chốt danh sách', running: 'Đang đấu', finished: 'Đã xong', cancelled: 'Đã hủy' };
export const formatName = (format: 'singles' | 'doubles'): string => format === 'singles' ? 'Đánh đơn' : 'Đánh đôi';
/** A moment as the player reads it. */
export const dateText = (at: number): string => new Date(at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
/** Time that is left, rounded up so it never reads zero too early. */
export function timeLeft(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  if (!seconds) return 'hết giờ';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const minutes = Math.ceil(seconds / 60), hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} giờ ${minutes % 60} phút` : `${Math.floor(hours / 24)} ngày ${hours % 24} giờ`;
}
/** Matches by round, the names counted from the final. */
export function rounds(matches: readonly TournamentMatch[]): { name: string; matches: TournamentMatch[] }[] {
  const last = matches.at(-1)?.round ?? 0;
  return Array.from({ length: last }, (_, n) => ({
    name: ['Chung kết', 'Bán kết', 'Tứ kết'][last - 1 - n] ?? `Vòng ${n + 1}`, matches: matches.filter(m => m.round === n + 1),
  }));
}
/** Seeds that play no match in the first round. */
export function byeSeeds(matches: readonly TournamentMatch[], entries: number): number[] {
  const playing = new Set(matches.filter(m => m.round === 1).flatMap(m => m.sides.map(side => 'seed' in side ? side.seed : 0)));
  return matches.length ? Array.from({ length: entries }, (_, n) => n + 1).filter(seed => !playing.has(seed)) : [];
}
export const entryName = ({ people, club }: TournamentEntry): string => people.map(p => p.name).join(' + ') + (club ? ` (${club})` : '');
export const seedName = (entries: readonly TournamentEntry[], seed: number): string => { const entry = entries.find(e => e.seed === seed); return entry ? entryName(entry) : `Hạt giống ${seed}`; };

const HOW: Record<How, string> = {
  score: '', left: 'đối thủ rời trận', timeout: 'đối thủ mất kết nối quá lâu', absent: 'thắng do đối thủ vắng', 'both-absent': 'cả hai bên vắng, không ai đi tiếp',
  'no-rival': 'đi tiếp vì không có đối thủ', decision: 'theo quyết định của ban tổ chức',
};
/** How a decided match ended. Points only when it was played. */
export function outcomeText(entries: readonly TournamentEntry[], { winner, how, score }: TournamentMatch): string {
  if (!how) return '';
  const who = winner === null ? '' : `${seedName(entries, winner)} thắng`, points = score ? `${score[0]} – ${score[1]}` : '';
  return [winner === null && how === 'no-rival' ? 'không có ai đi tiếp' : who, points, winner === null && how === 'no-rival' ? '' : HOW[how]].filter(Boolean).join(' · ');
}
export function logText(entries: readonly TournamentEntry[], { at, by, no, what, reason, before, after }: TournamentLog): string {
  const match = no === null ? '' : `trận ${no}`, seed = (n: number | null) => n === null ? 'không ai' : seedName(entries, n);
  const WHAT: Record<TournamentLog['what'], string> = {
    created: 'Tạo giải', removed: `Ban tổ chức rút suất ${reason}`, locked: 'Chốt danh sách', result: `Kết quả ${match}: ${seed(after)} thắng`, absent: `${match}: ${seed(after)} thắng do đối thủ vắng`,
    'both-absent': `${match}: cả hai bên vắng`, 'no-rival': `${match}: ${seed(after)} đi tiếp vì không có đối thủ`, late: `${match}: điểm danh trễ`, dispute: `Khiếu nại ${match}`,
    decision: `Quyết định ${match}: ${before === null ? '' : `${seed(before)} → `}${seed(after)}`, finished: `Kết thúc giải${after === null ? '' : `, ${seed(after)} vô địch`}`, cancelled: 'Hủy giải',
  };
  const text = WHAT[what];
  return [dateText(at), text[0].toUpperCase() + text.slice(1), what !== 'removed' && reason && `Lý do: ${reason}`, by].filter(Boolean).join(' · ');
}

export interface MatchChoices {
  /** Which side the account is on. */
  side: 0 | 1 | null;
  checkIn: boolean;
  /** The time ran out on them; checking in now is only written down. */
  late: boolean;
  /** Code of the room; null when the lobby has none free; undefined when there is none to show. */
  room?: string | null;
  dispute: boolean;
  /** Seeds an organiser can name as the winner. */
  judge: number[] | null;
}
/** Who can do what with a match now; `now` is the server's clock. */
export function matchChoices(page: TournamentPage, match: TournamentMatch, account: number, now: number): MatchChoices {
  const found = match.sides.findIndex(side => 'seed' in side && page.entries.find(e => e.seed === side.seed)?.people.some(p => p.id === account));
  const side = found < 0 ? null : found as 0 | 1, mine = side !== null, running = page.state === 'running', own = match.own, out = !own?.present.includes(account);
  const seeds = match.sides.flatMap(s => 'seed' in s ? [s.seed] : []);
  const open = match.state === 'playing' || match.state === 'done' && match.dispute === 'open';
  return {
    side,
    checkIn: running && mine && out && match.state === 'check-in' && (match.deadline === null || now < match.deadline),
    late: running && mine && out && (match.how === 'absent' || match.how === 'both-absent'),
    ...(running && mine && match.state === 'playing' && { room: own?.room }),
    dispute: running && mine && match.state === 'done' && !!own?.disputeUntil && now < own.disputeUntil,
    judge: running && page.me.organiser && !mine && open ? seeds : null,
  };
}
/** What the account can do with an entry now. `remove`: an organiser takes somebody else's out. */
export function entryChoices(page: TournamentPage, entry: TournamentEntry, account: number, now: number): { change: boolean; withdraw: boolean; remove: boolean } {
  const open = page.state === 'registration';
  const own = entry.club === null ? entry.people.some(p => p.id === account) : entry.club === page.me.club?.name || entry.people.some(p => p.id === account);
  // A club's entry is changed by who leads that club; `me.club` says whether the reader leads one.
  const changes = entry.club === null ? own && entry.people.length > 1 : entry.club === page.me.club?.name;
  return { change: open && changes && now < page.closes, withdraw: open && own, remove: open && !own && page.me.organiser };
}

export const TOURNAMENT_ERRORS: Record<string, string> = {
  'bad-request': 'Thông tin chưa hợp lệ. Hãy xem lại các ô rồi thử lại.', 'not-found': 'Giải, suất hoặc trận này không còn.', 'not-allowed': 'Bạn không có quyền làm việc này.',
  'ticket-used': 'Yêu cầu này đã được dùng. Hãy mở lại trang rồi tạo lần nữa.', 'bad-name': 'Tên giải cần từ 3 đến 50 ký tự.', 'bad-closes': 'Giờ đóng đăng ký phải ở sau lúc này, nhiều nhất 60 ngày.',
  'too-many-tournaments': 'Câu lạc bộ đang có đủ số giải chưa xong. Chờ một giải kết thúc rồi tạo tiếp.', locked: 'Danh sách đã chốt nên không đổi được nữa.', 'tournament-over': 'Giải đã kết thúc hoặc đã hủy.',
  'registration-over': 'Đã hết hạn đăng ký.', 'people-only': 'Giải này chỉ nhận người đăng ký cá nhân.', 'clubs-only': 'Giải này chỉ nhận đại diện câu lạc bộ.', 'not-in-club': 'Có người không ở trong câu lạc bộ cần có.',
  'not-your-partner': 'Bạn đánh đôi phải là bạn bè hoặc người cùng câu lạc bộ.', 'already-entered': 'Có người trong đó đã có suất ở giải này.', 'tournament-full': 'Giải đã đủ suất.',
  'too-few': 'Cần ít nhất 4 suất mới chốt được.', 'entries-changed': 'Danh sách vừa đổi. Hãy xem lại thứ tự rồi chốt.', 'left-club': 'Có suất gồm người đã rời câu lạc bộ. Hãy đổi hoặc rút suất đó trước.',
  'match-not-open': 'Trận này chưa mở.', 'not-your-match': 'Đây không phải trận của bạn.', 'too-late': 'Bạn điểm danh trễ: trận đã được phân xử và không mở lại.', 'match-over': 'Trận này đã xong.',
  'match-not-over': 'Trận chưa đến lúc làm việc này.', 'already-disputed': 'Trận này đã có khiếu nại.', 'next-started': 'Trận kế tiếp đã bắt đầu nên không đổi được.', 'dispute-over': 'Đã hết thời gian khiếu nại.',
  'club-in-tournament': 'Câu lạc bộ đang dự giải nên chưa giải tán được.',
  'own-match': 'Bạn đấu trong trận này nên người tổ chức khác phải quyết định.', 'no-dispute': 'Trận này không có khiếu nại đang chờ.', 'bad-reason': 'Hãy viết lý do, nhiều nhất 200 ký tự.',
};
export const FRIENDLY_ERRORS: Record<string, string> = {
  'bad-request': 'Thông tin chưa hợp lệ. Hãy chọn đủ người cho đội, không chọn trùng.', 'not-found': 'Câu lạc bộ hoặc trận giao hữu này không còn.', 'not-allowed': 'Chỉ chủ hoặc quản lý làm được việc này.',
  'friendly-over': 'Lời mời hoặc trận này đã đóng.', 'not-for-you': 'Lời mời này do câu lạc bộ bạn gửi; bên kia mới nhận được.', 'not-in-club': 'Có người trong đội không còn ở câu lạc bộ.',
  'team-changed': 'Đội của một bên không còn đúng (có người đã rời hoặc ở cả hai đội). Hãy chọn lại hoặc hủy lời mời.', 'too-many-friendlies': 'Câu lạc bộ đang có quá nhiều lời mời chưa xong.',
  'already-invited': 'Hai câu lạc bộ đang có một trận giao hữu chưa xong.',
};

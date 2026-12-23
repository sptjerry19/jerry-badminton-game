// PROTOTYPE - NOT FOR PRODUCTION. Lets the D03 page play through src/server instead of d03-server.mjs.
import { createRoom, joinRoom, openLink, RoomRequestError, type LinkMessage, type RoomLink, type RoomTicket } from '../../src/net/RoomLink';
import type { ClientPacket } from '../../src/net/Protocol';

type Handler = (data: never) => void;
const REFUSED = { version: 'Phiên bản không khớp, hãy tải lại trang', ticket: 'Vé vào phòng không còn hiệu lực. Tải lại trang để tạo phòng mới.' };
const FAILED: Record<number, string> = { 404: 'Không có phòng này', 409: 'Phòng đã đủ hai người',
  429: 'Bạn thao tác quá nhanh, hãy đợi một phút', 503: 'Máy chủ đã đầy, hãy thử lại sau' };
/** Kept per tab, so a reload returns to the same seat. */
const SEAT = 'jerry-online-seat';

/** Same on/send shape as Vite's dev socket, which the page was written for. */
export function online(code: string | null) {
  const handlers = new Map<string, Handler>(), status = document.getElementById('status')!;
  const emit = (event: string, data: unknown) => handlers.get('d03:' + event)?.(data as never);
  const notice = document.createElement('p');
  notice.setAttribute('role', 'alert'); notice.style.cssText = 'color:#ffd166;font-weight:700;min-height:1.4em';
  status.after(notice);
  let link: RoomLink | null = null, side = '', countdown = 0;
  const warn = (text: () => string) => {
    clearInterval(countdown); notice.textContent = text();
    if (notice.textContent) countdown = window.setInterval(() => { notice.textContent = text(); }, 500);
  };
  const ended = (m: Extract<LinkMessage, { type: 'closed' }>): string | null => {
    const mine = 'by' in m && m.by === side;
    if (m.why === 'left') return mine ? 'Bạn đã rời trận và bị xử thua.' : 'Đối thủ đã rời trận. Bạn thắng.';
    if (m.why === 'away') return mine ? 'Bạn mất kết nối quá lâu và bị xử thua.' : 'Đối thủ mất kết nối quá lâu. Bạn thắng.';
    if (m.why === 'expired') return 'Phòng đã hết hạn. Không ai bị xử thua.';
    if (m.why === 'server') return 'Máy chủ gặp sự cố, trận bị hủy. Không ai bị xử thua.';
    if (m.why === 'replaced') return 'Ghế này đang được chơi ở cửa sổ khác.';
    return m.why === 'gone' ? 'Trận không còn trên máy chủ. Tải lại trang để tạo phòng mới.' : null;
  };
  const receive = (ticket: RoomTicket) => (m: LinkMessage) => {
    if (m.type === 'refused' || m.type === 'closed' && m.why !== 'replaced') sessionStorage.removeItem(SEAT);
    if (m.type === 'refused') emit('refused', { why: REFUSED[m.why] });
    else if (m.type === 'snapshot') emit('snapshot', m.snapshot);
    else if (m.type === 'reconnecting') warn(() => 'Mất kết nối. Đang nối lại…');
    else if (m.type === 'opponent') {
      const until = performance.now() + m.holdMs;
      warn(() => m.away ? `Đối thủ mất kết nối. Giữ ghế thêm ${Math.max(0, Math.ceil((until - performance.now()) / 1000))} giây.` : '');
    } else if (m.type === 'waiting') {
      warn(() => '');
      if (status.querySelector('a')) return;
      const friend = new URL(location.href); friend.search = '?room=' + ticket.room;
      const a = document.createElement('a'); a.href = friend.href; a.target = '_blank'; a.textContent = friend.href; a.style.color = '#95d4fa';
      status.replaceChildren(`Mã phòng ${ticket.room}. Mở liên kết này ở cửa sổ hoặc máy thứ hai: `, a);
    } else {
      warn(() => '');
      if (m.type === 'start') side = m.side;
      emit(m.type, m);
      const text = m.type === 'closed' && ended(m);
      if (text) status.textContent = text;
    }
  };
  const enter = async () => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SEAT) ?? 'null') as RoomTicket | null;
      const ticket = saved && (!code || code === saved.room) ? saved
        : code ? await joinRoom(location.origin, code) : await createRoom(location.origin);
      sessionStorage.setItem(SEAT, JSON.stringify(ticket));
      link = openLink(location.origin, ticket, receive(ticket));
    } catch (e) {
      emit('refused', { why: e instanceof RoomRequestError && FAILED[e.status] || 'Chưa kết nối được máy chủ. Hãy chạy npm run server.' });
    }
  };
  return {
    on: (event: string, handler: Handler) => { handlers.set(event, handler); },
    send: (event: string, data: unknown) => {
      if (event === 'd03:join') void enter();
      if (event === 'd03:input') link?.send(data as ClientPacket);
      if (event === 'd03:leave' && link) { link.close(); receive({ room: '', side: 'near', ticket: '' })({ type: 'closed', why: 'left', by: side as 'near' | 'far' }); }
    },
  };
}

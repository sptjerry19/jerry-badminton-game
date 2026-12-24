import { INVITE_CODE, ROOM_CODE } from '../net/LobbyProtocol';

export type MessagePart = { type: 'text'; text: string } | { type: 'link'; text: string; url: string } | { type: 'invite'; code: string };
/** The game's address on Jbam's origin. */
const GAME_PATH = '/badminton/';
/** Link that opens a match room, by its code or by an invite. */
export const inviteUrl = (origin: string, code: string): string => `${origin}${GAME_PATH}?room=${code}`;
/** Body of the Jbam message that invites a friend. */
export const inviteText = (origin: string, code: string): string => INVITE_CODE.test(code)
  // Without the room's own code: that one does not run out.
  ? `Vào sân cầu lông với mình nhé! Lời mời này sớm hết hạn: ${inviteUrl(origin, code)}`
  : `Vào sân cầu lông với mình nhé! Mã phòng ${code}: ${inviteUrl(origin, code)}`;

/** Room code or invite of an exact room link of this origin, else null. */
function inviteCode(url: URL, origin: string): string | null {
  const code = url.searchParams.get('room') ?? '';
  return (ROOM_CODE.test(code) || INVITE_CODE.test(code)) && url.href === inviteUrl(origin, code) ? code : null;
}
/** Split a message into text, web links and match invites. Nothing but http(s) becomes a link. */
export function linkParts(body: string, origin: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let end = 0;
  const text = (to: number) => { if (to > end) parts.push({ type: 'text', text: body.slice(end, to) }); };
  for (const match of body.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    const raw = match[0].replace(/[.,!?;:)\]}'…]+$/, '');
    let url: URL;
    try { url = new URL(raw); } catch { continue; }
    // `https://jbam.vn@evil.test` reads like another site.
    if (url.username || url.password) continue;
    text(match.index);
    const code = inviteCode(url, origin);
    parts.push(code ? { type: 'invite', code } : { type: 'link', text: raw, url: url.href });
    end = match.index + raw.length;
  }
  text(body.length);
  return parts;
}
/** Absolute http(s) address of a server-supplied picture or video, else null. */
export function safeMediaUrl(value: unknown, origin: string): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch { return null; }
}

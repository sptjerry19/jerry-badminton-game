import { chatText, QUICK_PHRASES, ROOM_TEXT_MAX, TEAM_PHRASES, type ChatChannel, type ChatSay, type LobbyMessage } from '../src/net/LobbyProtocol';
import type { LobbyConfig } from './LobbyConfig';
import { RateWindow } from './RateWindow';

const CHANNELS: Record<ChatChannel, true> = { room: true, match: true, team: true };

/** Read an untrusted message: a known channel with either a phrase that belongs there or clean text; null otherwise. */
export function parseChat({ channel, phrase, text }: Record<string, unknown>): ({ channel: ChatChannel } & ChatSay) | null {
  if (typeof channel !== 'string' || !Object.hasOwn(CHANNELS, channel)) return null;
  const to = { channel: channel as ChatChannel };
  if (text !== undefined) { const clean = phrase === undefined ? chatText(text, ROOM_TEXT_MAX) : null; return clean === null ? null : { ...to, text: clean }; }
  if (typeof phrase !== 'string' || !(Object.hasOwn(QUICK_PHRASES, phrase) || channel === 'team' && Object.hasOwn(TEAM_PHRASES, phrase))) return null;
  return { ...to, phrase: phrase as keyof typeof QUICK_PHRASES };
}

/** Numbers and limits what is said. It keeps no message; who may hear it is up to the caller. */
export class RoomChat {
  private readonly times: RateWindow;
  constructor(limits: Pick<LobbyConfig, 'chatCount' | 'chatWindowMs'>) { this.times = new RateWindow(limits.chatCount, limits.chatWindowMs); }

  /** The message to pass on, or the refusal for its sender; phrases and text share one limit. */
  say(from: number, channel: ChatChannel, { phrase, text }: ChatSay, now: number): Extract<LobbyMessage, { type: 'chat' | 'chat-refused' }> {
    const waitMs = this.times.take(from, now);
    if (waitMs) return { type: 'chat-refused', waitMs };
    return { type: 'chat', id: crypto.randomUUID(), from, channel, ...(phrase ? { phrase } : { text: text! }) };
  }
}

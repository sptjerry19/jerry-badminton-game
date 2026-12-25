import { createLocalRecordId } from '../core/localRecordId';
import type { CharacterId } from '../game/types';
import { CHARACTERS } from '../player/CharacterCatalog';
import type { JbamClient } from './JbamClient';
import { inviteText } from './links';

export interface Person { readonly id: number; readonly name: string; readonly avatar: string | null }
export interface Page<T> { readonly items: T[]; readonly more: boolean }
/** Friendship seen from the signed-in member. `blocked`: by this member; a block by the other one is never told. */
export type Friendship = 'none' | 'friends' | 'sent' | 'received' | 'blocked';
export type RelationshipAction = 'request' | 'cancel' | 'accept' | 'reject' | 'unfriend' | 'block' | 'unblock';
/** A member as the game shows them: `name` and `avatar` are the ones chosen for the game, or else Jbam's. */
export interface Player extends Person {
  readonly jbamName: string; readonly level: number; readonly relation: Friendship;
  /** Null for someone who is not a friend; a friend who hides it looks offline. */
  readonly online: boolean | null;
}
/** The signed-in member's own profile, with the parts nobody else gets. */
export interface OwnPlayer extends Player {
  readonly username: string | null; readonly character: CharacterId | null;
  readonly friendCode: string; readonly xp: number; readonly hidePresence: boolean;
}
export interface PlayerChange { username?: string; character?: CharacterId; hidePresence?: boolean }
/** Lists about the signed-in member; `received` and `sent` are waiting friend requests. */
export type PeopleList = 'friends' | 'received' | 'sent' | 'blocked';
export interface Conversation {
  readonly id: number; readonly status: 'pending' | 'accepted'; readonly requestedBy: number; readonly peer: Person;
  readonly blocked: boolean; /** This member did it; a block by the other one is not told. */ readonly blockedByMe: boolean; readonly myRead: number; readonly peerRead: number; readonly unread: number;
}
export interface Media {
  readonly id: string; readonly kind: 'image' | 'video'; readonly status: 'ready' | 'processing' | 'failed';
  /** Signed address, good for about a minute; ask `media()` for a new one. */
  readonly url: string | null; readonly poster: string | null;
}
export interface Message {
  readonly id: number; readonly userId: number; readonly body: string; readonly clientId: string;
  readonly at: number | null; readonly media: readonly Media[];
}
export interface MessagePage { readonly messages: Message[]; readonly more: boolean; readonly conversation: Conversation }

/** Limits of Jbam's API. */
export const MESSAGE_MAX = 5000, IMAGE_MAX_BYTES = 5 * 1024 * 1024, IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const list = (value: unknown): any[] => Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : [];
const text = (value: unknown): string => typeof value === 'string' ? value : '';
const person = (value: any): Person => ({ id: Number(value?.id), name: text(value?.name) || 'Thành viên', avatar: text(value?.avatar) || null });
/** Message rows carry UTC times without a zone. */
export function parseServerTime(value: unknown): number | null {
  const raw = text(value), time = Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?$/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw);
  return Number.isNaN(time) ? null : time;
}
const conversation = (value: any): Conversation => ({
  id: Number(value.id), status: value.status === 'accepted' ? 'accepted' : 'pending', requestedBy: Number(value.requested_by), peer: person(value.peer),
  blocked: Boolean(value.blocked), blockedByMe: Boolean(value.blocked_by_me), myRead: Number(value.my_read_id) || 0, peerRead: Number(value.peer_read_id) || 0, unread: Number(value.unread) || 0,
});
const media = (value: any): Media => ({
  id: text(value?.id), kind: text(value?.mime).startsWith('video/') ? 'video' : 'image',
  status: value?.status === 'ready' || value?.status === 'processing' ? value.status : 'failed', url: text(value?.url) || null, poster: text(value?.poster) || null,
});
const message = (value: any): Message => ({
  id: Number(value.id), userId: Number(value.user_id), body: text(value.body), clientId: text(value.client_message_id),
  at: parseServerTime(value.created_at), media: list(value.media).map(media),
});
const RELATIONS: readonly unknown[] = ['friends', 'sent', 'received', 'blocked'];
const characterOf = (value: any): CharacterId | null => Object.hasOwn(CHARACTERS, text(value?.character)) ? value.character : null;
const player = (value: any): Player => {
  const { id, name, avatar } = person(value), character = characterOf(value);
  return { id, name: text(value?.username) || name, jbamName: name, avatar: character ? CHARACTERS[character].avatar : avatar, level: Number(value?.level) || 1,
    relation: RELATIONS.includes(value?.relation) ? value.relation : 'none', online: typeof value?.online === 'boolean' ? value.online : null };
};
const ownPlayer = (value: any): OwnPlayer => ({
  ...player(value), username: text(value?.username) || null, character: characterOf(value),
  friendCode: text(value?.friend_code), xp: Number(value?.xp) || 0, hidePresence: value?.hide_presence === true,
});

/** Jbam's friends and messages as typed calls. */
export class SocialApi {
  constructor(private readonly client: Pick<JbamClient, 'get' | 'post' | 'put' | 'upload'>) {}

  /** One page of a list, online friends first. `search` narrows it by name. */
  async people(which: PeopleList | 'search', page = 1, search = ''): Promise<Page<Player>> {
    const answer = await this.client.get<any>('/badminton/people/' + which, { page, search: search.slice(0, 100) || undefined });
    return { items: list(answer?.data).map(player), more: Boolean(answer?.has_more) };
  }
  /** Find members by a part of their name, or by their whole friend code. */
  search(name: string, page = 1): Promise<Page<Player>> { return this.people('search', page, name); }
  /** The signed-in member's own game profile. */
  async player(me: number): Promise<OwnPlayer> { return ownPlayer(await this.client.get('/badminton/players/' + me)); }
  /** Change parts of the own game profile. A name in use by someone else is a `conflict`. */
  async savePlayer(me: number, { username, character, hidePresence }: PlayerChange): Promise<OwnPlayer> {
    return ownPlayer(await this.client.put('/badminton/players/' + me, { username, avatar: character, hide_presence: hidePresence }));
  }
  /** Report this page as open, and return after how many milliseconds to report again. */
  async beat(): Promise<number> { return Number((await this.client.put<any>('/badminton/presence'))?.beat_seconds) * 1000 || 0; }
  /** Change a friendship and return the result. */
  async relate(id: number, action: RelationshipAction): Promise<Friendship> {
    return friendshipWith(id, await this.client.post(`/profiles/${id}/relationship`, { action }));
  }

  async conversations(page = 1): Promise<Page<Conversation>> {
    const answer = await this.client.get<any>('/conversations', { page });
    return { items: list(answer?.data).map(conversation), more: Boolean(answer?.has_more) };
  }
  /** Open the conversation with a member, creating it when needed. */
  async startConversation(userId: number): Promise<Conversation> { return conversation(await this.client.post('/conversations', { user_id: userId })); }
  /** The newest 50 messages, or 50 on one side of a message id. */
  async messages(id: number, range: { before?: number; after?: number } = {}): Promise<MessagePage> {
    const answer = await this.client.get<any>(`/conversations/${id}/messages`, range);
    return { messages: list(answer.data).map(message), more: Boolean(answer.has_more), conversation: conversation(answer.conversation) };
  }
  /** Send a message; repeating a call with the same `uuid` never sends it twice. */
  async send(id: number, uuid: string, body: string, mediaIds: string[] = []): Promise<void> {
    await this.client.post(`/conversations/${id}/messages`, { body, client_message_id: uuid, media_ids: mediaIds });
  }
  /** Upload a picture for one message and return its id. */
  async uploadImage(file: Blob): Promise<string> { return media(await this.client.upload('/social-media', file, { purpose: 'message' })).id; }
  /** A fresh signed address for private media. */
  async media(id: string): Promise<Media> { return media(await this.client.get(`/social-media/${id}/access`)); }
  async accept(id: number): Promise<void> { await this.client.put(`/conversations/${id}/accept`); }
  /** Take back an own block of a member. */
  async unblock(id: number): Promise<void> { await this.client.post(`/profiles/${id}/relationship`, { action: 'unblock' }); }
  async read(id: number, messageId: number): Promise<void> { await this.client.put(`/conversations/${id}/read`, { message_id: messageId }); }

  /** Invite a member to a match room with an ordinary Jbam message. */
  async sendInvite(userId: number, code: string, origin: string, uuid = createLocalRecordId()): Promise<void> {
    await this.send((await this.startConversation(userId)).id, uuid, inviteText(origin, code));
  }
}
function friendshipWith(id: number, profile: any): Friendship {
  const relation = profile?.friendship;
  return profile?.blocked_by_me ? 'blocked' : !relation ? 'none' : relation.status === 'accepted' ? 'friends' : Number(relation.requested_by) === id ? 'received' : 'sent';
}

import { createLocalRecordId } from '../core/localRecordId';
import type { JbamClient } from './JbamClient';
import { inviteText } from './links';

export interface Person { readonly id: number; readonly name: string; readonly avatar: string | null }
export interface Page<T> { readonly items: T[]; readonly more: boolean }
/** Friendship seen from the signed-in member. */
export type Friendship = 'none' | 'friends' | 'sent' | 'received';
export type RelationshipAction = 'request' | 'cancel' | 'accept' | 'reject' | 'unfriend';
export interface Conversation {
  readonly id: number; readonly status: 'pending' | 'accepted'; readonly requestedBy: number; readonly peer: Person;
  readonly blocked: boolean; readonly myRead: number; readonly peerRead: number; readonly unread: number;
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
  blocked: Boolean(value.blocked), myRead: Number(value.my_read_id) || 0, peerRead: Number(value.peer_read_id) || 0, unread: Number(value.unread) || 0,
});
const media = (value: any): Media => ({
  id: text(value?.id), kind: text(value?.mime).startsWith('video/') ? 'video' : 'image',
  status: value?.status === 'ready' || value?.status === 'processing' ? value.status : 'failed', url: text(value?.url) || null, poster: text(value?.poster) || null,
});
const message = (value: any): Message => ({
  id: Number(value.id), userId: Number(value.user_id), body: text(value.body), clientId: text(value.client_message_id),
  at: parseServerTime(value.created_at), media: list(value.media).map(media),
});
const people = (value: any): Page<Person> => ({ items: list(value?.data).map(person), more: Boolean(value?.has_more) });

/** Jbam's friends and messages as typed calls. */
export class SocialApi {
  constructor(private readonly client: Pick<JbamClient, 'get' | 'post' | 'put' | 'upload'>) {}

  async friends(me: number, page = 1, search = ''): Promise<Page<Person>> {
    return people(await this.client.get(`/profiles/${me}/people/friends`, { page, search: search || undefined }));
  }
  /** People who asked to be friends and wait for an answer. */
  async requests(me: number, page = 1): Promise<Page<Person>> { return people(await this.client.get(`/profiles/${me}/people/requests`, { page })); }
  /** Find members by name or username. */
  async search(name: string, page = 1): Promise<Page<Person>> { return people(await this.client.get('/people', { search: name.slice(0, 100), page })); }
  async friendship(id: number): Promise<Friendship> { return friendshipWith(id, await this.client.get(`/profiles/${id}`)); }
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
  async read(id: number, messageId: number): Promise<void> { await this.client.put(`/conversations/${id}/read`, { message_id: messageId }); }

  /** Invite a member to a match room with an ordinary Jbam message. */
  async sendInvite(userId: number, code: string, origin: string, uuid = createLocalRecordId()): Promise<void> {
    await this.send((await this.startConversation(userId)).id, uuid, inviteText(origin, code));
  }
}
function friendshipWith(id: number, profile: any): Friendship {
  const relation = profile?.friendship;
  return !relation ? 'none' : relation.status === 'accepted' ? 'friends' : Number(relation.requested_by) === id ? 'received' : 'sent';
}

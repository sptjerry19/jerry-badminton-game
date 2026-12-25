import type { JbamClient } from './JbamClient';
import { parseServerTime, type Person } from './SocialApi';

/** What this member may do with the shared channel. `pending`: open reports, for reviewers. */
export interface ChannelStatus { readonly access: boolean; readonly reviewer: boolean; readonly pending: number; readonly maxLength: number }
export interface ChannelMessage {
  readonly id: number; readonly author: Person; readonly body: string; readonly at: number | null;
  /** Taken out by a reviewer; only the review queue still shows it. */
  readonly hidden: boolean;
  /** Already reported by this member. */
  readonly reported: boolean;
}
export interface ChannelReport { readonly id: number; readonly reason: string; readonly reporter: string; readonly at: number | null; readonly message: ChannelMessage }

const list = (value: unknown): any[] => Array.isArray(value) ? value : [];
const text = (value: unknown): string => typeof value === 'string' ? value : '';
const message = (value: any): ChannelMessage => ({
  id: Number(value?.id), author: { id: Number(value?.user?.id), name: text(value?.user?.name) || 'Thành viên', avatar: text(value?.user?.avatar) || null },
  body: text(value?.body), at: parseServerTime(value?.created_at), hidden: Boolean(value?.hidden), reported: Boolean(value?.reported),
});

/** The game's shared channel in Jbam, as typed calls. */
export class ChannelApi {
  constructor(private readonly client: Pick<JbamClient, 'get' | 'post' | 'request'>) {}

  async status(): Promise<ChannelStatus> {
    const answer = await this.client.get<any>('/badminton/channel');
    return { access: answer?.access === true, reviewer: answer?.reviewer === true, pending: Number(answer?.pending) || 0, maxLength: Number(answer?.max_length) || 300 };
  }
  /** The newest messages, oldest first. */
  async messages(): Promise<ChannelMessage[]> { return list(await this.client.get('/badminton/channel/messages')).map(message); }
  /** Post a message; repeating a call with the same `uuid` never posts it twice. */
  async send(uuid: string, body: string): Promise<ChannelMessage> { return message(await this.client.post('/badminton/channel/messages', { body, client_message_id: uuid })); }
  async report(id: number, reason: string): Promise<void> { await this.client.post(`/badminton/channel/messages/${id}/report`, { reason }); }

  /** Open reports, oldest first. For reviewers only. */
  async reports(): Promise<ChannelReport[]> {
    return list(await this.client.get('/badminton/channel/reports')).map(value => ({
      id: Number(value?.id), reason: text(value?.reason), reporter: text(value?.reporter?.name) || 'Thành viên', at: parseServerTime(value?.created_at), message: message(value?.message),
    }));
  }
  /** Close one report; `hide` also takes its message out of the channel. */
  async review(id: number, status: 'reviewed' | 'dismissed', hide = false): Promise<void> { await this.client.request('PATCH', `/badminton/channel/reports/${id}`, { body: { status, hide } }); }
}

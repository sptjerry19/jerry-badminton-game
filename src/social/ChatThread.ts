import { createLocalRecordId } from '../core/localRecordId';
import { errorText, JbamError } from './JbamClient';
import type { RealtimeEvent } from './JbamRealtime';
import type { Conversation, Message, SocialApi } from './SocialApi';

/** A message on its way. It keeps its UUID, so a retry cannot send it twice. */
export interface Outgoing {
  readonly uuid: string; readonly body: string; readonly file: File | null;
  mediaId?: string; state: 'sending' | 'sent' | 'failed'; error: string;
}
/** What the member may do here. `first-message`: one message until the other side accepts; `waiting`: it was sent; `own-block`: this member blocked the other. */
export type ThreadAccess = 'open' | 'first-message' | 'waiting' | 'must-accept' | 'blocked' | 'own-block';
/** Why this member cannot simply write, or an empty text. Somebody who was blocked is not told so. */
export const accessText = (access: ThreadAccess, name: string): string => ({
  open: '', 'first-message': `${name} chưa chấp nhận trò chuyện. Bạn gửi được một tin; muốn nhắn tiếp phải chờ ${name} chấp nhận.`,
  waiting: `Yêu cầu nhắn tin đã gửi. Bạn nhắn tiếp được khi ${name} chấp nhận.`,
  'must-accept': `${name} muốn nhắn tin với bạn. Chấp nhận để trả lời.`,
  blocked: 'Không thể gửi tin trong cuộc trò chuyện này.',
  'own-block': `Bạn đã chặn ${name}. Bỏ chặn để nhắn tin lại.`,
})[access];

/** One open conversation of one signed-in member. */
export class ChatThread {
  conversation: Conversation | null = null;
  messages: Message[] = [];
  /** Older messages exist. */
  more = false;
  loading = false;
  error: unknown = null;
  private id: number | null = null;
  private generation = 0;
  private readonly unsent = new Map<number, Outgoing>();
  private running?: Promise<void>;
  private again = false;
  private paging = false;

  constructor(private readonly api: SocialApi, private readonly me: number, private readonly changed: () => void,
    private readonly uuid: () => string = createLocalRecordId) {}

  get outgoing(): Outgoing | null { return this.id === null ? null : this.unsent.get(this.id) ?? null; }
  get access(): ThreadAccess {
    const c = this.conversation;
    if (!c || c.blocked) return c?.blockedByMe ? 'own-block' : 'blocked';
    if (c.status === 'accepted') return 'open';
    if (c.requestedBy !== this.me) return 'must-accept';
    return this.messages.length || (this.outgoing && this.outgoing.state !== 'failed') ? 'waiting' : 'first-message';
  }
  /** Show a conversation from its newest messages. */
  async open(id: number): Promise<void> {
    const generation = this.reset();
    this.id = id; this.loading = true;
    this.changed();
    try {
      const page = await this.api.messages(id);
      if (generation !== this.generation) return;
      this.take(page.messages); this.more = page.more; this.conversation = page.conversation;
    } catch (error) {
      if (generation !== this.generation) return;
      this.error = error;
    }
    this.loading = false;
    this.changed();
  }
  /** Leave the conversation. A message on its way still finishes, and an unsent one waits for the next visit. */
  close(): void { this.reset(); }

  /** Load what is newer than the last known message. */
  sync(): Promise<void> {
    if (!this.conversation) return Promise.resolve();
    if (this.running) { this.again = true; return this.running; }
    const run = this.catchUp().finally(() => { if (this.running === run) this.running = undefined; });
    return this.running = run;
  }
  private async catchUp(): Promise<void> {
    const generation = this.generation, id = this.id!;
    try {
      let more: boolean;
      do {
        this.again = false;
        const page = await this.api.messages(id, { after: this.messages.at(-1)?.id ?? 0 });
        if (generation !== this.generation) return;
        this.take(page.messages); this.conversation = page.conversation; this.error = null;
        more = page.more && page.messages.length > 0;
      } while (more || this.again);
    } catch (error) {
      if (generation !== this.generation) return;
      this.error = error;
    }
    this.changed();
  }
  /** Load the page before the oldest known message. */
  async older(): Promise<void> {
    const first = this.messages[0], generation = this.generation;
    if (!first || !this.more || this.paging) return;
    this.paging = true;
    try {
      const page = await this.api.messages(this.id!, { before: first.id });
      if (generation !== this.generation) return;
      this.take(page.messages); this.more = page.more; this.error = null;
    } catch (error) {
      if (generation !== this.generation) return;
      this.error = error;
    } finally { this.paging = false; }
    this.changed();
  }

  /** Send text, a picture or both. One message at a time. */
  async send(body: string, file: File | null = null): Promise<void> {
    if (this.id === null || (!body.trim() && !file) || (this.outgoing && this.outgoing.state !== 'sent')) return;
    const outgoing: Outgoing = { uuid: this.uuid(), body, file, state: 'sending', error: '' };
    this.unsent.set(this.id, outgoing);
    await this.deliver(this.id, outgoing);
  }
  /** Try a failed message again. */
  async retry(): Promise<void> { if (this.outgoing?.state === 'failed') await this.deliver(this.id!, this.outgoing); }
  /** Give up on a failed message and return it for editing. */
  discard(): Outgoing | null {
    const outgoing = this.outgoing;
    if (outgoing?.state !== 'failed') return null;
    this.unsent.delete(this.id!);
    this.changed();
    return outgoing;
  }
  private async deliver(id: number, outgoing: Outgoing): Promise<void> {
    const generation = this.generation;
    outgoing.state = 'sending'; outgoing.error = '';
    this.changed();
    try {
      if (outgoing.file) outgoing.mediaId ??= await this.api.uploadImage(outgoing.file);
      await this.api.send(id, outgoing.uuid, outgoing.body, outgoing.mediaId ? [outgoing.mediaId] : []);
      outgoing.state = 'sent';
    } catch (error) {
      outgoing.state = 'failed';
      outgoing.error = error instanceof JbamError && error.kind === 'forbidden' ? 'Người này chưa chấp nhận tin nhắn hoặc không nhận tin của bạn.' : errorText(error);
    }
    if (generation !== this.generation) {
      // Shown again only if it failed; a sent message comes from the server.
      if (outgoing.state === 'sent' && this.unsent.get(id) === outgoing) this.unsent.delete(id);
      if (this.id !== id) return;
    }
    this.changed();
    await this.sync();
  }

  /** Accept a stranger's request to chat. Rejects when it could not be accepted. */
  async accept(): Promise<void> { await this.api.accept(this.id!); await this.sync(); }
  /** Take back the own block. Rejects when that fails. */
  async unblock(): Promise<void> { await this.api.unblock(this.conversation!.peer.id); await this.sync(); }
  /** Tell the server the newest message was seen. */
  async markRead(): Promise<boolean> {
    const last = this.messages.at(-1)?.id, conversation = this.conversation;
    if (!last || !conversation || last <= conversation.myRead) return false;
    this.conversation = { ...conversation, myRead: last, unread: 0 };
    try { await this.api.read(conversation.id, last); return true; } catch {
      if (this.conversation?.id === conversation.id) this.conversation = { ...this.conversation, myRead: conversation.myRead };
      return false;
    }
  }
  event(event: RealtimeEvent): void {
    if (event.type === 'resync') { void this.sync(); return; }
    if (event.type === 'NotificationChanged' || !this.conversation || Number(event.conversation_id) !== this.id) return;
    if (event.type !== 'MessageRead' || !event.reader_id || !event.message_id) { void this.sync(); return; }
    const field = Number(event.reader_id) === this.me ? 'myRead' : 'peerRead';
    this.conversation = { ...this.conversation, [field]: Math.max(this.conversation[field], Number(event.message_id)) };
    this.changed();
  }

  private reset(): number {
    this.id = null; this.conversation = null; this.messages = []; this.more = false; this.loading = false; this.error = null;
    this.running = undefined; this.again = false; this.paging = false;
    return ++this.generation;
  }
  private take(rows: Message[]): void {
    const known = new Map(this.messages.map(message => [message.id, message]));
    for (const row of rows) known.set(row.id, row);
    this.messages = [...known.values()].sort((a, b) => a.id - b.id);
    // Covers a message that arrived although its answer was lost.
    const uuid = this.outgoing?.uuid;
    if (uuid && rows.some(row => row.userId === this.me && row.clientId === uuid)) this.unsent.delete(this.id!);
  }
}

import { createLocalRecordId } from '../core/localRecordId';
import type { ChannelApi, ChannelMessage } from './ChannelApi';
import { errorText, JbamError } from './JbamClient';

/** The shared channel as one member sees it. The server's newest page replaces the last one, so hidden messages and blocked members disappear. */
export class ChannelThread {
  messages: ChannelMessage[] = [];
  /** The first answer has come. */
  loaded = false;
  error: unknown = null;
  sending = false;
  /** Kept with the text it belongs to, so that trying again cannot post it twice. */
  private draft: { readonly uuid: string; readonly body: string } | null = null;
  /** Changes with everything that makes an answer still on its way out of date. */
  private turn = 0;

  constructor(private readonly api: Pick<ChannelApi, 'messages' | 'send' | 'report'>, private readonly changed: () => void, private readonly uuid: () => string = createLocalRecordId) {}

  /** The channel is switched off, or no longer for this member. */
  get closed(): boolean { return this.error instanceof JbamError && this.error.kind === 'forbidden'; }

  async load(): Promise<void> {
    const turn = ++this.turn;
    try {
      const messages = await this.api.messages();
      if (turn !== this.turn) return;
      this.messages = messages; this.loaded = true; this.error = null;
    } catch (error) {
      if (turn !== this.turn) return;
      this.error = error;
    }
    this.changed();
  }
  /** Post `text`. Returns what went wrong, for the member, or null; keep the text then and call again to retry. */
  async send(text: string): Promise<string | null> {
    const body = text.trim();
    if (!body || this.sending) return null;
    if (this.draft?.body !== body) this.draft = { uuid: this.uuid(), body };
    this.sending = true;
    this.changed();
    try {
      const sent = await this.api.send(this.draft.uuid, body);
      this.draft = null;
      this.turn++;
      this.messages = [...this.messages.filter(message => message.id !== sent.id), sent];
      return null;
    } catch (error) {
      const wait = error instanceof JbamError && error.kind === 'busy' ? Number((error.data as { retry_after?: unknown } | null)?.retry_after) : 0;
      return wait > 0 ? `Bạn nhắn nhanh quá, đợi ${wait} giây.` : errorText(error);
    } finally {
      this.sending = false;
      this.changed();
    }
  }
  /** Report somebody else's message. Rejects when that failed. */
  async report(id: number, reason: string): Promise<void> {
    await this.api.report(id, reason);
    this.turn++;
    this.messages = this.messages.map(message => message.id === id ? { ...message, reported: true } : message);
    this.changed();
  }
  /** Forget it; answers still on their way change nothing. */
  dispose(): void { this.turn++; }
}

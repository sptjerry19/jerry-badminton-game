import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { MatchResult } from '../src/net/MatchResult';

/** A match that is being played, as the record it gets if the server dies now. */
export interface RunningMatch { result: MatchResult; players: readonly { id: number; name: string }[] }

/**
 * The matches being played, in a small file beside the history. A server that is killed cannot write records any more;
 * the next one finds here what was cut off and records it as cancelled by the service.
 */
export class RunningMatches {
  private readonly file: string | null;
  private written = '';

  /** `history`: the history's file; null keeps nothing. */
  constructor(history: string | null, private readonly log: (event: string, detail: Record<string, unknown>) => void) { this.file = history && history + '.running'; }

  /** What the last process left behind. Hand it to the history before the first `save()`. */
  left(): RunningMatch[] {
    if (!this.file) return [];
    try { return JSON.parse(readFileSync(this.file, 'utf8')); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.log('running-damaged', {}); return []; }
  }

  /** Write the matches down when one began or ended, or a point was scored. Never throws. */
  save(matches: readonly RunningMatch[]): void {
    const now = matches.map(({ result: r }) => [r.match, ...r.players.map(p => p.score)]).join(';');
    if (!this.file || now === this.written) return;
    try { writeFileSync(this.file + '.new', JSON.stringify(matches), { mode: 0o600 }); renameSync(this.file + '.new', this.file); this.written = now; }
    catch (error) { this.log('running-write-failed', { error: String(error) }); }
  }
}

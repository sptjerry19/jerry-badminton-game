import { readdirSync, statSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

/** Replay storage tunables. */
export const replayStoreConfig = {
  /** Recordings can be watched, and are kept, this many days after the match. */
  keepDays: 14,
  /**
   * The oldest go first beyond this many (up to 1 MB each), so they never fill the disk they share with the match history.
   * shortcut: one limit for everybody, add one per account when somebody plays short matches just to push others out.
   */
  maxFiles: 1000,
};
type Log = (event: string, detail: Record<string, unknown>) => void;
const NAME = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.json\.gz$/, PART = '.part';
const pack = promisify(gzip);

/** Recordings of finished matches, one compressed file each. Who may read one is up to the caller. Nothing here throws: a match must not suffer from a full disk. */
export class ReplayStore {
  /** When each was stored, oldest first. */
  private readonly files = new Map<string, number>();
  /** Disk work happens one piece after the other, away from the running matches. */
  private work: Promise<void> = Promise.resolve();
  private readonly now: () => number;
  private readonly log: Log;

  constructor(private readonly dir: string, { now = Date.now, log = () => {} }: { now?: () => number; log?: Log } = {}) {
    this.now = now; this.log = log;
    try {
      const names = readdirSync(dir);
      // Cut short by a crash.
      for (const file of names) if (file.endsWith(PART) && NAME.test(file.slice(0, -PART.length))) this.discard(file);
      const found = names.flatMap(file => { const id = NAME.exec(file)?.[1]; return id ? [[id, statSync(join(dir, file)).mtimeMs] as const] : []; });
      for (const [id, at] of found.sort((a, b) => a[1] - b[1])) this.files.set(id, at);
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') log('replay-read-failed', { error: String(error) }); }
    this.sweep();
  }
  /** Whether a recording is stored. */
  has(match: string): boolean { return this.files.has(match); }
  /** The moment from which the recording of a match that ended then is no longer shown. */
  until(endedAt: string): number { return Date.parse(endedAt) + replayStoreConfig.keepDays * 86_400_000; }
  /** Whether a match that ended then is past its time. */
  expired(endedAt: string): boolean { return this.now() >= this.until(endedAt); }
  /** Store a recording; one that is there already is never replaced. */
  add(match: string, text: string): void {
    this.run('replay-write-failed', { match }, async () => {
      const file = match + '.json.gz', path = join(this.dir, file);
      if (!NAME.test(file) || this.has(match)) return;
      await mkdir(this.dir, { recursive: true });
      // Under its own name only when complete.
      try {
        await writeFile(path + PART, await pack(text), { mode: 0o600 });
        await rename(path + PART, path);
      } catch (error) { await rm(path + PART, { force: true }); throw error; }
      this.files.set(match, this.now());
      this.sweep();
    });
  }
  /** The compressed JSON of a recording, or null. */
  async read(match: string): Promise<Buffer | null> {
    if (!this.has(match)) return null;
    try { return await readFile(join(this.dir, match + '.json.gz')); }
    catch (error) { this.log('replay-read-failed', { match, error: String(error) }); return null; }
  }
  /** Delete what is past its time or beyond the limit. */
  sweep(): void {
    for (const [match, at] of this.files) {
      if (this.now() < at + replayStoreConfig.keepDays * 86_400_000 && this.files.size <= replayStoreConfig.maxFiles) break;
      this.files.delete(match);
      this.discard(match + '.json.gz');
    }
  }
  /** Resolves when everything is on disk. Await it before the process ends. */
  async flush(): Promise<void> {
    for (let work; work !== this.work;) { work = this.work; await work; }
  }
  private discard(file: string): void { this.run('replay-delete-failed', { file }, () => rm(join(this.dir, file), { force: true })); }
  private run(failure: string, detail: Record<string, unknown>, job: () => Promise<void>): void {
    this.work = this.work.then(job).catch(error => this.log(failure, { ...detail, error: String(error) }));
  }
}

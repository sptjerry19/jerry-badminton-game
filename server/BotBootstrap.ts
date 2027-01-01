import { createHmac } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { readBots, type BotAccount } from './Bots';

interface Options {
  enabled: boolean;
  file: string | null;
  cache: string | null;
  apiUrl: string;
  key?: string;
  log: (event: string, detail?: Record<string, unknown>) => void;
  request?: typeof fetch;
}

/** Read explicit rosters strictly; otherwise provision via Jbam, retaining the last
 * validated roster in the data volume for restarts and historical classification. */
export async function loadBotAccounts(options: Options): Promise<BotAccount[]> {
  if (options.file) return readBots(await readFile(options.file, 'utf8'));
  let cached: BotAccount[] = [];
  if (options.cache) {
    try { cached = readBots(await readFile(options.cache, 'utf8')); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') options.log('bots-cache-invalid');
    }
  }
  if (!options.enabled) return cached;
  if (!options.key) {
    options.log('bots-bootstrap-unavailable', { reason: 'BADMINTON_SERVER_KEY is not set', cached: cached.length });
    return cached;
  }
  let accounts: BotAccount[];
  try {
    const body = JSON.stringify({ purpose: 'badminton-bot-bootstrap', at: Math.floor(Date.now() / 1000) });
    const signature = createHmac('sha256', options.key).update(body).digest('hex');
    const response = await (options.request ?? fetch)(options.apiUrl.replace(/\/$/, '') + '/badminton/bot-bootstrap', {
      method: 'POST', body, headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Badminton-Signature': signature },
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    accounts = readBots(await response.text());
  } catch {
    // Do not take human matchmaking offline during a backend rollout or outage.
    options.log('bots-bootstrap-unavailable', { reason: 'backend did not return a valid roster', cached: cached.length });
    return cached;
  }
  if (options.cache) {
    try {
      const temporary = options.cache + '.tmp';
      await writeFile(temporary, JSON.stringify(accounts) + '\n', { mode: 0o600 });
      await rename(temporary, options.cache);
    } catch {
      options.log('bots-cache-write-failed');
    }
  }
  options.log('bots-bootstrap-ready', { accounts: accounts.length });
  return accounts;
}

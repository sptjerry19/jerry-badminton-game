import { createHmac } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBotAccounts } from '../../server/BotBootstrap';

const roster = [{ id: 123, name: 'Test bot', character: 'kai', level: 1 }];
let folder: string;
beforeEach(async () => { folder = await mkdtemp(join(tmpdir(), 'bot-bootstrap-')); });
afterEach(async () => { await rm(folder, { recursive: true, force: true }); });
const opts = (cache: string | null = null) => ({ enabled: true, file: null, cache, apiUrl: 'http://api:80/api/', key: 'test-only-key', log: vi.fn() });

describe('automatic online bot roster', () => {
  it('requests a signed roster, validates and caches it, then reuses it when bots are off', async () => {
    const cache = join(folder, 'bots.json');
    const request = vi.fn<typeof fetch>(async (_url, init) => {
      const body = String(init?.body);
      expect(JSON.parse(body).purpose).toBe('badminton-bot-bootstrap');
      expect((init?.headers as Record<string, string>)['X-Badminton-Signature']).toBe(createHmac('sha256', 'test-only-key').update(body).digest('hex'));
      return Response.json(roster);
    });
    expect(await loadBotAccounts({ ...opts(cache), request })).toEqual(roster);
    expect(request.mock.calls[0][0]).toBe('http://api:80/api/badminton/bot-bootstrap');
    expect(JSON.parse(await readFile(cache, 'utf8'))).toEqual(roster);
    expect(await loadBotAccounts({ ...opts(cache), enabled: false, request })).toEqual(roster);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('keeps the human queue alive if the backend is unavailable, using cached validated IDs when possible', async () => {
    const cache = join(folder, 'bots.json');
    const request = vi.fn<typeof fetch>(async () => new Response('', { status: 503 }));
    expect(await loadBotAccounts({ ...opts(cache), request })).toEqual([]);
    await writeFile(cache, JSON.stringify(roster));
    expect(await loadBotAccounts({ ...opts(cache), request })).toEqual(roster);
    // Missing key and an explicit off must not call the provisioning endpoint.
    expect(await loadBotAccounts({ ...opts(), key: undefined, request })).toEqual([]);
    expect(await loadBotAccounts({ ...opts(), enabled: false, request })).toEqual([]);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('does not persist a malformed roster, and retains strict manual-file validation', async () => {
    const cache = join(folder, 'bots.json');
    const request = vi.fn<typeof fetch>(async () => Response.json([{ ...roster[0], id: 0 }]));
    expect(await loadBotAccounts({ ...opts(cache), request })).toEqual([]);
    await expect(readFile(cache, 'utf8')).rejects.toThrow();
    const file = join(folder, 'manual.json');
    await writeFile(file, JSON.stringify(roster));
    expect(await loadBotAccounts({ ...opts(cache), file, request })).toEqual(roster);
    await writeFile(file, 'invalid');
    await expect(loadBotAccounts({ ...opts(cache), file, request })).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  });
});

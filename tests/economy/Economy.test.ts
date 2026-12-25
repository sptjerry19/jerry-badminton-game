import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Economy, economyText, type EconomyState } from '../../src/economy/Economy';
import { eventPhase } from '../../src/economy/RewardsPanel';
import { JbamClient } from '../../src/social/JbamClient';
import { JbamSession } from '../../src/social/JbamSession';
import { SessionVault, TOKEN_KEY, USER_KEY } from '../../src/social/SessionVault';
import { defaultOutfit } from '../../src/wardrobe/WardrobeCatalog';
import { balanceFor, WardrobeStore } from '../../src/wardrobe/WardrobeStore';
import { deferred, fakeFetch, jwt, member, MemoryStorage, NOW, settle, type Call, type Handler } from '../social/fakes';

const yellow = { ...defaultOutfit(), shirt: 'shirt-preview' }, night = { ...defaultOutfit(), racket: 'racket-b' };
const wallet = (part: Partial<EconomyState> = {}): EconomyState => ({
  now: new Date(NOW).toISOString(), balance: 2450, xp: 0, level: 1, items: [], outfit: null,
  catalogue: { version: 1, prices: { 'shirt-preview': 850, 'racket-d': 1400 } }, quests: [], mails: [], events: [], ...part,
});
const refusal = (code: string) => ({ status: 409, errors: { code: [code] } });
/** Jbam for one test: `answer` handles the wallet's own paths. */
function device(answer: Handler, storage = new MemoryStorage()) {
  const { fetch, calls } = fakeFetch(call => call.path === '/api/me' ? { data: member(call.token === jwt(2) ? 2 : 1) } : answer(call));
  const vault = new SessionVault(() => storage), events = new EventTarget(), time = { ms: 0 };
  const client = new JbamClient({ fetch, vault }), session = new JbamSession({ client, vault, events });
  const wardrobe: WardrobeStore = new WardrobeStore(() => storage, () => void economy.wear());
  const economy = new Economy({ client, session, wardrobe, storage: () => storage, events, now: () => time.ms });
  const signIn = async (id: number) => {
    storage.setItem(USER_KEY, JSON.stringify(member(id))); storage.setItem(TOKEN_KEY, jwt(id));
    events.dispatchEvent(Object.assign(new Event('storage'), { key: TOKEN_KEY }));
    await settle();
  };
  void session.start();
  const sent = (part: string) => calls.filter(call => call.path.endsWith(part));
  return { storage, wardrobe, economy, session, signIn, sent, time, events };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe('Economy', () => {
  it('asks nothing for a guest, whose purse stays on the device', async () => {
    const d = device(() => ({ data: wallet() }));
    await d.economy.refresh(); await d.economy.wear(); await settle();
    expect([d.economy.member, d.economy.state, d.sent('economy').length, d.sent('outfit').length]).toEqual([false, null, 0, 0]);
    expect(balanceFor(d.wardrobe.buy('default', 'shirt-preview'))).toBe(1600);
  });
  it('shows a member’s coins, items and outfit from Jbam only', async () => {
    const late = deferred<void>(), d = device(async () => { await late.promise; return { data: wallet({ balance: 30, items: ['shirt-preview'], outfit: yellow }) }; });
    await d.signIn(1);
    expect(balanceFor(d.wardrobe.open('jbam-1'))).toBeNull();
    expect(() => d.wardrobe.buy('jbam-1', 'racket-d')).toThrow();
    late.resolve(); await settle();
    expect(d.wardrobe.open('jbam-1')).toMatchObject({ coins: 30, purchased: ['shirt-preview'], equipped: yellow });
    expect(new WardrobeStore(() => d.storage).open('jbam-1').coins).toBe(30);
    expect(d.sent('outfit')).toHaveLength(0);
  });
  it('F04-01: sends a purchase without an answer again under the same request, and the next one under another', async () => {
    let lose = true;
    const d = device(({ method }) => method === 'POST' && lose ? new TypeError('lost') : { data: wallet({ balance: 1600, items: ['shirt-preview'] }) });
    await d.signIn(1);
    await expect(d.economy.buy('shirt-preview', 850)).rejects.toMatchObject({ kind: 'network' });
    expect(d.economy.failed).toBe(true);
    lose = false;
    await d.economy.buy('shirt-preview', 850);
    await d.economy.buy('racket-d', 1400);
    const [first, again, other] = d.sent('purchases').map(call => call.body);
    expect(first).toEqual({ request: expect.stringMatching(/^[0-9a-f-]{36}$/), item: 'shirt-preview', price: 850 });
    expect(again).toEqual(first); expect(other.request).not.toBe(first.request);
    expect(d.wardrobe.open('jbam-1')).toMatchObject({ coins: 1600, purchased: ['shirt-preview'] });
  });
  it('F04-02: tells why Jbam refused, shows the real balance and lets the player ask anew', async () => {
    let balance = 900;
    const d = device(({ method }) => method === 'POST' ? refusal('insufficient') : { data: wallet({ balance }) });
    await d.signIn(1); balance = 50;
    const error = await d.economy.buy('shirt-preview', 850).catch(e => e);
    expect([economyText(error), balanceFor(d.wardrobe.open('jbam-1')), d.economy.failed]).toEqual(['Không đủ xu.', 50, false]);
    await d.economy.buy('shirt-preview', 850).catch(() => {});
    const [a, b] = d.sent('purchases').map(call => call.body.request);
    expect(a).not.toBe(b);
  });
  it('F04-04: sends an applied outfit at once, and an answer already on its way does not undo it', async () => {
    let outfit: unknown = null, late: Promise<void> | undefined;
    const d = device(async ({ method, body }) => {
      if (method === 'PUT') outfit = body.outfit;
      const data = wallet({ outfit: outfit as never });
      if (method === 'GET') await late;
      return { data };
    });
    await d.signIn(1);
    const hold = deferred<void>(); late = hold.promise;
    void d.economy.refresh(); await settle();
    const worn = new Set<string>();
    d.economy.subscribe(() => worn.add(d.wardrobe.open('jbam-1').equipped.racket));
    d.wardrobe.apply('jbam-1', night);
    hold.resolve(); await settle();
    expect([...worn]).toEqual(['racket-b']);
    expect(d.sent('outfit').map(call => call.body)).toEqual([{ outfit: night, guest: false }]);
    expect(outfit).toEqual(night); expect(d.wardrobe.open('jbam-1').equipped).toEqual(night);
  });
  it('F04-04: keeps an outfit chosen offline over a reload and sends it before asking', async () => {
    let online = true, outfit: unknown = null;
    const answer: Handler = ({ method, body }) => { if (!online) return new TypeError('offline'); if (method === 'PUT') outfit = body.outfit; return { data: wallet({ outfit: outfit as never }) }; };
    const d = device(answer);
    await d.signIn(1); online = false;
    d.wardrobe.apply('jbam-1', night); await settle();
    expect(d.economy.failed).toBe(true);
    online = true;
    const again = device(answer, d.storage);
    await settle();
    expect(outfit).toEqual(night); expect(again.wardrobe.open('jbam-1').equipped).toEqual(night);
    expect(again.sent('/economy')).toHaveLength(0);
  });
  it('F04-03: offers a guest’s outfit as a guest’s, never over one the member just chose', async () => {
    let online = false;
    const d = device(({ method, body }) => !online && method === 'PUT' ? new TypeError('offline') : { data: wallet({ outfit: body?.outfit ?? null }) });
    await d.signIn(1);
    await d.economy.wearGuest(night);
    d.wardrobe.apply('jbam-1', { ...night, shoes: 'shoes-b' }); await settle();
    await d.economy.wearGuest(night);
    online = true;
    await d.economy.refresh();
    const bodies = d.sent('outfit').map(call => call.body);
    expect(bodies[0]).toEqual({ outfit: night, guest: true });
    expect(bodies.at(-1)).toEqual({ outfit: { ...night, shoes: 'shoes-b' }, guest: false });
  });
  it('gives up an outfit Jbam cannot read and shows the one it has', async () => {
    const d = device(({ method }) => method === 'PUT' ? { status: 422 } : { data: wallet({ outfit: defaultOutfit() }) });
    await d.signIn(1);
    d.wardrobe.apply('jbam-1', night); await settle();
    expect(d.wardrobe.open('jbam-1').equipped).toEqual(defaultOutfit());
    await d.economy.refresh();
    expect([d.sent('outfit').length, d.economy.failed]).toEqual([1, false]);
  });
  it('drops an answer for the previous member and one older than the last shown', async () => {
    const slow = deferred<void>(), first = (call: Call) => call.token === jwt(1);
    const d = device(async call => { if (first(call)) await slow.promise; return { data: wallet({ balance: first(call) ? 1 : 2 }) }; });
    await d.signIn(1); await d.signIn(2);
    slow.resolve(); await settle();
    expect([d.economy.state!.balance, d.wardrobe.open('jbam-1').coins]).toEqual([2, null]);

    let hold: Promise<void> | undefined;
    const e = device(async ({ method }) => { if (method === 'GET') { const wait = hold; await wait; return { data: wallet({ balance: 100 }) }; } return { data: wallet({ balance: 110, mails: [] }) }; });
    await e.signIn(1);
    const late = deferred<void>(); hold = late.promise;
    const asked = e.economy.refresh(); await e.economy.claimMail(4);
    late.resolve(); await asked;
    expect(e.economy.state!.balance).toBe(110);
  });
  it('F05-02: follows Jbam’s clock when the device’s is moved seven days', async () => {
    const d = device(() => ({ data: wallet({ now: '2026-12-26T23:59:00.000Z' }) }));
    await d.signIn(1);
    vi.setSystemTime(NOW + 7 * 86_400_000); d.time.ms += 59_000;
    expect(new Date(d.economy.now).toISOString()).toBe('2026-12-26T23:59:59.000Z');
  });
  it('asks again when the player comes back, but not at every glance', async () => {
    const d = device(() => ({ data: wallet() })), look = async () => { d.events.dispatchEvent(new Event('focus')); await settle(); return d.sent('/economy').length; };
    await d.signIn(1);
    expect(await look()).toBe(1);
    d.time.ms += 60_000;
    expect(await look()).toBe(2);
  });
  it('F05-04: keeps the best reading of Jbam’s clock when a busy page takes an answer late, and never runs ahead of it', async () => {
    const zero = Date.parse('2026-12-26T08:59:40.000Z'), late: number[] = [1600, 50, 900];
    const d = device(() => { const now = new Date(zero + d.time.ms).toISOString(); d.time.ms += late.shift() ?? 0; return { data: wallet({ now }) }; });
    const behind = () => zero + d.time.ms - d.economy.now;
    await d.signIn(1); expect(behind()).toBe(1600);
    await d.economy.refresh(); expect(behind()).toBe(50);
    await d.economy.refresh(); expect(behind()).toBe(50);
    await d.signIn(2); expect(behind()).toBe(0);
  });
  it('counts only rewards that can be claimed now', async () => {
    const quest = { id: 'daily', wins: 1, goal: 1, coins: 30, resetsAt: '2026-12-24T00:00:00.000Z', claimed: false } as const, mail = { id: 1, title: 'a', body: 'b', coins: 5, sentAt: quest.resetsAt, claimed: false };
    const d = device(() => ({ data: wallet({ quests: [quest, { ...quest, id: 'weekly', goal: 3 }], mails: [mail, { ...mail, id: 2, claimed: true }, { ...mail, id: 3, coins: 0 }] }) }));
    await d.signIn(1);
    expect(d.economy.claimable).toEqual({ quests: 1, mails: 1 });
  });
});

it('F05-04: an event includes its opening moment and not its closing one', () => {
  const event = { opensAt: '2026-12-25T09:00:00.000Z', closesAt: '2026-12-25T10:00:00.000Z' };
  const at = (time: string) => eventPhase(event, Date.parse(`2026-12-25T${time}Z`));
  expect([at('08:59:59.999'), at('09:00:00'), at('09:59:59'), at('10:00:00')]).toEqual(['soon', 'open', 'open', 'over']);
});

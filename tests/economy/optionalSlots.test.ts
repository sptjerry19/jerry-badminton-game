import { expect, it, onTestFinished, vi } from 'vitest';
import { Economy } from '../../src/economy/Economy';
import { JbamClient } from '../../src/social/JbamClient';
import { JbamSession } from '../../src/social/JbamSession';
import { SessionVault, TOKEN_KEY, USER_KEY } from '../../src/social/SessionVault';
import { defaultOutfit, type Outfit } from '../../src/wardrobe/WardrobeCatalog';
import { optionalSlot, outfitSlots, WardrobeStore } from '../../src/wardrobe/WardrobeStore';
import { fakeFetch, jwt, member, MemoryStorage, NOW, settle } from '../social/fakes';

// A slot of its own, so the test does not depend on which accessories the shop has.
vi.mock('../../src/wardrobe/WardrobeCatalog', async original => {
  const real = await original<typeof import('../../src/wardrobe/WardrobeCatalog')>();
  const wardrobeItems = [...real.wardrobeItems, { id: 'cap-a', slot: 'cap', name: 'Mũ', description: '', swatch: '#fff', owned: false, price: 100 }];
  const repairOutfit = (value: { cap?: string } | null, purchased: readonly string[] = []) => {
    const { outfit, repaired } = real.repairOutfit(value, purchased);
    return { outfit: value?.cap && purchased.includes(value.cap) ? { ...outfit, cap: value.cap } : outfit, repaired };
  };
  return { ...real, wardrobeItems, repairOutfit, wardrobeItem: (slot: string, id: unknown) => wardrobeItems.find(item => item.slot === slot && item.id === id) };
});

it('F05-01: accessories go to Jbam and reach another device, and taking one off sends no key for it', async () => {
  vi.useFakeTimers({ now: NOW }); onTestFinished(() => { vi.useRealTimers(); });
  const sent: unknown[] = [];
  let outfit: Outfit | null = null;
  const device = async () => {
    const storage = new MemoryStorage(), vault = new SessionVault(() => storage), events = new EventTarget();
    storage.setItem(USER_KEY, JSON.stringify(member(1))); storage.setItem(TOKEN_KEY, jwt(1));
    const { fetch } = fakeFetch(({ method, path, body }) => {
      if (path === '/api/me') return { data: member(1) };
      if (method === 'PUT') { sent.push(body.outfit); outfit = body.outfit; }
      return { data: { now: new Date(NOW).toISOString(), balance: 0, xp: 0, level: 1, items: ['cap-a'], outfit, catalogue: { version: 1, prices: {} }, quests: [], mails: [], events: [] } };
    });
    const client = new JbamClient({ fetch, vault }), session = new JbamSession({ client, vault, events });
    const wardrobe: WardrobeStore = new WardrobeStore(() => storage, () => void economy.wear()), economy = new Economy({ client, session, wardrobe, storage: () => storage, events });
    await session.start(); await settle(); session.dispose();
    return wardrobe;
  };
  const capped = { ...defaultOutfit(), cap: 'cap-a' } as Outfit, first = await device();
  first.apply('jbam-1', capped); await settle();
  expect(sent).toEqual([capped]);
  expect((await device()).open('jbam-1').equipped).toEqual(capped);
  first.apply('jbam-1', defaultOutfit()); await settle();
  expect(sent[1]).toEqual(defaultOutfit()); expect(sent[1]).not.toHaveProperty('cap');
  expect((await device()).open('jbam-1').equipped).toEqual(defaultOutfit());
});

it('F05-01: an accessory slot may stay empty, but not hold an item that is not owned', () => {
  const saved = new Map<string, string>(), store = new WardrobeStore(() => ({ getItem: key => saved.get(key) ?? null, setItem: (key, value) => { saved.set(key, value); } }));
  const capped = { ...defaultOutfit(), cap: 'cap-a' } as Outfit, { shirt: _, ...bare } = defaultOutfit();
  expect(outfitSlots.filter(optionalSlot)).toContain('cap');
  expect(store.apply('me', defaultOutfit()).equipped).toEqual(defaultOutfit());
  expect(() => store.apply('me', capped)).toThrow();
  store.buy('me', 'cap-a');
  expect(store.apply('me', capped).equipped).toEqual(capped);
  expect(() => store.apply('me', bare as Outfit)).toThrow();
});

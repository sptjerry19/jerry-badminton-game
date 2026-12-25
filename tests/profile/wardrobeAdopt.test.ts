import { expect, it, vi } from 'vitest';
import { balanceFor, WardrobeStore } from '../../src/wardrobe/WardrobeStore';
import { defaultOutfit } from '../../src/wardrobe/WardrobeCatalog';

function fixture() {
  const records = new Map<string, string>(), saved = vi.fn();
  const create = () => new WardrobeStore(() => ({ getItem: key => records.get(key) ?? null, setItem: (key, value) => { records.set(key, value); } }), saved);
  return { store: create(), create, saved };
}
const yellow = { ...defaultOutfit(), shirt: 'shirt-preview' };

it('adopts items, outfit and coins from the account, and keeps presets', () => {
  const { store, create, saved } = fixture();
  store.savePreset('jbam-1', 'Hè');
  store.adopt('jbam-1', ['shirt-preview', 'racket-c', 'shoes-c', 'racket-d', 'unknown', 'shirt-a'], yellow, 0);
  expect(saved).not.toHaveBeenCalled();
  const loaded = create().open('jbam-1');
  expect([...loaded.purchased].sort()).toEqual(['racket-c', 'racket-d', 'shirt-preview', 'shoes-c']);
  expect(loaded.equipped).toEqual(yellow);
  expect(loaded.presets.map(preset => preset.label)).toContain('Hè');
  expect(balanceFor(loaded)).toBe(0);
  expect(create().open('default').purchased).toEqual([]);
});
it('leaves a member’s coins to Jbam: unknown before its answer, never spent here', () => {
  const { store, saved } = fixture();
  expect(balanceFor(store.open('jbam-1'))).toBeNull();
  store.adopt('jbam-1', [], null, 5000);
  expect(balanceFor(store.open('jbam-1'))).toBe(5000);
  expect(() => store.buy('jbam-1', 'pants-c')).toThrow();
  expect(saved).not.toHaveBeenCalled();
});
it('keeps the outfit when none is given, except items no longer owned', () => {
  const { store } = fixture(), night = { ...defaultOutfit(), racket: 'racket-b' };
  store.apply('jbam-1', night);
  expect(store.adopt('jbam-1', ['shirt-preview'], null, 0).equipped).toEqual(night);
  store.apply('jbam-1', yellow);
  expect(store.adopt('jbam-1', [], null, 0).equipped).toEqual(defaultOutfit());
});
it('reports purchases and outfit changes made on this device', () => {
  const { store, saved } = fixture();
  store.buy('default', 'shirt-preview');
  store.apply('default', yellow);
  store.restore('jbam-1', 'starter-a');
  expect(saved.mock.calls).toEqual([['default'], ['default'], ['jbam-1']]);
});

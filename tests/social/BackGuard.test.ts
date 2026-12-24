import { expect, it } from 'vitest';
import { BackGuard } from '../../src/ui/BackGuard';

/** History of one tab; going back is announced later, as in a browser. */
function tab() {
  const events = new EventTarget(), entries: unknown[] = [null];
  let at = 0, open = false;
  const closed: number[] = [], later: (() => void)[] = [];
  const history = { state: null, pushState: (state: unknown) => { entries.splice(++at, Infinity, state); }, back: () => { later.push(() => { at--; events.dispatchEvent(new Event('popstate')); }); } };
  const guard = new BackGuard(() => open, () => { open = false; closed.push(at); guard.update(); }, history, events);
  const settle = async () => { await Promise.resolve(); while (later.length) { later.shift()!(); await Promise.resolve(); } };
  return { set: async (value: boolean) => { open = value; guard.update(); await settle(); }, flip: () => { open = !open; guard.update(); }, back: async () => { history.back(); await settle(); }, settle, closed, get at() { return at; }, get open() { return open; } };
}
it('spends the back gesture on closing the drawer', async () => {
  const page = tab();
  await page.set(true);
  expect(page.at).toBe(1);
  await page.back();
  expect([page.open, page.at, page.closed]).toEqual([false, 0, [0]]);
});
it('leaves no entry behind when the drawer is closed another way', async () => {
  const page = tab();
  await page.set(true); await page.set(false);
  expect([page.at, page.closed]).toEqual([0, []]);
  await page.set(true);
  expect(page.at).toBe(1);
});
it('keeps one entry when one drawer replaces another', async () => {
  const page = tab();
  await page.set(true);
  page.flip(); page.flip(); await page.settle();
  expect(page.at).toBe(1);
  page.flip(); await Promise.resolve(); page.flip(); await page.settle();
  expect([page.at, page.open, page.closed]).toEqual([1, true, []]);
});

import { expect, it } from 'vitest';
import { WardrobeStore } from '../../src/wardrobe/WardrobeStore';
import { defaultOutfit } from '../../src/wardrobe/WardrobeCatalog';
import { localProgress } from '../../src/social/localProgress';
import { progress } from '../../src/social/mergeProgress';
import { GuestProfileStore } from '../../src/profile/GuestProfileStore';

it('đồng bộ tiến trình không ghi vào kho đồ trên máy: xu, đồ và bộ đang mặc thuộc máy chủ trận', () => {
  const records = new Map<string, string>();
  const storage = () => ({ getItem: (key: string) => records.get(key) ?? null, setItem: (key: string, value: string) => { records.set(key, value); }, key: () => null, length: 0 });
  const wardrobe = new WardrobeStore(storage), local = localProgress(new GuestProfileStore(storage), wardrobe);
  wardrobe.buy('jbam-1', 'shirt-preview');
  const before = records.get('badminton.wardrobe.jbam-1');
  local.write('jbam-1', progress({ academy: { 1: 3 }, purchased: ['racket-d'], equipped: { ...defaultOutfit(), racket: 'racket-d' }, outfitAt: 9 }));
  expect(records.get('badminton.wardrobe.jbam-1')).toBe(before);
  expect(local.read('jbam-1').academy).toEqual({ 1: 3 });
});

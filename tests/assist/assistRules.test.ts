import { expect, it } from 'vitest';
import { assistAllowed } from '../../src/assist/assistRules';

const match = { setting: true, doubles: false, ranked: false, lesson: false };
it.each([
  ['trận đơn với bot, tập tự do, phòng bạn bè', match, true],
  ['tắt setting', { ...match, setting: false }, false],
  ['đấu xếp hạng', { ...match, ranked: true }, false],
  ['đánh đôi', { ...match, doubles: true }, false],
  ['bài học', { ...match, lesson: true }, false],
])('C09-03 · %s', (_name, m, allowed) => { expect(assistAllowed(m)).toBe(allowed); });

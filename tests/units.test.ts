import { expect, it } from 'vitest';
import { UNITS } from '../src/glyphs/glyphs';

it('Buchstaben sind Paare aus groß und klein', () => {
  const s = UNITS.map((u) => u.map((g) => g.char).join(''));
  expect(s.slice(0, 10)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
  expect(s).toContain('Aa');
  expect(s).toContain('Ää');
  expect(s).toContain('ß');
  expect(s.length).toBe(10 + 30);
});

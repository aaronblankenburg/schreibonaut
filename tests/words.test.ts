import { expect, it } from 'vitest';
import { availableWords } from '../src/content/words';
import { WORDS } from '../src/content/words';
import { GLYPH_MAP } from '../src/glyphs/glyphs';

it('Stand laut Elternbrief: nur Wörter aus L U M A E S N O T', () => {
  const words = availableWords().map((x) => x.w.word);
  expect(words).toContain('Nase');
  expect(words).toContain('Tomate');
  expect(words).not.toContain('Maus'); // Au kommt erst nach F
  expect(words).not.toContain('Rose');
  for (const w of words) expect([...w.toLowerCase()].every((c) => 'lumaesnot'.includes(c)), w).toBe(true);
  expect(words.length).toBeGreaterThanOrEqual(10);
});

it('alle Wörter bestehen aus vorhandenen Zeichen', () => {
  for (const w of WORDS) for (const c of w.word) expect(GLYPH_MAP.has(c) || GLYPH_MAP.has(c.toUpperCase()), w.word).toBe(true);
});

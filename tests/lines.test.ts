import { describe, expect, it } from 'vitest';
import { lineFit, lineSpan } from '../src/engine/recognize';
import { GLYPH_MAP } from '../src/glyphs/glyphs';
import type { Pt } from '../src/glyphs/types';

const G = (c: string) => GLYPH_MAP.get(c)!;
const shift = (ss: Pt[][], dy: number, k = 1, cy = 0) => ss.map((s) => s.map((p) => ({ x: p.x, y: cy + (p.y - cy) * k + dy })));

describe('lineFit', () => {
  it('Vorlage selbst und leicht verwackelt sitzt auf den Linien', () => {
    for (const c of ['A', 'a', 'g', 'i', 'Ü', 't', '3', 'ß']) {
      expect(lineFit(G(c).strokes, G(c)).ok, c).toBe(true);
      expect(lineFit(shift(G(c).strokes, 4), G(c)).ok, c).toBe(true);
    }
  });
  it('zu tief, zu klein oder zu groß gibt keinen Linien-Stern', () => {
    expect(lineFit(shift(G('A').strokes, 15), G('A')).ok).toBe(false);
    expect(lineFit(shift(G('A').strokes, 0, 0.6, 60), G('A')).ok).toBe(false); // nur halbe Höhe
    expect(lineFit(shift(G('a').strokes, 0, 2, 60), G('a')).ok).toBe(false); // bis zum Dach
    expect(lineFit(shift(G('g').strokes, 0, 0.5, 30), G('g')).ok).toBe(false); // Keller vergessen
  });
  it('fehlende Pünktchen ändern die Linienprüfung nicht', () => {
    const body = G('i').strokes.filter((s) => s.length > 1);
    expect(lineFit(body, G('i')).ok).toBe(true);
  });
  it('Linien-Tipps', () => {
    expect(lineSpan(G('A'))).toBe('vom Dach bis zur Grundlinie');
    expect(lineSpan(G('a'))).toBe('von der Mittellinie bis zur Grundlinie');
    expect(lineSpan(G('g'))).toBe('von der Mittellinie bis in den Keller');
    expect(lineSpan(G('Ä'))).toBe('vom Dach bis zur Grundlinie');
    expect(lineSpan(G('t'))).toBeNull();
  });
});

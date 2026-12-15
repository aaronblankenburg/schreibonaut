import { describe, expect, it } from 'vitest';
import { A, L, S } from '../src/glyphs/build';
import { GLYPH_MAP } from '../src/glyphs/glyphs';
import type { Stroke } from '../src/glyphs/types';
import { analyze } from '../src/engine/recognize';

const G = (c: string) => GLYPH_MAP.get(c)!;
const widen = (st: Stroke[], f: number) => st.map((s) => s.map((p) => ({ x: p.x * f, y: p.y })));
const shift = (s: Stroke, dx: number, dy: number) => s.map((p) => ({ x: p.x + dx, y: p.y + dy }));
const recognised = (st: Stroke[], c: string) => ['ok', 'order', 'direction'].includes(analyze(st, G(c)).kind);

describe('Erkennung ist nicht pingelig', () => {
  it('schmal oder breit geschrieben ist richtig', () => {
    for (const c of ['N', 'a', 'M', 'R', 'e', '5']) for (const f of [0.65, 0.8, 1.25]) {
      expect(analyze(widen(G(c).strokes, f), G(c)).kind, `${c} × ${f}`).toBe('ok');
    }
  });

  it('N in einem Zug und mit kurzer Schräge', () => {
    expect(recognised(widen([L(3, 60, 3, 0, 27, 60, 27, 0)], 1.4), 'N')).toBe(true);
    expect(recognised(widen([L(3, 60, 3, 0), L(6, 4, 24, 56), L(27, 60, 27, 0)], 1.4), 'N')).toBe(true);
  });

  it('a mit etwas zu langem Stock oder kleiner Lücke', () => {
    const [belly, stick] = G('a').strokes;
    const x = stick[0].x;
    expect(analyze([belly, L(x, 25, x, 60)], G('a')).kind).toBe('ok');
    expect(analyze([belly, L(x + 3, 30, x + 3, 60)], G('a')).kind).toBe('ok');
  });

  it('nachgefahrene Linien: erkannt, höchstens Abzug für die Reihenfolge', () => {
    const n = G('N').strokes;
    expect(recognised([L(3, 0, 3, 60), ...n.map((s) => shift(s, 2, 0))], 'N')).toBe(true);
    expect(recognised([...n, ...n.map((s) => shift(s, 2, 1))], 'N')).toBe(true);
    const e = G('E').strokes;
    expect(recognised([...e, shift(e[2], 0, 2)], 'E')).toBe(true);
    const a = G('a').strokes;
    expect(recognised([a[0], a[1], shift([...a[1]].reverse(), 1.5, 0)], 'a')).toBe(true);
  });

  it('zu zittrig oder Striche zu weit auseinander: nicht erkannt', () => {
    // Wellenlinie mit Ausschlag von einem Fünftel der Höhe – das ist kein N mehr.
    const shaky = G('N').strokes.map((st, k) => st.map((p, i) => ({ x: p.x + Math.sin(k + i * 0.35) * 12, y: p.y + Math.cos(k * 2 + i * 0.3) * 12 })));
    expect(recognised(shaky, 'N')).toBe(false);
    // Leichtes Zittern bleibt erlaubt.
    const slight = G('N').strokes.map((st, k) => st.map((p, i) => ({ x: p.x + Math.sin(k + i * 0.35) * 1.5, y: p.y + Math.cos(k * 2 + i * 0.3) * 1.5 })));
    expect(analyze(slight, G('N')).kind).toBe('ok');
    // Bauch und Stock des a ein Drittel der Höhe auseinander.
    const [belly, stick] = G('a').strokes;
    expect(recognised([belly, shift(stick, 10, 6)], 'a')).toBe(false);
    // Balken des E weit vom Stock weggerutscht.
    const e = G('E').strokes;
    expect(recognised([e[0], shift(e[1], 22, -8), shift(e[2], 20, 6), shift(e[3], 24, 10)], 'E')).toBe(false);
  });

  it('bleibt streng, wo es darauf ankommt: anderes Zeichen und Spiegelbild', () => {
    expect(recognised(G('8').strokes, '0')).toBe(false);
    expect(recognised(G('d').strokes, 'a')).toBe(false);
    expect(recognised(G('M').strokes, 'N')).toBe(false);
    // Verwechselbares bleibt verwechselt: O ist kein Q, ü kein ä, und ein Umlaut ist nicht der Grundbuchstabe.
    expect(recognised(G('O').strokes, 'Q')).toBe(false);
    expect(recognised(G('o').strokes, 'Q')).toBe(false);
    expect(recognised(G('ü').strokes, 'ä')).toBe(false);
    for (const [umlaut, plain] of [['Ä', 'A'], ['Ö', 'O'], ['Ü', 'U'], ['ä', 'a'], ['ö', 'o'], ['ü', 'u']]) {
      expect(recognised(G(umlaut).strokes, plain), `${umlaut} statt ${plain}`).toBe(false);
    }
    const mirrored = G('N').strokes.map((s) => s.map((p) => ({ x: -p.x, y: p.y })));
    expect(analyze(mirrored, G('N')).kind).toBe('mirrored');
    expect(analyze([...mirrored, ...mirrored.map((s) => shift(s, 2, 1))], G('N')).kind).not.toBe('ok');
  });
});

it('das kleine u gilt auch ohne den Stock rechts', () => {
  const cup = [S(L(3, 30, 3, 48), A(14, 48, 11, 12, 180, 360), L(25, 48, 25, 30))];
  expect(analyze(cup, GLYPH_MAP.get('u')!).kind).toBe('ok');
  expect(analyze([...cup, [{ x: 8, y: 20 }], [{ x: 20, y: 20 }]], GLYPH_MAP.get('ü')!).kind).toBe('ok');
  expect(analyze(cup, GLYPH_MAP.get('ü')!).kind).toBe('dots');
  expect(analyze(GLYPH_MAP.get('v')!.strokes, GLYPH_MAP.get('u')!).kind).not.toBe('ok');
  expect(analyze(GLYPH_MAP.get('n')!.strokes, GLYPH_MAP.get('u')!).kind).not.toBe('ok');
});

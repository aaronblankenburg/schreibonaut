import { describe, expect, it } from 'vitest';
import { GLYPH_MAP, GLYPHS } from '../src/glyphs/glyphs';
import type { Pt, Stroke } from '../src/glyphs/types';
import { analyze } from '../src/engine/recognize';
import { Tracer } from '../src/engine/tracer';

const G = (c: string) => GLYPH_MAP.get(c)!;

/** Einen Zug mit aufgesetztem Finger (beliebig viele Abschnitte) nachspielen. */
function swipe(t: Tracer, pts: Pt[]): string[] {
  const evs = [t.begin(pts[0])];
  for (const p of pts.slice(1)) { const e = t.move(p); if (e !== 'moving' && e !== 'ignored') evs.push(e); }
  evs.push(t.end());
  return evs;
}

describe('Strichfolgen laut Recherche', () => {
  it('A: von links unten hoch, nicht von der Spitze runter', () => {
    const t = new Tracer(G('A'));
    expect(t.begin({ x: 15, y: 0 })).toBe('wrongStart');
    expect(t.begin({ x: 2, y: 60 })).toBe('started');
  });

  it('A: hoch und runter ohne Absetzen geht', () => {
    const a = G('A');
    const t = new Tracer(a);
    swipe(t, [...a.strokes[0], ...a.strokes[1]]);
    expect(t.current).toBe(2);
    swipe(t, a.strokes[2]);
    expect(t.done).toBe(true);
  });

  it('A: frei geschrieben mit zwei Abstrichen von der Spitze → Hinweis auf Richtung', () => {
    const a = G('A');
    const old = [[...a.strokes[0]].reverse(), a.strokes[1], a.strokes[2]];
    expect(analyze(old, a).kind).toBe('direction');
  });

  it('M und N: beide Schreibweisen beim Nachspuren', () => {
    for (const c of ['M', 'N']) {
      const g = G(c);
      for (const variant of [g.strokes, ...(g.alts ?? [])]) {
        const t = new Tracer(g);
        for (const s of variant) swipe(t, s);
        expect(t.done, c).toBe(true);
        expect(t.slips, c).toBe(0);
      }
    }
  });

  it('T: Dach zuerst und Stock zuerst sind beide richtig', () => {
    const g = G('T');
    expect(analyze(g.strokes, g).kind).toBe('ok');
    expect(analyze(g.alts![0], g).kind).toBe('ok');
  });

  it('h mit Rücklauf am Stock in einem Zug', () => {
    const h = G('h');
    const oneStroke: Stroke = [...h.alts![0][0], ...h.alts![0][1]];
    // Nachspuren ohne Absetzen
    const t = new Tracer(h);
    swipe(t, oneStroke);
    expect(t.done).toBe(true);
    // Frei schreiben
    expect(analyze([oneStroke], h).kind).toBe('ok');
  });

  it('X: zweiter Strich von links unten nach rechts oben', () => {
    const x = G('X');
    expect(x.strokes[1][0]).toEqual({ x: 3, y: 60 });
    expect(analyze(x.strokes, x).kind).toBe('ok');
  });

  it('alle Schreibweisen aller Zeichen gelten als richtig und sind nachspurbar', () => {
    for (const g of GLYPHS) for (const v of [g.strokes, ...(g.alts ?? [])]) {
      expect(analyze(v, g).kind, g.char).toBe('ok');
      const t = new Tracer(g);
      for (const s of v) swipe(t, s);
      expect(t.done, g.char).toBe(true);
    }
  }, 60000);
});

import { describe, expect, it } from 'vitest';
import { GLYPHS, GLYPH_MAP } from '../src/glyphs/glyphs';
import type { Stroke } from '../src/glyphs/types';
import { analyze, isSymmetric } from '../src/engine/recognize';

/** Deterministischer Zufall. */
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}

/** Simuliert Kinderschrift: Größe, Schräglage, Verzerrung und Zittern. */
function wobble(strokes: Stroke[], seed: number, amount = 1): Stroke[] {
  const r = rng(seed);
  const sx = 1 + (r() - 0.5) * 0.3 * amount, sy = 1 + (r() - 0.5) * 0.3 * amount;
  const shear = (r() - 0.5) * 0.25 * amount;
  const ph = r() * 6, fq = 0.05 + r() * 0.05, amp = 1.8 * amount;
  return strokes.map((s) => {
    // Kinder setzen die Striche nicht exakt an: jeder Strich leicht verschoben
    const ox = (r() - 0.5) * 3 * amount, oy = (r() - 0.5) * 3 * amount;
    return s.map((p, i) => ({
      x: 200 + (p.x * sx + p.y * shear) * 3 + ox + Math.sin(ph + i * fq * 3) * amp + (r() - 0.5) * amount,
      y: 100 + p.y * sy * 3 + oy + Math.cos(ph + i * fq * 2) * amp + (r() - 0.5) * amount,
    }));
  });
}
const mirror = (st: Stroke[]) => st.map((s) => s.map((p) => ({ x: -p.x, y: p.y })));

const asym = GLYPHS.filter((g) => !isSymmetric(g));

describe('Erkennung', () => {
  it('erkennt sauber geschriebene Zeichen als richtig', () => {
    for (const g of GLYPHS) expect(analyze(g.strokes, g).kind, g.char).toBe('ok');
  }, 60000);

  it('erkennt wacklige, richtige Zeichen nicht als gespiegelt', () => {
    const fails: string[] = [];
    for (const g of GLYPHS) for (let k = 0; k < 8; k++) {
      const v = analyze(wobble(g.strokes, k * 31 + g.char.charCodeAt(0)), g);
      if (v.kind === 'mirrored' || v.kind === 'upsideDown') fails.push(`${g.char}#${k}`);
    }
    expect(fails).toEqual([]);
  }, 120000);

  it('meistens werden wacklige, richtige Zeichen ganz akzeptiert', () => {
    let ok = 0, n = 0;
    const bad: string[] = [];
    for (const g of GLYPHS) for (let k = 0; k < 8; k++) {
      const v = analyze(wobble(g.strokes, k * 17 + g.char.charCodeAt(0)), g);
      n++;
      if (v.kind === 'ok') ok++; else bad.push(`${g.char}:${v.kind}`);
    }
    if (process.env.DUMP) console.log(bad.join(' '));
    expect(ok / n).toBeGreaterThan(0.9);
  }, 120000);

  it('erkennt gespiegelte Zeichen', () => {
    const miss: string[] = [];
    for (const g of asym) for (let k = 0; k < 6; k++) {
      const v = analyze(wobble(mirror(g.strokes), k * 7 + g.char.charCodeAt(0)), g);
      if (v.kind !== 'mirrored') miss.push(`${g.char}:${v.kind}`);
    }
    if (process.env.DUMP) console.log('symmetrisch:', GLYPHS.filter(isSymmetric).map((g) => g.char).join(''), '\nverpasst:', miss.join(' '));
    expect(miss.length / (asym.length * 6)).toBeLessThan(0.1);
  }, 120000);

  it('b und d, p und q werden als Spiegel erkannt', () => {
    const b = GLYPH_MAP.get('b')!, d = GLYPH_MAP.get('d')!, p = GLYPH_MAP.get('p')!, q = GLYPH_MAP.get('q')!;
    expect(analyze(wobble(d.strokes, 1), b).kind).toBe('mirrored');
    expect(analyze(wobble(b.strokes, 2), d).kind).toBe('mirrored');
    expect(analyze(wobble(q.strokes, 3), p).kind).toBe('mirrored');
    expect(analyze(wobble(p.strokes, 4), q).kind).toBe('mirrored');
  });

  it('erkennt falsche Schreibrichtung', () => {
    const o = GLYPH_MAP.get('O')!;
    const rev = o.strokes.map((s) => [...s].reverse());
    // Ein O rückwärts geschrieben ist an derselben Stelle – nur die Richtung ist falsch.
    expect(analyze(rev, o).kind).toBe('direction');
    const seven = GLYPH_MAP.get('7')!;
    expect(analyze(seven.strokes.map((s) => [...s].reverse()), seven).kind).toBe('direction');
  });

  it('erkennt falsche Strichreihenfolge bei b (erst Bauch, dann Stock)', () => {
    const b = GLYPH_MAP.get('b')!;
    expect(analyze([b.strokes[1], b.strokes[0]], b).kind).toBe('order');
    const e = GLYPH_MAP.get('E')!;
    expect(analyze([e.strokes[1], e.strokes[2], e.strokes[3], e.strokes[0]], e).kind).toBe('order');
  });
});

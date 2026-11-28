import { describe, expect, it } from 'vitest';
import { byGroup, GLYPH_MAP } from '../src/glyphs/glyphs';
import type { Stroke } from '../src/glyphs/types';
import { analyze, classify, heightRatio, likelyOther } from '../src/engine/recognize';

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
function wobble(strokes: Stroke[], seed: number): Stroke[] {
  const r = rng(seed);
  const sx = 1 + (r() - 0.5) * 0.3, sy = 1 + (r() - 0.5) * 0.3, shear = (r() - 0.5) * 0.25;
  return strokes.map((s) => s.map((p, i) => ({ x: p.x * sx + p.y * shear + Math.sin(i * 0.3) * 0.6, y: p.y * sy + Math.cos(i * 0.2) * 0.6 })));
}

describe('Zeichen erkennen', () => {
  it('Ziffern werden meistens richtig erkannt', () => {
    const digits = byGroup('ziffern');
    let ok = 0, n = 0;
    for (const d of digits) for (let k = 0; k < 6; k++) {
      n++;
      if (classify(wobble(d.strokes, k * 13 + d.char.charCodeAt(0)), digits)[0].glyph === d) ok++;
    }
    expect(ok / n).toBeGreaterThan(0.9);
  }, 30000);

  it('eine 5 statt einer 6 wird als 5 erkannt', () => {
    const digits = byGroup('ziffern');
    const five = GLYPH_MAP.get('5')!, six = GLYPH_MAP.get('6')!;
    expect(likelyOther(classify(wobble(five.strokes, 3), digits), six)).toBe(five);
  });

  it('richtig geschriebene Zeichen gelten nie als „anderes Zeichen“', () => {
    const letters = byGroup('buchstaben');
    for (const g of letters) for (let k = 0; k < 2; k++) {
      expect(likelyOther(classify(wobble(g.strokes, k * 7 + g.char.charCodeAt(0)), letters), g), g.char).toBeNull();
    }
  }, 60000);

  it('Höhe unterscheidet O und o', () => {
    const O = GLYPH_MAP.get('O')!, o = GLYPH_MAP.get('o')!;
    expect(heightRatio(o.strokes, O)).toBeLessThan(0.6);
    expect(heightRatio(O.strokes, O)).toBeCloseTo(1);
  });
});

describe('falsche Zeichen werden abgelehnt', () => {
  it('keine Ziffer wird als andere Ziffer angenommen', () => {
    const d = byGroup('ziffern');
    const accepted: string[] = [];
    for (const exp of d) for (const w of d) {
      if (w === exp) continue;
      const k = analyze(wobble(w.strokes, w.char.charCodeAt(0) + exp.char.charCodeAt(0)), exp).kind;
      if (k === 'ok' || k === 'order' || k === 'direction') accepted.push(`${w.char} als ${exp.char}`);
    }
    expect(accepted).toEqual([]);
  }, 60000);

  it('Buchstaben werden (fast) nie als anderer Buchstabe angenommen', async () => {
    const L = byGroup('buchstaben');
    let n = 0, bad = 0; const ex: string[] = [];
    for (const exp of L) for (const [j, w] of L.entries()) {
      if (w === exp || w.char.toLowerCase() === exp.char.toLowerCase()) continue;
      // Jede zweite Kombination (versetzt) reicht; zwischendurch dem Test-Runner Zeit lassen.
      if ((j + L.indexOf(exp)) % 2) continue;
      if (++n % 25 === 0) await new Promise((r) => setTimeout(r, 0));
      const k = analyze(w.strokes, exp).kind;
      if (k === 'ok' || k === 'order' || k === 'direction') { bad++; ex.push(`${w.char}→${exp.char}`); }
    }
    if (process.env.DUMP) console.log(ex.join(' '));
    expect(bad / n).toBeLessThan(0.01);
  }, 120000);
});

describe('Pünktchen', () => {
  it('i ohne Punkt und ü ohne Pünktchen: Hinweis statt richtig', () => {
    const i = GLYPH_MAP.get('i')!, ue = GLYPH_MAP.get('ü')!;
    expect(analyze([i.strokes[0]], i).kind).toBe('dots');
    expect(analyze(ue.strokes.filter((s) => s.length > 1), ue).kind).toBe('dots');
    expect(analyze(ue.strokes, ue).kind).toBe('ok');
  });
  it('U wird nicht für Ü gehalten', () => {
    const U = GLYPH_MAP.get('U')!;
    expect(likelyOther(classify(U.strokes, byGroup('buchstaben')), U)).toBeNull();
  });
});

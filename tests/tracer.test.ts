import { describe, expect, it } from 'vitest';
import { GLYPH_MAP, GLYPHS } from '../src/glyphs/glyphs';
import { Tracer } from '../src/engine/tracer';

function play(t: Tracer, pts: { x: number; y: number }[]) {
  const evs = [t.begin(pts[0])];
  for (const p of pts.slice(1)) { const e = t.move(p); if (e !== 'moving') { evs.push(e); return evs; } }
  evs.push(t.end());
  return evs;
}

describe('Nachspuren', () => {
  it('alle Zeichen lassen sich exakt nachspuren', () => {
    for (const g of GLYPHS) {
      const t = new Tracer(g);
      for (const s of g.strokes) play(t, s);
      expect(t.done, g.char).toBe(true);
      expect(t.slips, g.char).toBe(0);
    }
  });

  it('leicht zittrig geht auch', () => {
    const g = GLYPH_MAP.get('3')!;
    const t = new Tracer(g);
    play(t, g.strokes[0].map((p, i) => ({ x: p.x + Math.sin(i) * 3, y: p.y + Math.cos(i * 1.3) * 3 })));
    expect(t.done).toBe(true);
  });

  it('falscher Startpunkt wird abgelehnt', () => {
    const g = GLYPH_MAP.get('7')!;
    const t = new Tracer(g);
    expect(t.begin({ x: 11, y: 60 })).toBe('wrongStart');
  });

  it('falsche Richtung beim O wird erkannt', () => {
    const g = GLYPH_MAP.get('O')!;
    const t = new Tracer(g);
    const rev = [g.strokes[0][0], ...[...g.strokes[0]].reverse()];
    expect(play(t, rev)).toContain('wrongDirection');
  });

  it('b: Bauch zuerst geht nicht', () => {
    const g = GLYPH_MAP.get('b')!;
    const t = new Tracer(g);
    expect(t.begin(g.strokes[1][0])).toBe('wrongStart');
  });

  it('zu früh losgelassen', () => {
    const g = GLYPH_MAP.get('L')!;
    const t = new Tracer(g);
    expect(play(t, g.strokes[0].slice(0, 20))).toContain('tooShort');
  });
});

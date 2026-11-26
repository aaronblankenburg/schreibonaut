// Erzeugt eine Übersicht aller Zeichen (SVG) zum Prüfen gegen die Fibel: PREVIEW=pfad npm test
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { GLYPHS } from '../src/glyphs/glyphs';
import { isSymmetric } from '../src/engine/recognize';

it('preview', () => {
  const out = process.env.PREVIEW;
  if (!out) return;
  const cols = 10, cw = 60, ch = 120;
  const colors = ['#e63946', '#2a9d8f', '#457b9d', '#f4a261', '#8338ec'];
  let svg = '';
  GLYPHS.forEach((gl, k) => {
    const ox = (k % cols) * cw + 10, oy = Math.floor(k / cols) * ch + 20;
    svg += `<g transform="translate(${ox} ${oy})">`;
    for (const y of [0, 30, 60, 90]) svg += `<line x1="-5" x2="${cw - 10}" y1="${y}" y2="${y}" stroke="#ccc" stroke-width="0.5"/>`;
    gl.strokes.forEach((s, i) => {
      const c = colors[i % colors.length];
      if (s.length === 1) { svg += `<circle cx="${s[0].x}" cy="${s[0].y}" r="2" fill="${c}"/>`; return; }
      svg += `<polyline points="${s.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2"/>`;
      svg += `<circle cx="${s[0].x}" cy="${s[0].y}" r="2.5" fill="#0a0"/><text x="${s[0].x + 2}" y="${s[0].y - 2}" font-size="7">${i + 1}</text>`;
      const e = s[s.length - 1], f = s[s.length - 3] ?? s[0];
      const a = Math.atan2(e.y - f.y, e.x - f.x);
      svg += `<polygon points="${e.x},${e.y} ${e.x - 5 * Math.cos(a - 0.5)},${e.y - 5 * Math.sin(a - 0.5)} ${e.x - 5 * Math.cos(a + 0.5)},${e.y - 5 * Math.sin(a + 0.5)}" fill="${c}"/>`;
    });
    svg += `<text x="0" y="105" font-size="9">${gl.char}${isSymmetric(gl) ? ' (sym)' : ''}</text></g>`;
  });
  const H = Math.ceil(GLYPHS.length / cols) * ch + 20;
  writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cw + 20}" height="${H}" viewBox="0 0 ${cols * cw + 20} ${H}"><rect width="100%" height="100%" fill="#fff"/>${svg}</svg>`);
});

import type { Pt, Stroke } from './types';

/*
 * Koordinatensystem (Lineatur-Einheiten):
 *   y = 0   oberste Linie (Dach)
 *   y = 30  Mittellinie
 *   y = 60  Grundlinie
 *   y = 90  unterste Linie (Keller)
 * Großbuchstaben und Ziffern: 0–60, kleine Buchstaben: 30–60 (+ Ober-/Unterlängen).
 * x wächst nach rechts. Winkel bei arc(): 0° = rechts (3 Uhr), 90° = oben (12 Uhr),
 * steigende Winkel = gegen den Uhrzeigersinn, fallende = im Uhrzeigersinn.
 */

export const TOP = 0, MID = 30, BASE = 60, BOTTOM = 90;

const STEP = 1.5; // Abtastung in Einheiten

/** Gerade Linienzüge durch die angegebenen Punkte. */
export function L(...coords: number[]): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < coords.length; i += 2) pts.push({ x: coords[i], y: coords[i + 1] });
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / STEP));
    for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Ellipsenbogen um (cx, cy) von Winkel a0 bis a1 (Grad). */
export function A(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number): Pt[] {
  const len = (Math.abs(a1 - a0) * Math.PI / 180) * ((rx + ry) / 2);
  const n = Math.max(2, Math.ceil(len / STEP));
  const out: Pt[] = [];
  for (let k = 0; k <= n; k++) {
    const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180;
    out.push({ x: cx + rx * Math.cos(a), y: cy - ry * Math.sin(a) });
  }
  return out;
}

/** Ein Punkt (i-Punkt, Umlaut-Punkte). */
export function D(x: number, y: number): Pt[] {
  return [{ x, y }];
}

/** Teilstücke zu einem durchgehenden Strich verbinden (Lücken werden mit Linien gefüllt). */
export function S(...parts: Pt[][]): Stroke {
  const out: Pt[] = [];
  for (const p of parts) {
    if (out.length && p.length) {
      const last = out[out.length - 1];
      const first = p[0];
      if (Math.hypot(first.x - last.x, first.y - last.y) > STEP) out.push(...L(last.x, last.y, first.x, first.y).slice(1, -1));
    }
    out.push(...p);
  }
  return out;
}

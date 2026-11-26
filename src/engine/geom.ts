import type { Pt, Stroke } from '../glyphs/types';

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export function pathLength(s: Pt[]): number {
  let d = 0;
  for (let i = 1; i < s.length; i++) d += dist(s[i - 1], s[i]);
  return d;
}

/** Einen einzelnen Strich gleichmäßig auf n Punkte abtasten. */
export function resampleStroke(s: Pt[], n: number): Pt[] {
  if (s.length === 0) return [];
  const total = pathLength(s);
  if (total === 0 || s.length === 1) return Array.from({ length: n }, () => ({ ...s[0] }));
  const step = total / (n - 1);
  const out: Pt[] = [{ ...s[0] }];
  let acc = 0;
  let prev = s[0];
  for (let i = 1; i < s.length && out.length < n; i++) {
    let cur = s[i];
    let d = dist(prev, cur);
    while (acc + d >= step && out.length < n) {
      const t = (step - acc) / d;
      const q = { x: prev.x + t * (cur.x - prev.x), y: prev.y + t * (cur.y - prev.y) };
      out.push(q);
      prev = q;
      d = dist(prev, cur);
      acc = 0;
    }
    acc += d;
    prev = cur;
  }
  while (out.length < n) out.push({ ...s[s.length - 1] });
  return out;
}

/** Alle Striche hintereinander (ohne Absetz-Sprünge) auf n Punkte abtasten. Punkte bleiben erhalten. */
export function resampleAll(strokes: Stroke[], n: number): Pt[] {
  const lens = strokes.map(pathLength);
  const total = lens.reduce((a, b) => a + b, 0);
  const dots = strokes.filter((_, i) => lens[i] === 0);
  const lines = strokes.filter((_, i) => lens[i] > 0);
  const out: Pt[] = [];
  if (total > 0) {
    let remaining = n - dots.length;
    lines.forEach((s, i) => {
      const k = i === lines.length - 1 ? remaining : Math.max(2, Math.round(((n - dots.length) * pathLength(s)) / total));
      const kk = Math.max(2, Math.min(k, remaining - 2 * (lines.length - 1 - i)));
      out.push(...resampleStroke(s, kk));
      remaining -= kk;
    });
  }
  for (const d of dots) out.push({ ...d[0] });
  return out;
}

export function bbox(pts: Pt[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/** Transformation, die eine Punktmenge auf Größe 1 (längste Seite) um den Schwerpunkt bringt. */
export function normalizer(pts: Pt[]): (p: Pt) => Pt {
  const b = bbox(pts);
  const scale = Math.max(b.w, b.h) || 1;
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p.x; cy += p.y; }
  cx /= pts.length || 1; cy /= pts.length || 1;
  return (p) => ({ x: (p.x - cx) / scale, y: (p.y - cy) / scale });
}

export const mirrorX = (strokes: Stroke[]): Stroke[] => strokes.map((s) => s.map((p) => ({ x: -p.x, y: p.y })));
export const mirrorY = (strokes: Stroke[]): Stroke[] => strokes.map((s) => s.map((p) => ({ x: p.x, y: -p.y })));

/** Normalisierte Punktwolke für den $P-Vergleich. */
export function cloud(strokes: Stroke[], n = 48): Pt[] {
  const pts = resampleAll(strokes, n);
  const f = normalizer(pts);
  return pts.map(f);
}

/** $P-Punktwolken-Abstand (Vatavu, Anthony, Wobbrock 2012), auf mittleren Abstand normiert. */
export function cloudDistance(a: Pt[], b: Pt[]): number {
  const n = Math.min(a.length, b.length);
  const step = Math.max(1, Math.floor(Math.sqrt(n)));
  let best = Infinity;
  for (let i = 0; i < n; i += step) {
    best = Math.min(best, greedy(a, b, i, n), greedy(b, a, i, n));
  }
  return best;
}

function greedy(a: Pt[], b: Pt[], start: number, n: number): number {
  const matched = new Array<boolean>(n).fill(false);
  let sum = 0, wsum = 0;
  let i = start;
  do {
    let min = Infinity, idx = -1;
    for (let j = 0; j < n; j++) {
      if (matched[j]) continue;
      const d = dist(a[i], b[j]);
      if (d < min) { min = d; idx = j; }
    }
    matched[idx] = true;
    const w = 1 - ((i - start + n) % n) / n;
    sum += w * min;
    wsum += w;
    i = (i + 1) % n;
  } while (i !== start);
  return sum / wsum;
}

/** Mittlerer Abstand zweier gleich langer, geordneter Punktfolgen. */
export function orderedDistance(a: Pt[], b: Pt[]): number {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += dist(a[i], b[i]);
  return s / (n || 1);
}

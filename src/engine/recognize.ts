import { byGroup } from '../glyphs/glyphs';
import type { Glyph, Pt, Stroke } from '../glyphs/types';
import { bbox, cloud, cloudDistance, dist, mirrorX, mirrorY, normalizer, orderedDistance, pathLength, resampleAll, resampleStroke, thin } from './geom';

export type VerdictKind = 'ok' | 'mirrored' | 'upsideDown' | 'direction' | 'order' | 'dots' | 'wrong' | 'unclear' | 'empty';

export interface Verdict {
  kind: VerdictKind;
  /** Bei 'direction'/'order': welcher Strich (0-basiert, Index in glyph.strokes). */
  stroke?: number;
  /** Bei 'wrong': das Zeichen, das stattdessen geschrieben wurde. */
  other?: Glyph;
  /** Diagnosewerte. */
  dOk: number;
  sOk: number;
  sMirror: number;
  sFlip: number;
}

/** tolerance: 1 = normal, >1 großzügiger, <1 strenger. */
export interface RecognizeOptions { tolerance?: number }

const N = 64;
const SHAPE_OK = 0.12;     // $P-Abstand, bis zu dem die Form insgesamt „passt“
const DISCRIM = 0.05;      // Punkte, die sich zwischen Original und Spiegelbild um mehr unterscheiden, zählen
const OFF_OK = 0.06;         // mittlerer Abstand der Tinte zur Vorlage, bis zu dem sauber genug geschrieben ist
const MIRROR_RATIO = 0.55; // gespiegelt muss in den Unterscheidungs-Punkten deutlich besser passen

interface Variant { pts: Pt[]; w: number[]; usable: boolean }
interface Tmpl { ok: Pt[]; mirror: [Variant, Variant] | null; flip: [Variant, Variant] | null; pointSymmetric: boolean; /** Dieselbe Vorlage dicht abgetastet – für „wie weit liegt die Tinte daneben“. */ dense: Pt[] }

const cache = new Map<string, Tmpl>();

/** Gewichte = wie weit ein Punkt von der jeweils anderen Variante entfernt ist (nur unterscheidende Teile zählen). */
function discriminate(a: Pt[], b: Pt[]): [Variant, Variant] | null {
  const w = (from: Pt[], to: Pt[]) => from.map((p) => { const d = nn(p, to); return d > DISCRIM ? d : 0; });
  const wa = w(a, b), wb = w(b, a);
  const sa = wa.reduce((x, y) => x + y, 0), sb = wb.reduce((x, y) => x + y, 0);
  // Zu wenig Unterschied → praktisch symmetrisch.
  const usable = sa / a.length > 0.006 && sb / b.length > 0.006;
  if (!usable) return null;
  return [{ pts: a, w: wa, usable }, { pts: b, w: wb, usable }];
}

function nn(p: Pt, set: Pt[]): number {
  let m = Infinity;
  for (const q of set) { const d = dist(p, q); if (d < m) m = d; }
  return m;
}

/** Wie gut sind die unterscheidenden Teile der Variante in der Schrift des Kindes vorhanden? (kleiner = besser) */
function focused(v: Variant, user: Pt[]): number {
  let s = 0, ws = 0;
  v.pts.forEach((p, i) => { if (v.w[i] > 0) { s += v.w[i] * nn(p, user); ws += v.w[i]; } });
  return ws ? s / ws : Infinity;
}

export function templates(gl: Glyph): Tmpl {
  let t = cache.get(gl.char);
  if (!t) {
    const ok = cloud(gl.strokes, N);
    const mx = cloud(mirrorX(gl.strokes), N), my = cloud(mirrorY(gl.strokes), N);
    t = {
      ok,
      mirror: discriminate(ok, mx),
      flip: discriminate(ok, my),
      pointSymmetric: cloudDistance(mx, my) < 0.03,
      dense: resampleAll(gl.strokes, 256).map(normalizer(resampleAll(gl.strokes, N))),
    };
    cache.set(gl.char, t);
  }
  return t;
}

export const isSymmetric = (gl: Glyph) => templates(gl).mirror === null;

const accepted = (v: Verdict) => v.kind === 'ok' || v.kind === 'order' || v.kind === 'direction';

/** Die anderen erlaubten Formen eines Zeichens als eigene (namenlose) Vorlagen. */
const formGlyphs = new Map<string, Glyph[]>();
function formsOf(gl: Glyph): Glyph[] {
  let f = formGlyphs.get(gl.char);
  if (!f) {
    f = (gl.forms ?? []).map((strokes, i) => ({ ...gl, char: `${gl.char}\u0000${i}`, strokes, alts: undefined, forms: undefined }));
    formGlyphs.set(gl.char, f);
  }
  return f;
}

/** Bewertet ein frei geschriebenes Zeichen – gegen die Vorlage und, falls es nicht passt, gegen ihre anderen Formen. */
export function analyze(user: Stroke[], gl: Glyph, opts: RecognizeOptions = {}): Verdict {
  const main = analyzeForm(user, gl, opts);
  if (accepted(main) || main.kind === 'mirrored' || main.kind === 'upsideDown') return main;
  for (const form of formsOf(gl)) {
    const v = analyzeForm(user, form, opts);
    if (accepted(v)) return v;
  }
  return main;
}

function analyzeForm(user: Stroke[], gl: Glyph, opts: RecognizeOptions): Verdict {
  const tol = opts.tolerance ?? 1;
  const raw = user.filter((s) => s.length > 0);
  const first = judge(raw, gl, tol);
  if (first.kind !== 'unclear' && first.kind !== 'wrong') return first;

  // Zweite Chance: Linien nachgefahren oder mehrfach angesetzt? Dann liegt zu viel Tinte auf einer
  // Stelle und die Form passt nur deshalb nicht. Doppelte Tinte herausrechnen und noch einmal
  // bewerten – aber nur, wenn die Schrift nicht ohnehin klar ein anderes Zeichen ist.
  const cleaned = thin(raw);
  if (cleaned === raw || cleaned.length === raw.length && cleaned.every((s, i) => s === raw[i])) return first;
  const dots = countDots(raw);
  const others = byGroup(gl.group).filter((c) => c !== gl && neededDots(c) <= dots && !sameShapePartner(c, gl));
  if ((classify(raw, others, false)[0]?.d ?? 1) <= CLEAR_OTHER * tol) return first;
  const second = judge(cleaned, gl, tol);
  if (!accepted(second)) return first;
  // Die Form stimmt. Richtung lässt sich aus den Bruchstücken nicht mehr sicher sagen – wenn die
  // Bewegung abweicht, gilt das als Reihenfolge.
  return second.kind === 'direction' ? { ...second, kind: 'order', stroke: 0 } : second;
}

/** Eine Bewertung der Striche, wie sie sind. */
function judge(user: Stroke[], gl: Glyph, tol: number): Verdict {
  // Bewertet wird in der Breite der Vorlage: schmal oder breit geschrieben ist nicht falsch.
  const strokes = fitWidth(user, gl);
  const inkLen = strokes.reduce((a, s) => a + pathLength(s), 0);
  if (strokes.length === 0 || inkLen === 0) return { kind: 'empty', dOk: 1, sOk: 1, sMirror: 1, sFlip: 1 };

  const t = templates(gl);
  const u = cloud(strokes, N);
  const dOk = cloudDistance(u, t.ok);
  let sOk = Infinity, sMirror = Infinity, sFlip = Infinity;
  let mirrored = false, flipped = false;

  if (t.mirror) {
    const ok = focused(t.mirror[0], u), mir = focused(t.mirror[1], u);
    sOk = ok; sMirror = mir;
    mirrored = mir < ok * MIRROR_RATIO && cloudDistance(u, t.mirror[1].pts) < SHAPE_OK * tol * 1.2;
  }
  if (t.flip) {
    const ok = focused(t.flip[0], u), fl = focused(t.flip[1], u);
    sFlip = fl;
    if (!t.mirror) sOk = ok;
    flipped = fl < ok * MIRROR_RATIO && cloudDistance(u, t.flip[1].pts) < SHAPE_OK * tol * 1.2;
  }
  const base0 = { dOk, sOk, sMirror, sFlip };

  // 1. Spiegelung hat Vorrang – das ist das Hauptziel der App.
  // Bei Z, S, N … ist „gespiegelt“ und „auf dem Kopf“ dieselbe Form – dann sagen wir „gespiegelt“.
  if (mirrored || (flipped && t.pointSymmetric)) return { kind: 'mirrored', ...base0 };
  if (flipped) return { kind: 'upsideDown', ...base0 };
  // Punkte vergessen (i, j, ä, ö, ü)? Passt der Rest zum Zeichen ohne Punkte, nur darauf hinweisen.
  const needed = neededDots(gl);
  if (needed > 0 && countDots(user) < needed) {
    const body = gl.strokes.filter((s) => s.length > 1);
    const userBody = strokes.filter((s) => pathLength(s) >= 7);
    if (userBody.length && cloudDistance(cloud(userBody, N), cloud(body, N)) <= SHAPE_OK * tol) return { kind: 'dots', ...base0 };
  }

  // Zwei Pünktchen, wo keine hingehören: Das ist ein Umlaut, nicht das gesuchte Zeichen.
  if (needed === 0 && countDots(user) >= 2) {
    const umlaut = byGroup(gl.group).find((c) => c !== gl && neededDots(c) === 2 && base(c.char) === letter(gl));
    return umlaut ? { kind: 'wrong', other: umlaut, ...base0 } : { kind: 'unclear', ...base0 };
  }

  if (dOk > SHAPE_OK * tol) {
    const other = otherGlyph(user, strokes, gl, tol);
    return other ? { kind: 'wrong', other, ...base0 } : { kind: 'unclear', ...base0 };
  }
  // Passt ein anderes Zeichen deutlich besser? Dann ist es ein anderes Zeichen (z. B. 3 statt 7).
  const other = otherGlyph(user, strokes, gl, tol) ?? missingPart(user, u, gl, tol);
  if (other) return { kind: 'wrong', other, ...base0 };
  // Liegt die Tinte im Mittel zu weit neben der Vorlage? Dann ist es zu zittrig geschrieben, oder
  // die Striche stehen zu weit auseinander – auch wenn die Form im Groben noch passt.
  if (u.reduce((a, p) => a + nn(p, t.dense), 0) / u.length > OFF_OK * tol) return { kind: 'unclear', ...base0 };
  // Striche, die zusammengehören, müssen auch beieinander stehen: Zerfällt die Schrift in mehr
  // getrennte Teile als die Vorlage, ist es kein fertiges Zeichen (Stock hier, Balken dort).
  if (parts(strokes, tol) > parts(gl.strokes, 1)) return { kind: 'unclear', ...base0 };

  // 2. Reihenfolge und Richtung – jede bekannte Schreibweise (gl.alts) gilt als richtig.
  const results = [gl.strokes, ...(gl.alts ?? [])].map((t) => checkOrder(strokes, t, tol));
  if (results.every((r) => r !== null)) return { ...results[0]!, ...base0 };
  return { kind: 'ok', ...base0 };
}

/**
 * Schrift waagerecht auf das Seitenverhältnis der Vorlage ziehen. Zu schmal Geschriebenes (das
 * kommt bei Kindern oft vor) wird um bis zu 1,6 gedehnt, zu Breites nur wenig gestaucht.
 * Sehr schmale Zeichen (I, l, 1) bleiben unverändert – dort sagt die Breite nichts aus.
 */
function fitWidth(user: Stroke[], gl: Glyph): Stroke[] {
  if (!user.length) return user;
  const u = bbox(user.flat()), t = bbox(gl.strokes.flat());
  if (u.h <= 0 || t.h <= 0 || u.w / u.h < 0.2 || t.w / t.h < 0.2) return user;
  const f = Math.max(0.8, Math.min(1.6, (t.w / t.h) / (u.w / u.h)));
  return user.map((s) => s.map((p) => ({ x: p.x * f, y: p.y })));
}

/**
 * Fehlt der Schrift ein Teil, der das gesuchte Zeichen von einem sehr ähnlichen unterscheidet?
 * Dann ist es das ähnliche Zeichen: ein O ohne Schwänzchen ist kein Q, ein oben offenes a ist ein u.
 */
function missingPart(raw: Stroke[], u: Pt[], gl: Glyph, tol: number): Glyph | null {
  const dots = countDots(raw);
  for (const { glyph, own } of neighbours(gl)) {
    if (neededDots(glyph) > dots) continue;
    if (focused(own, u) > MISSING && cloudDistance(cloud(fitWidth(raw, glyph), NC), coarseTemplates(glyph).ok) <= SHAPE_OK * tol) return glyph;
  }
  return null;
}
const MISSING = 0.12; // so weit weg liegt die Schrift von den Teilen, die nur das gesuchte Zeichen hat
const NEAR = 0.06;    // so ähnlich müssen sich zwei Vorlagen sein, damit sie als verwechselbar gelten

const near = new Map<string, { glyph: Glyph; own: Variant }[]>();
/** Sehr ähnliche Zeichen derselben Gruppe, jeweils mit den Teilen, die nur das gesuchte Zeichen hat. */
function neighbours(gl: Glyph): { glyph: Glyph; own: Variant }[] {
  let list = near.get(gl.char);
  if (!list) {
    list = [];
    const mine = templates(gl).ok;
    for (const c of byGroup(gl.group)) {
      if (c === gl || sameShapePartner(c, gl) || cloudDistance(coarseTemplates(gl).ok, coarseTemplates(c).ok) > NEAR) continue;
      const theirs = templates(c).ok;
      const w = mine.map((p) => { const d = nn(p, theirs); return d > DISCRIM ? d : 0; });
      if (w.reduce((x, y) => x + y, 0) / mine.length > 0.006) list.push({ glyph: c, own: { pts: mine, w, usable: true } });
    }
    near.set(gl.char, list);
  }
  return list;
}

/**
 * In wie viele getrennte Teile zerfällt die Schrift? Zwei Striche gehören zusammen, wenn sie sich
 * bis auf GAP (Anteil der Zeichengröße) nahekommen. Pünktchen zählen nicht mit.
 */
function parts(strokes: Stroke[], tol: number): number {
  const b = bbox(strokes.flat());
  const gap = Math.max(b.w, b.h) * GAP * tol;
  const body = strokes.filter((s) => { const e = bbox(s); return e.w >= 7 || e.h >= 7; }).map((s) => resampleStroke(s, 48));
  const group = body.map((_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i])));
  for (let i = 0; i < body.length; i++) for (let j = i + 1; j < body.length; j++) {
    if (body[i].some((p) => nn(p, body[j]) <= gap)) group[find(i)] = find(j);
  }
  return new Set(body.map((_, i) => find(i))).size;
}
const GAP = 0.15;

const neededDots = (gl: Glyph) => gl.strokes.filter((s) => s.length === 1).length;
/** So gut passt ein anderes Zeichen nur, wenn es wirklich geschrieben wurde. */
const CLEAR_OTHER = 0.07;

const ORDER_OK = 0.16;

function checkOrder(user: Stroke[], template: Stroke[], tol: number): { kind: VerdictKind; stroke?: number } | null {
  const nu = normalizer(resampleAll(user, N));
  const nt = normalizer(resampleAll(template, N));
  const U = user.map((s) => s.map(nu));
  const T = template.map((s) => s.map(nt));

  const isDot = (s: Stroke) => pathLength(s) < 0.08;
  const Ul = U.filter((s) => !isDot(s));
  const Tl = T.filter((s) => !isDot(s));
  const idx = (i: number) => T.indexOf(Tl[i]);

  if (Ul.length === Tl.length) {
    const K = 24;
    const ru = Ul.map((s) => resampleStroke(s, K));
    const rt = Tl.map((s) => resampleStroke(s, K));
    for (let i = 0; i < rt.length; i++) {
      const fwd = orderedDistance(ru[i], rt[i]);
      if (fwd <= ORDER_OK * tol) continue;
      const rev = orderedDistance([...ru[i]].reverse(), rt[i]);
      if (rev < fwd * 0.6 && rev <= ORDER_OK * tol * 1.3) return { kind: 'direction', stroke: idx(i) };
      for (let j = 0; j < rt.length; j++) {
        if (j === i) continue;
        const d1 = orderedDistance(ru[i], rt[j]);
        const d2 = orderedDistance([...ru[i]].reverse(), rt[j]);
        if (Math.min(d1, d2) <= ORDER_OK * tol) return { kind: 'order', stroke: idx(i) };
      }
      // Nur Formabweichung in einem Strich – die Gesamtform passt, also nicht meckern.
    }
    return null;
  }

  // Andere Strichanzahl (z. B. ohne Absetzen geschrieben): ganze Bewegung geordnet vergleichen.
  const a = resampleAll(Ul, N);
  const b = resampleAll(Tl, N);
  const fwd = orderedDistance(a, b);
  if (fwd <= ORDER_OK * 1.4 * tol) return null;
  const rev = orderedDistance([...a].reverse(), b);
  if (rev < fwd * 0.6) return { kind: 'direction', stroke: 0 };
  return { kind: 'order', stroke: 0 };
}

export { cloudDistance };

export interface Candidate { glyph: Glyph; d: number; mirrored: boolean }

/**
 * Welches Zeichen ist das? Vergleicht die Schrift mit allen Kandidaten (und deren Spiegelbild)
 * und liefert sie sortiert nach Ähnlichkeit (kleinster Abstand zuerst).
 */
const NC = 32; // gröbere Wolke: beim Vergleich mit vielen Kandidaten reicht das und ist 4× schneller
const coarse = new Map<string, { ok: Pt[]; mir: Pt[] | null }>();
function coarseTemplates(g: Glyph) {
  let c = coarse.get(g.char);
  if (!c) {
    c = { ok: cloud(g.strokes, NC), mir: templates(g).mirror ? cloud(mirrorX(g.strokes), NC) : null };
    coarse.set(g.char, c);
  }
  return c;
}

export function classify(user: Stroke[], candidates: Glyph[], withMirrors = true): Candidate[] {
  const strokes = user.filter((s) => s.length > 0);
  if (!strokes.length) return [];
  const u = cloud(strokes, NC);
  const out: Candidate[] = [];
  for (const g of candidates) {
    const t = coarseTemplates(g);
    out.push({ glyph: g, d: cloudDistance(u, t.ok), mirrored: false });
    if (withMirrors && t.mir) out.push({ glyph: g, d: cloudDistance(u, t.mir), mirrored: true });
  }
  return out.sort((a, b) => a.d - b.d);
}

/** Buchstabe ohne Pünktchen: Ü → U, ä → a. */
const base = (c: string) => c.normalize('NFD')[0];
/** Der Buchstabe einer Vorlage – auch bei einer ihrer anderen Formen. */
const letter = (g: Glyph) => g.char.split('\u0000')[0];

/** Wie viele Punkte (sehr kurze Striche) hat das Kind gesetzt? */
function countDots(strokes: Stroke[]): number {
  return strokes.filter((s) => {
    const xs = s.map((p) => p.x), ys = s.map((p) => p.y);
    return Math.max(...xs) - Math.min(...xs) < 7 && Math.max(...ys) - Math.min(...ys) < 7;
  }).length;
}

/**
 * Zeichen, die sich nur in Größe oder Pünktchen unterscheiden (O/o, S/s, U/Ü) – das entscheidet
 * nicht der Formvergleich, sondern Höhe bzw. Punktprüfung.
 */
export function sameShapePartner(a: Glyph, b: Glyph): boolean {
  if (a === b) return false;
  // Eine andere Form desselben Zeichens (siehe formsOf) trägt denselben Buchstaben.
  const ca = letter(a), cb = letter(b);
  if (ca === cb) return true;
  if (base(ca) === base(cb) && (ca === ca.toUpperCase()) === (cb === cb.toUpperCase())) return true;
  if (ca.toLowerCase() !== cb.toLowerCase()) return false;
  // Auch eine andere erlaubte Form zählt (u ohne Stock sieht aus wie ein kleines U).
  return [a, ...formsOf(a)].some((x) => [b, ...formsOf(b)].some((y) => cloudDistance(coarseTemplates(x).ok, coarseTemplates(y).ok) < 0.065));
}

/** Höhe der Schrift im Verhältnis zur Vorlage (1 = gleich groß), für groß/klein bei O/o, S/s … */
export function heightRatio(user: Stroke[], gl: Glyph): number {
  const ys = user.flat().map((p) => p.y);
  const gy = gl.strokes.flat().map((p) => p.y);
  const uh = Math.max(...ys) - Math.min(...ys);
  const gh = Math.max(...gy) - Math.min(...gy);
  return gh > 0 ? uh / gh : 1;
}

/** Ist das wahrscheinlich ein anderes Zeichen als erwartet? Nur bei deutlichem Vorsprung. */
export function likelyOther(ranked: Candidate[], expected: Glyph, tol = 1): Glyph | null {
  const top = ranked[0];
  if (!top || top.glyph === expected || top.mirrored) return null;
  if (sameShapePartner(top.glyph, expected)) return null; // groß/klein entscheidet die Höhe
  const exp = ranked.find((c) => c.glyph === expected && !c.mirrored);
  if (top.d > SHAPE_OK * tol) return null;
  if (exp && top.d > exp.d * 0.75) return null;
  return top.glyph;
}

/**
 * Anderes Zeichen derselben Gruppe (Ziffern bzw. Buchstaben), das deutlich besser passt als das
 * gesuchte. Groß/klein mit gleicher Form (O/o) zählt nicht als anderes Zeichen.
 */
function otherGlyph(raw: Stroke[], fitted: Stroke[], gl: Glyph, tol: number): Glyph | null {
  // Zeichen mit Pünktchen (ä, ö, ü, i, j) kommen nur in Frage, wenn auch Pünktchen gesetzt wurden.
  const dots = countDots(raw);
  const best = classify(raw, byGroup(gl.group).filter((c) => c !== gl && neededDots(c) <= dots && !sameShapePartner(c, gl)), false)[0];
  if (!best || best.d > SHAPE_OK * tol * 1.1) return null;
  // Das gesuchte Zeichen wird – wie bei der Bewertung – in der Breite der Vorlage verglichen.
  const exp = cloudDistance(cloud(fitted, NC), coarseTemplates(gl).ok);
  return best.d < exp * OTHER_MARGIN ? best.glyph : null;
}
/** Ein anderes Zeichen muss mindestens so viel besser passen (Abstand × Faktor). */
const OTHER_MARGIN = 0.85;

/** Wie weit die Ober-/Unterkante neben der Vorlage liegen darf (Lineatur-Einheiten, Haus = 30). */
export const LINE_TOL = 7;

export interface LineFit {
  ok: boolean;
  /** Abweichung oben/unten in Einheiten: negativ = zu hoch, positiv = zu tief. */
  top: number;
  bottom: number;
}

/**
 * Sitzt das Geschriebene auf den richtigen Linien? Verglichen werden Ober- und Unterkante des
 * Buchstabenkörpers (ohne Pünktchen) mit der Vorlage.
 */
export function lineFit(user: Stroke[], gl: Glyph, tol = 1): LineFit {
  const body = (ss: Stroke[]) => ss.filter((s) => {
    const xs = s.map((p) => p.x), ys = s.map((p) => p.y);
    return Math.max(...xs) - Math.min(...xs) >= 7 || Math.max(...ys) - Math.min(...ys) >= 7;
  }).flat().map((p) => p.y);
  const uy = body(user), gy = body(gl.strokes);
  if (!uy.length || !gy.length) return { ok: false, top: 0, bottom: 0 };
  const top = Math.min(...uy) - Math.min(...gy);
  const bottom = Math.max(...uy) - Math.max(...gy);
  const t = LINE_TOL * tol;
  return { ok: Math.abs(top) <= t && Math.abs(bottom) <= t, top, bottom };
}

/** Kindgerechter Tipp, auf welchen Linien das Zeichen sitzt, z. B. „vom Dach bis zur Grundlinie“. */
export function lineSpan(gl: Glyph): string | null {
  const ys = gl.strokes.filter((s) => s.length > 1).flat().map((p) => p.y);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const from = ({ 0: 'vom Dach', 30: 'von der Mittellinie' } as Record<number, string>)[Math.round(lo / 30) * 30];
  const to = ({ 60: 'bis zur Grundlinie', 90: 'bis in den Keller' } as Record<number, string>)[Math.round(hi / 30) * 30];
  if (!from || !to || Math.abs(lo - Math.round(lo / 30) * 30) > 4 || Math.abs(hi - Math.round(hi / 30) * 30) > 4) return null;
  return `${from} ${to}`;
}

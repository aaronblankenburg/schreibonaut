import type { Glyph, Pt, Stroke } from '../glyphs/types';
import { dist, pathLength } from './geom';

export type TraceEvent =
  | 'started' | 'wrongStart'                         // begin()
  | 'moving' | 'offPath' | 'wrongDirection'          // move()
  | 'strokeDone' | 'glyphDone' | 'tooShort' | 'ignored'; // end(), und move() beim Weiterschreiben ohne Absetzen

interface PreparedStroke { pts: Pt[]; cum: number[]; len: number; isDot: boolean }

function prepare(strokes: Stroke[]): PreparedStroke[] {
  return strokes.map((pts) => {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
    const len = pathLength(pts);
    return { pts, cum, len, isDot: len < 1 };
  });
}

/**
 * Prüft das Nachspuren eines Zeichens Strich für Strich (alle Koordinaten in Lineatur-Einheiten).
 * Ein Strich zählt nur, wenn er am Startpunkt beginnt, in Schreibrichtung läuft und im Korridor bleibt.
 *
 * - Ohne Absetzen weiterschreiben ist erlaubt: Ist ein Strich fertig und der Finger erreicht
 *   (noch aufgesetzt) den Startpunkt des nächsten, geht es direkt weiter (A, M, B, Rücklauf bei h …).
 * - Hat das Zeichen alternative Schreibweisen (glyph.alts), wird automatisch auf die Variante
 *   umgeschaltet, deren nächster Strich dort beginnt, wo das Kind ansetzt.
 */
export class Tracer {
  private readonly variants: PreparedStroke[][];
  private variant = 0;
  current = 0;
  /** Fortschritt im aktuellen Strich (Index in pts). */
  progress = 0;
  active = false;
  /** Finger ist noch unten, der letzte Strich ist fertig – wartet auf den Anschluss. */
  private chaining = false;
  /** Anzahl der kleinen Fehler (für die Sterne). */
  slips = 0;

  constructor(readonly glyph: Glyph, public tolerance = 1) {
    this.variants = [glyph.strokes, ...(glyph.alts ?? [])].map(prepare);
  }

  get strokes(): PreparedStroke[] { return this.variants[this.variant]; }
  /** Striche der aktuell verwendeten Schreibweise (für die Anzeige). */
  get strokePoints(): Stroke[] { return this.strokes.map((s) => s.pts); }
  get startRadius() { return 7.5 * this.tolerance; }
  get corridor() { return 7 * this.tolerance; }
  get done() { return this.current >= this.strokes.length; }
  get stroke() { return this.strokes[this.current]; }
  get progressPoint(): Pt | null { return this.stroke ? this.stroke.pts[this.progress] : null; }

  /** Angefangenen Strich fallen lassen, ohne Fehler zu zählen (z. B. aufgelegte Hand). */
  abort() { this.active = false; this.chaining = false; this.progress = 0; }

  reset() { this.current = 0; this.progress = 0; this.active = false; this.chaining = false; this.slips = 0; this.variant = 0; }

  /** Gleiche bisher geschriebene Striche (Start/Ende nah beieinander)? */
  private samePrefix(a: PreparedStroke[], b: PreparedStroke[], n: number) {
    for (let i = 0; i < n; i++) {
      if (!a[i] || !b[i]) return false;
      if (dist(a[i].pts[0], b[i].pts[0]) > 3 || dist(a[i].pts.at(-1)!, b[i].pts.at(-1)!) > 3) return false;
    }
    return true;
  }

  /** Index einer Schreibweise, deren aktueller Strich bei p beginnt (bevorzugt die aktuelle). */
  private variantStartingAt(p: Pt): number {
    const order = [this.variant, ...this.variants.map((_, i) => i).filter((i) => i !== this.variant)];
    for (const v of order) {
      const s = this.variants[v][this.current];
      if (!s) continue;
      if (v !== this.variant && !this.samePrefix(this.variants[v], this.strokes, this.current)) continue;
      if (dist(p, s.pts[0]) <= this.startRadius * (s.isDot ? 1.3 : 1)) return v;
    }
    return -1;
  }

  begin(p: Pt): TraceEvent {
    this.chaining = false;
    if (this.done) return 'ignored';
    const v = this.variantStartingAt(p);
    if (v < 0) {
      this.slips += 0.5;
      return 'wrongStart';
    }
    this.variant = v;
    this.active = true;
    this.progress = 0;
    return 'started';
  }

  move(p: Pt): TraceEvent {
    if (this.chaining) {
      // Weiterschreiben ohne Absetzen: sobald der Finger den nächsten Startpunkt erreicht.
      const v = this.variantStartingAt(p);
      if (v >= 0) { this.variant = v; this.chaining = false; this.active = true; this.progress = 0; return 'started'; }
      return 'ignored';
    }
    if (!this.active) return 'ignored';
    const s = this.stroke;
    if (s.isDot) return 'moving';
    // Nur ein Stück voraus suchen – so kann man nicht abkürzen oder rückwärts fahren.
    const from = Math.max(0, this.progress - 3);
    const reach = s.cum[this.progress] + this.corridor * 1.8;
    let best = Infinity, bi = this.progress;
    for (let i = from; i < s.pts.length && s.cum[i] <= reach; i++) {
      const d = dist(p, s.pts[i]);
      if (d < best) { best = d; bi = i; }
    }
    if (best > this.corridor) {
      // Am Ende angekommen und einfach weitergefahren? Dann ist der Strich fertig.
      if (this.nearEnd()) return this.finishStroke(true);
      this.active = false;
      this.slips += 0.5;
      // Am Anfang in die falsche Richtung losgefahren?
      if (s.cum[this.progress] < 6) {
        const a = s.pts[0], b = s.pts[Math.min(s.pts.length - 1, 4)];
        const dot = (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y);
        if (dot < 0) return 'wrongDirection';
      }
      return 'offPath';
    }
    if (bi > this.progress) this.progress = bi;
    // Ganz am Ende eines Strichs, an den der nächste direkt anschließt: nahtlos übergeben.
    if (this.progress === s.pts.length - 1 && this.next && dist(s.pts.at(-1)!, this.next.pts[0]) < 2) {
      return this.finishStroke(true);
    }
    return 'moving';
  }

  private get next() { return this.strokes[this.current + 1]; }

  private nearEnd() {
    const s = this.stroke;
    return s.isDot || s.len - s.cum[this.progress] <= Math.max(4, s.len * 0.1);
  }

  private finishStroke(fingerDown: boolean): TraceEvent {
    this.active = false;
    this.current++;
    this.progress = 0;
    if (this.done) return 'glyphDone';
    this.chaining = fingerDown;
    return 'strokeDone';
  }

  end(): TraceEvent {
    this.chaining = false;
    if (!this.active) return 'ignored';
    if (this.nearEnd()) return this.finishStroke(false);
    this.active = false;
    this.slips += 0.5;
    return 'tooShort';
  }
}

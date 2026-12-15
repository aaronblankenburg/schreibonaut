export type Pt = { x: number; y: number };
/** Ein Strich = geordnete Punktfolge (Anfang = Startpunkt, Reihenfolge = Schreibrichtung). */
export type Stroke = Pt[];

export type Group = 'ziffern' | 'buchstaben';

export interface Glyph {
  char: string;
  group: Group;
  /** Striche in Schreibreihenfolge, Koordinaten in Lineatur-Einheiten (siehe build.ts). */
  strokes: Stroke[];
  /** Eselsbrücke, vor allem gegen das Spiegeln. */
  hint: string;
  /** Weitere als richtig geltende Schreibweisen (andere Strichfolge/-richtung). */
  alts?: Stroke[][];
  /** Andere Formen, die ebenfalls als richtig gelten (z. B. das kleine u ohne Stock). */
  forms?: Stroke[][];
  /** Wird beim Spiegeln oft mit diesem Zeichen verwechselt. */
  mirrorOf?: string;
  /** Vom Erkenner berechnet: sieht gespiegelt (fast) gleich aus. */
  symmetric?: boolean;
  /** Breite/Grenzen (berechnet). */
  minX: number;
  maxX: number;
}

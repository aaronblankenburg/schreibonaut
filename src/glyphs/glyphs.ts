/*
 * STRICHDATEN – die zentrale Datei der App.
 *
 * Jedes Zeichen ist eine Liste von Strichen in Schreibreihenfolge.
 * Der erste Punkt eines Strichs ist der Startpunkt, die Punktfolge die Schreibrichtung.
 * Koordinaten und Helfer (L = Linie, A = Bogen, D = Punkt, S = zusammensetzen)
 * sind in build.ts erklärt.
 *
 * Grundlage (Recherche Nov. 2026): Sachsen schreibt keine Druckschrift-Strichfolge vor
 * (Lehrplan GS Deutsch 2019: Druckschrift als Erstschrift, daraus soll die
 * Schulausgangsschrift ableitbar sein). Die Bewegungen folgen deshalb übereinstimmenden
 * Schreibrichtungs-Vorlagen (Duden-Anlauttabelle Kl. 1, lesenlernen.at, Persen-Schreiblehrgang).
 * Wo diese sich unterscheiden (M, N, T, K, G, Y, x, Rücklauf bei h/n/m/r), steht die zweite
 * Schreibweise unter `alts` und wird ebenfalls als richtig gewertet.
 *
 * PASSWORT LUPE (Westermann, Fibel der Klasse): wo die Arbeitshefte A/B Druckschrift in der
 * Verlagsvorschau Pfeile zeigen (U u, E e, N n, O o, T t, R r, I i, ß), folgen die Hauptvarianten
 * genau diesen Seiten. h und m sind wie n/r gesetzt (Rücklauf am Stock) – Vermutung, nicht belegt.
 *
 * Ein Strich = ein nummerierter Abschnitt der Vorlagen. Schließt ein Strich direkt an den
 * vorigen an (z. B. A: hoch, dann runter), darf das Kind auch ohne Absetzen weiterschreiben.
 */
import { A, D, L, S } from './build';
import type { Glyph, Group, Stroke } from './types';

interface Extra { mirrorOf?: string; alts?: Stroke[][]; forms?: Stroke[][] }

/*
 * Breite der Buchstaben wie in der Buchstabentabelle von PASSWORT LUPE (in Einheiten; Großbuchstaben
 * sind 60 hoch, Kleinbuchstaben 30). Die Striche werden unten nur waagerecht auf diese Breite gezogen.
 */
const WIDTH: Record<string, number> = {
  A: 48, B: 36, C: 44, D: 47, E: 32, F: 28, G: 45, H: 40, J: 22, K: 38, L: 29, M: 46, N: 40, O: 54,
  P: 36, Q: 55, R: 32, S: 36, T: 40, U: 40, V: 46, W: 74, X: 43, Y: 43, Z: 39, Ä: 48, Ö: 54, Ü: 40,
  a: 26, b: 27, c: 24, d: 27, e: 27, f: 19, g: 27, h: 25, k: 24, m: 38, n: 25, o: 30, p: 27, q: 27,
  r: 18, s: 22, t: 17, u: 25, v: 27, w: 38, x: 26, y: 27, z: 23, ä: 26, ö: 30, ü: 25, ß: 24,
};

function g(char: string, group: Group, strokes: Stroke[], hint: string, extra: string | Extra = {}): Glyph {
  let { mirrorOf, alts, forms } = typeof extra === 'string' ? { mirrorOf: extra, alts: undefined as Stroke[][] | undefined, forms: undefined as Stroke[][] | undefined } : extra;
  let minX = Infinity, maxX = -Infinity;
  for (const s of strokes) for (const p of s) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); }
  const target = WIDTH[char];
  if (target && maxX > minX) {
    const f = target / (maxX - minX), x0 = minX;
    const widen = (st: Stroke[]) => st.map((s) => s.map((p) => ({ x: x0 + (p.x - x0) * f, y: p.y })));
    strokes = widen(strokes);
    alts = alts?.map(widen);
    forms = forms?.map(widen);
    maxX = x0 + (maxX - x0) * f;
  }
  return { char, group, strokes, hint, mirrorOf, alts, forms, minX, maxX };
}

// Wiederverwendete Teile
const bigA = (): Stroke[] => [L(2, 60, 15, 0), L(15, 0, 28, 60), L(7, 38, 23, 38)];
const bigO = (): Stroke[] => [A(18, 30, 16, 30, 60, 420)];
const bigU = (): Stroke[] => [S(L(3, 0, 3, 42), A(15, 42, 12, 18, 180, 360), L(27, 42, 27, 0))];
const smallA = (): Stroke[] => [A(14, 45, 11, 15, 30, 390), L(25, 30, 25, 60)];
const smallO = (): Stroke[] => [A(15, 45, 12, 15, 60, 420)];
const smallU = (): Stroke[] => [S(L(3, 30, 3, 48), A(14, 48, 11, 12, 180, 360), L(25, 48, 25, 30)), L(25, 30, 25, 60)];
/** Viele Kinder schreiben das kleine u als Bogen ohne den Stock rechts – das gilt auch. */
const smallUCup = (): Stroke[] => [S(L(3, 30, 3, 48), A(14, 48, 11, 12, 180, 360), L(25, 48, 25, 30))];

export const GLYPHS: Glyph[] = [
  // ───────────── Ziffern ─────────────
  g('0', 'ziffern', [A(15, 30, 13, 29, 90, 450)],
    'Oben anfangen und links herum, wie die Rakete um den Mond.'),
  g('1', 'ziffern', [L(6, 18, 20, 1, 20, 60)],
    'Kleiner Strich schräg hoch, dann ganz gerade runter. Die Nase zeigt zur Rakete ←.'),
  g('2', 'ziffern', [S(A(15, 15, 12, 13, 160, -30), L(25.4, 21.5, 3, 60, 28, 60))],
    'Bogen oben nach rechts →, schräg runter und unten nach rechts → wie die Rakete fliegt.'),
  g('3', 'ziffern', [S(A(14, 15, 11, 13, 150, -90), A(14, 44.5, 12, 15.5, 90, -150))],
    'Zwei Bäuche, und beide zeigen nach rechts → in Flugrichtung.'),
  g('4', 'ziffern', [L(19, 1, 3, 40, 29, 40), L(22, 14, 22, 60)],
    'Erst schräg runter und quer nach rechts →, dann der lange Strich von oben.'),
  g('5', 'ziffern', [S(L(6, 1, 5, 28), A(14, 43, 12, 16, 130, -150)), L(6, 1, 26, 1)],
    'Erst runter und der dicke Bauch nach rechts →, zum Schluss bekommt die 5 ihren Hut.'),
  g('6', 'ziffern', [S(A(22, 38, 18, 36, 100, 180), A(15, 46, 11, 14, 180, 540))],
    'Oben rechts anfangen, runter rutschen, unten ein runder Bauch. Der Bauch ist unten!', '9'),
  g('7', 'ziffern', [L(3, 1, 28, 1, 11, 60), L(12, 30, 26, 30)],
    'Erst nach rechts → wie die Rakete fliegt, dann schräg runter, zum Schluss der Querstrich.'),
  g('8', 'ziffern', [S(A(15, 15, 10, 14, 90, 270), A(15, 44, 13, 16, 90, -270), A(15, 15, 10, 14, -90, 90))],
    'Oben anfangen, zuerst nach links ←, eine Schlange runter, unten herum und wieder hoch.'),
  g('9', 'ziffern', [S(A(14, 16, 11, 14, 10, 370), L(25, 16, 25, 50), A(16, 50, 9, 10, 0, -160))],
    'Erst der Kopf oben links herum, dann runter und unten ein Haken zur Rakete ←. Der Kopf ist oben!', '6'),

  // ───────────── Großbuchstaben ─────────────
  g('A', 'buchstaben', bigA(), 'Von unten schräg hoch zur Spitze, schräg runter, dann der Querstrich – wie ein Raketenzelt.'),
  g('B', 'buchstaben', [L(3, 0, 3, 60), S(L(3, 0, 14, 0), A(14, 14.5, 10, 14.5, 90, -90), L(14, 29, 3, 29)), S(L(3, 29, 15, 29), A(15, 44.5, 12, 15.5, 90, -90), L(15, 60, 3, 60))],
    'Erst der Stock, dann zwei Bäuche nach rechts → in Flugrichtung.'),
  g('C', 'buchstaben', [A(19, 30, 17, 30, 50, 310)],
    'Oben rechts anfangen und links herum ←. Das C ist rechts offen.'),
  g('D', 'buchstaben', [L(3, 0, 3, 60), S(L(3, 0, 10, 0), A(10, 30, 18, 30, 90, -90), L(10, 60, 3, 60))],
    'Erst der Stock, dann der große Bauch nach rechts →.'),
  g('E', 'buchstaben', [L(3, 0, 3, 60), L(3, 0, 25, 0), L(3, 30, 21, 30), L(3, 60, 25, 60)],
    'Erst der Stock, dann drei Striche nach rechts →, von oben nach unten.'),
  g('F', 'buchstaben', [L(3, 0, 3, 60), L(3, 0, 25, 0), L(3, 30, 21, 30)],
    'Erst der Stock, dann zwei Striche nach rechts →.'),
  // Form wie in der LUPE-Buchstabentabelle: runder Bogen, rechts unten Ecke und gerader Stiel
  // bis knapp unter die Mitte, darauf der Querstrich.
  g('G', 'buchstaben', [S(A(22, 30, 22, 30, 40, 330), L(41.05, 45, 41.05, 32)), L(41.05, 32, 25, 32)],
    'Wie ein C, unten rechts gerade hoch bis zur Mitte, dann ein kleiner Strich nach innen.',
    { alts: [[S(A(22, 30, 22, 30, 40, 330), L(41.05, 45, 41.05, 32)), L(25, 32, 41.05, 32)]] }),
  g('H', 'buchstaben', [L(3, 0, 3, 60), L(27, 0, 27, 60), L(3, 30, 27, 30)],
    'Zwei Stöcke von oben, dann die Brücke nach rechts →.'),
  g('I', 'buchstaben', [L(5, 0, 5, 60)], 'Ein gerader Strich von oben nach unten.'),
  g('J', 'buchstaben', [S(L(20, 0, 20, 46), A(11, 46, 9, 14, 0, -180))],
    'Gerade runter, der Haken zeigt zur Rakete ←.'),
  g('K', 'buchstaben', [L(3, 0, 3, 60), L(25, 0, 4, 32), L(4, 32, 26, 60)],
    'Erst der Stock, dann rechts oben anfangen: zum Stock hin und wieder weg.',
    { alts: [[L(3, 0, 3, 60), L(4, 32, 25, 0), L(4, 32, 26, 60)]] }),
  g('L', 'buchstaben', [L(3, 0, 3, 60, 24, 60)],
    'Runter und dann nach rechts → in Flugrichtung.'),
  g('M', 'buchstaben', [L(3, 60, 3, 0), L(3, 0, 17, 40), L(17, 40, 31, 0), L(31, 0, 31, 60)],
    'Von unten hoch, schräg runter, schräg hoch und wieder runter.',
    { alts: [[L(3, 0, 3, 60), L(3, 0, 17, 40), L(17, 40, 31, 0), L(31, 0, 31, 60)]] }),
  g('N', 'buchstaben', [L(3, 60, 3, 0), L(3, 0, 27, 60), L(27, 60, 27, 0)],
    'Von unten hoch, schräg runter nach rechts ↘ und wieder hoch.',
    { alts: [[L(3, 0, 3, 60), L(3, 0, 27, 60), L(27, 60, 27, 0)]] }),
  g('O', 'buchstaben', bigO(), 'Oben rechts anfangen und links herum ←.'),
  g('P', 'buchstaben', [L(3, 0, 3, 60), S(L(3, 0, 13, 0), A(13, 15, 11, 15, 90, -90), L(13, 30, 3, 30))],
    'Erst der Stock, dann oben der Bauch nach rechts →.'),
  g('Q', 'buchstaben', [...bigO(), L(22, 44, 34, 62)],
    'Ein O und dann der kleine Schwanz nach rechts unten ↘.'),
  g('R', 'buchstaben', [L(3, 0, 3, 60), S(L(3, 0, 13, 0), A(13, 15, 11, 15, 90, -90), L(13, 30, 3, 30)), L(3, 30, 27, 60)],
    'Erst der Stock, dann der Bauch nach rechts → und das Bein.'),
  g('S', 'buchstaben', [S(A(15, 15, 12, 14, 30, 270), A(15, 44.5, 13, 15.5, 90, -150))],
    'Oben rechts anfangen und zuerst nach links ←, wie eine Schlange.'),
  g('T', 'buchstaben', [L(15, 0, 15, 60), L(1, 0, 29, 0)],
    'Erst der Stock von oben, dann das Dach nach rechts →.',
    { alts: [[L(1, 0, 29, 0), L(15, 0, 15, 60)]] }),
  g('U', 'buchstaben', bigU(), 'Runter, unten herum und wieder hoch.'),
  g('V', 'buchstaben', [L(2, 0, 15, 60, 28, 0)], 'Schräg runter und wieder schräg hoch.'),
  g('W', 'buchstaben', [L(1, 0, 9, 60, 17, 2, 25, 60, 33, 0)], 'Runter, hoch, runter, hoch – ohne abzusetzen.'),
  g('X', 'buchstaben', [L(3, 0, 27, 60), L(3, 60, 27, 0)], 'Erst von links oben nach rechts unten ↘, dann von links unten nach rechts oben ↗.'),
  g('Y', 'buchstaben', [L(2, 0, 15, 30), L(15, 30, 28, 0), L(15, 30, 15, 60)], 'Schräg runter zur Mitte, schräg hoch nach rechts, dann der Stiel.',
    { alts: [[L(2, 0, 15, 30), L(28, 0, 15, 30), L(15, 30, 15, 60)]] }),
  g('Z', 'buchstaben', [L(3, 0, 27, 0, 3, 60, 27, 60)],
    'Nach rechts →, schräg zurück, wieder nach rechts →.'),
  g('Ä', 'buchstaben', [...bigA(), D(10, -8), D(20, -8)], 'Ein A mit zwei Pünktchen oben.'),
  g('Ö', 'buchstaben', [...bigO(), D(12, -8), D(24, -8)], 'Ein O mit zwei Pünktchen oben.'),
  g('Ü', 'buchstaben', [...bigU(), D(9, -8), D(21, -8)], 'Ein U mit zwei Pünktchen oben.'),

  // ───────────── Kleinbuchstaben ─────────────
  g('a', 'buchstaben', smallA(), 'Erst der runde Bauch links herum ←, dann der Stock rechts daneben.'),
  g('b', 'buchstaben', [L(3, 0, 3, 60), S(L(3, 40, 5, 38), A(14, 46, 11, 14, 145, -120), L(8.5, 58.1, 3, 60))],
    'Erst der lange Stock, dann der Bauch nach rechts → in Flugrichtung. b: Stock zuerst!', 'd'),
  g('c', 'buchstaben', [A(15, 45, 12, 15, 45, 315)], 'Oben rechts anfangen und links herum ←.'),
  g('d', 'buchstaben', [A(14, 45, 11, 15, 30, 390), L(25, 0, 25, 60)],
    'Erst der Bauch, dann der Stock! d wie Dino: Der Dino hat zuerst einen dicken Bauch.', 'b'),
  g('e', 'buchstaben', [S(L(3, 45, 27, 45), A(15, 45, 12, 15, 0, 315))],
    'Erst nach rechts →, dann links herum ← und unten offen lassen.'),
  g('f', 'buchstaben', [S(A(19, 9, 7, 7, 20, 180), L(12, 9, 12, 60)), L(4, 30, 21, 30)],
    'Oben der Haken links herum ←, gerade runter, dann der Querstrich →.'),
  g('g', 'buchstaben', [A(14, 45, 11, 15, 30, 390), S(L(25, 30, 25, 78), A(15, 78, 10, 10, 0, -180))],
    'Erst der Bauch, dann der Stock in den Keller, der Haken zeigt zur Rakete ←.'),
  g('h', 'buchstaben', [L(3, 0, 3, 60), S(L(3, 60, 3, 42), A(14, 42, 11, 12, 180, 0), L(25, 42, 25, 60))],
    'Erst der lange Stock, dann unten am Stock wieder hoch, ein Bogen nach rechts → und runter.',
    { alts: [[L(3, 0, 3, 60), S(A(14, 42, 11, 12, 180, 0), L(25, 42, 25, 60))]] }),
  g('i', 'buchstaben', [L(10, 30, 10, 60), D(10, 18)], 'Strich runter, dann der Punkt obendrauf.'),
  g('j', 'buchstaben', [S(L(16, 30, 16, 80), A(8, 80, 8, 9, 0, -180)), D(16, 18)],
    'Runter in den Keller, der Haken zeigt zur Rakete ←, dann der Punkt.'),
  g('k', 'buchstaben', [L(3, 0, 3, 60), L(22, 30, 4, 47), L(4, 47, 23, 60)],
    'Erst der lange Stock, dann von rechts zum Stock hin und wieder weg.',
    { alts: [[L(3, 0, 3, 60), L(4, 47, 22, 30), L(4, 47, 23, 60)]] }),
  g('l', 'buchstaben', [S(L(6, 0, 6, 53), A(12, 53, 6, 7, 180, 290))], 'Von ganz oben runter und unten ein kleiner Haken nach rechts →.'),
  g('m', 'buchstaben', [L(3, 30, 3, 60), S(L(3, 60, 3, 40), A(10.5, 40, 7.5, 10, 180, 0), L(18, 40, 18, 60)), S(L(18, 60, 18, 40), A(25.5, 40, 7.5, 10, 180, 0), L(33, 40, 33, 60))],
    'Stock runter, wieder hoch und zwei Bögen nach rechts →.',
    { alts: [[L(3, 30, 3, 60), S(A(10.5, 40, 7.5, 10, 180, 0), L(18, 40, 18, 60)), S(A(25.5, 40, 7.5, 10, 180, 0), L(33, 40, 33, 60))]] }),
  g('n', 'buchstaben', [L(3, 30, 3, 60), S(L(3, 60, 3, 42), A(14, 42, 11, 12, 180, 0), L(25, 42, 25, 60))],
    'Stock runter, am Stock wieder hoch, dann ein Bogen nach rechts →.',
    { alts: [[L(3, 30, 3, 60), S(A(14, 42, 11, 12, 180, 0), L(25, 42, 25, 60))]] }),
  g('o', 'buchstaben', smallO(), 'Oben rechts anfangen und links herum ←.'),
  g('p', 'buchstaben', [L(3, 30, 3, 90), S(L(3, 31, 9.35, 31.9), A(14, 45, 11, 14.5, 115, -125), L(7.7, 56.9, 3, 59))],
    'Erst der Stock in den Keller, dann der Bauch nach rechts →. p: Stock zuerst!', 'q'),
  g('q', 'buchstaben', [A(14, 45, 11, 15, 30, 390), L(25, 30, 25, 90)],
    'Erst der Bauch, dann der Stock in den Keller.', 'p'),
  g('r', 'buchstaben', [L(3, 30, 3, 60), S(L(3, 60, 3, 42), A(13, 42, 10, 12, 180, 40))],
    'Stock runter, am Stock wieder hoch, dann ein kleiner Bogen nach rechts →.',
    { alts: [[L(3, 30, 3, 60), A(13, 42, 10, 12, 180, 40)]] }),
  g('s', 'buchstaben', [S(A(14, 37.5, 9, 7.5, 30, 270), A(14, 52.5, 10, 7.5, 90, -150))],
    'Oben rechts anfangen, zuerst nach links ←, wie eine kleine Schlange.'),
  g('t', 'buchstaben', [S(L(9, 8, 9, 53), A(15, 53, 6, 7, 180, 290)), L(2, 30, 20, 30)],
    'Runter mit kleinem Haken nach rechts →, dann der Querstrich.'),
  g('u', 'buchstaben', smallU(), 'Runter, herum und hoch, dann der Stock rechts runter.', { forms: [smallUCup()] }),
  g('v', 'buchstaben', [L(2, 30, 14, 60, 26, 30)], 'Schräg runter und wieder hoch.'),
  g('w', 'buchstaben', [L(1, 30, 8, 60, 16, 31, 24, 60, 31, 30)], 'Runter, hoch, runter, hoch.'),
  g('x', 'buchstaben', [L(3, 30, 25, 60), L(3, 60, 25, 30)], 'Erst von links oben nach rechts unten ↘, dann von links unten nach rechts oben ↗.',
    { alts: [[L(3, 60, 25, 30), L(3, 30, 25, 60)]] }),
  g('y', 'buchstaben', [L(2, 30, 14, 60), L(26, 30, 8, 90)], 'Kurzer Strich, dann der lange Strich in den Keller.'),
  g('z', 'buchstaben', [L(3, 30, 25, 30, 3, 60, 25, 60)], 'Nach rechts →, schräg zurück, wieder nach rechts →.'),
  g('ä', 'buchstaben', [...smallA(), D(9, 20), D(20, 20)], 'Ein a mit zwei Pünktchen.'),
  g('ö', 'buchstaben', [...smallO(), D(10, 20), D(20, 20)], 'Ein o mit zwei Pünktchen.'),
  g('ü', 'buchstaben', [...smallU(), D(8, 20), D(20, 20)], 'Ein u mit zwei Pünktchen.', { forms: [[...smallUCup(), D(8, 20), D(20, 20)]] }),
  g('ß', 'buchstaben', [S(L(3, 75, 3, 12), A(12, 12, 9, 11, 180, -90)), A(12, 40, 12, 17, 90, -120)],
    'Von ganz unten hoch, oben ein Bogen, dann der große Bauch nach rechts →.'),
];

export const GLYPH_MAP = new Map(GLYPHS.map((gl) => [gl.char, gl]));
export const byGroup = (group: Group) => GLYPHS.filter((gl) => gl.group === group);

/**
 * Lerneinheiten: Ziffern einzeln, Buchstaben als Paar aus großem und kleinem Buchstaben
 * (wie in der Schule, z. B. [A, a]). ß hat kein Großbuchstaben-Paar.
 */
export const UNITS: Glyph[][] = [
  ...byGroup('ziffern').map((g) => [g]),
  ...byGroup('buchstaben')
    .filter((g) => g.char === g.char.toLowerCase())
    .map((low) => [GLYPH_MAP.get(low.char.toUpperCase()), low].filter((g): g is Glyph => !!g)),
];
export const unitsOf = (group: Group) => UNITS.filter((u) => u[0].group === group);
/**
 * Reihenfolge der Buchstabeneinführung in der Fibel PASSWORT LUPE (Westermann, © 2019,
 * Inhaltsverzeichnis Fibel S. 3–4 / Arbeitshefte A und B DS). Buchstabengruppen wie Ei, Au, Sch,
 * St, Pf werden nicht als eigene Zeichen geübt; Qu steht für Q.
 */
export const LUPE_ORDER = ['L', 'U', 'M', 'A', 'E', 'S', 'N', 'O', 'T', 'R', 'I', 'W', 'D', 'H', 'B', 'F',
  'K', 'P', 'Ü', 'Z', 'G', 'Ö', 'J', 'ß', 'Ä', 'Q', 'V', 'X', 'Y', 'C'];

/** Buchstaben-Einheiten in Fibel-Reihenfolge. */
export const letterUnitsInCourseOrder = (): Glyph[][] =>
  LUPE_ORDER.map((c) => UNITS.find((u) => u[0].char === c)!).filter(Boolean);

/** Die Einheit, zu der ein Zeichen gehört (z. B. b → [B, b]). */
export const unitOf = (gl: Glyph) => UNITS.find((u) => u.includes(gl)) ?? [gl];

export const GROUP_INFO: Record<Group, { name: string; planet: string; color: string }> = {
  ziffern: { name: 'Zahlen-Planet', planet: '🪐', color: '#f4a259' },
  buchstaben: { name: 'Buchstaben-Planet', planet: '🌍', color: '#4cc9f0' },
};

/** Anlautwörter der Buchstabentabelle von PASSWORT LUPE (so kennt das Kind die Buchstaben). */
export const ANLAUT: Record<string, [string, string]> = {
  a: ['Ameise', '🐜'], b: ['Birne', '🍐'], c: ['Computer', '💻'], d: ['Dose', '🥫'], e: ['Esel', '🫏'],
  f: ['Feder', '🪶'], g: ['Gabel', '🍴'], h: ['Hose', '👖'], i: ['Insel', '🏝️'], j: ['Jacke', '🧥'],
  k: ['Kuchen', '🍰'], l: ['Lupe', '🔍'], m: ['Maler', '🧑‍🎨'], n: ['Nase', '👃'], o: ['Oma', '👵'],
  p: ['Pinsel', '🖌️'], q: ['Qualle', '🪼'], r: ['Rutsche', '🛝'], s: ['Sonne', '☀️'], t: ['Tube', '🧴'],
  u: ['Ufo', '🛸'], v: ['Vogel', '🐦'], w: ['Wolke', '☁️'], x: ['Xylophon', '🎶'], y: ['Yak', '🦬'],
  z: ['Ziege', '🐐'], ä: ['Äpfel', '🍎'], ö: ['Öl', '🛢️'], ü: ['Überholverbot', '🚫'], ß: ['Straße', '🛣️'],
};

const ZAHLWORT = ['Null', 'Eins', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun'];

/** Gesprochene / angezeigte Bezeichnung, z. B. „das kleine b wie Ball“. */
export function describe(gl: Glyph): { spoken: string; emoji: string; word: string } {
  if (gl.group === 'ziffern') {
    const n = Number(gl.char);
    return { spoken: `die ${ZAHLWORT[n]}`, emoji: n === 0 ? '🕳️' : '⭐'.repeat(n), word: ZAHLWORT[n] };
  }
  const low = gl.char.toLowerCase();
  const [word, emoji] = ANLAUT[low] ?? ['', ''];
  const size = gl.char === gl.char.toUpperCase() ? 'große' : 'kleine';
  const name = low === 'ß' ? 'scharfe S' : `${size} ${gl.char.toUpperCase()}`;
  return { spoken: `das ${name}${word ? ` wie ${word}` : ''}`, emoji, word };
}

/** Kurze Bezeichnung für Rückmeldungen: „ein kleines a“, „ein großes N“, „eine Fünf“. */
export function shortName(gl: Glyph): string {
  if (gl.group === 'ziffern') return `eine ${ZAHLWORT[Number(gl.char)]}`;
  if (gl.char === 'ß') return 'ein scharfes S';
  return gl.char === gl.char.toUpperCase() ? `ein großes ${gl.char}` : `ein kleines ${gl.char}`;
}
export const zahlwort = (n: number) => (n === 10 ? 'Zehn' : ZAHLWORT[n]);

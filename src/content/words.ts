/*
 * Wörter für die Wörter-Werkstatt. Ein Wort erscheint nur, wenn alle seine Buchstaben
 * freigeschaltet sind. Enthält es eine Buchstabengruppe (Au, Ei, Eu, Sch, St …), die die Fibel
 * erst später einführt, nennt `nach` den Buchstaben, nach dem diese Gruppe in PASSWORT LUPE kommt.
 */
import { GLYPH_MAP, LUPE_ORDER } from '../glyphs/glyphs';
import type { Glyph } from '../glyphs/types';
import { isUnlocked } from '../state/progress';

export interface Word { word: string; emoji: string; syllables: string; nach?: string }

export const WORDS: Word[] = [
  // ab L U M A E S N O T
  { word: 'Mama', emoji: '👩', syllables: 'Ma-ma' },
  { word: 'Oma', emoji: '👵', syllables: 'O-ma' },
  { word: 'Lama', emoji: '🦙', syllables: 'La-ma' },
  { word: 'Nase', emoji: '👃', syllables: 'Na-se' },
  { word: 'Ente', emoji: '🦆', syllables: 'En-te' },
  { word: 'Tomate', emoji: '🍅', syllables: 'To-ma-te' },
  { word: 'Tasse', emoji: '☕', syllables: 'Tas-se' },
  { word: 'Salat', emoji: '🥗', syllables: 'Sa-lat' },
  { word: 'Melone', emoji: '🍈', syllables: 'Me-lo-ne' },
  { word: 'Sonne', emoji: '☀️', syllables: 'Son-ne' },
  { word: 'Nest', emoji: '🪺', syllables: 'Nest' },
  { word: 'Esel', emoji: '🫏', syllables: 'E-sel' },
  { word: 'Mantel', emoji: '🧥', syllables: 'Man-tel' },
  { word: 'Nuss', emoji: '🥜', syllables: 'Nuss' },
  { word: 'Tunnel', emoji: '🚇', syllables: 'Tun-nel' },
  { word: 'Lamm', emoji: '🐑', syllables: 'Lamm' },
  // R I W D H B F
  { word: 'Rose', emoji: '🌹', syllables: 'Ro-se' },
  { word: 'Roller', emoji: '🛴', syllables: 'Rol-ler' },
  { word: 'Insel', emoji: '🏝️', syllables: 'In-sel' },
  { word: 'Wal', emoji: '🐳', syllables: 'Wal' },
  { word: 'Wolle', emoji: '🧶', syllables: 'Wol-le' },
  { word: 'Dose', emoji: '🥫', syllables: 'Do-se' },
  { word: 'Dino', emoji: '🦕', syllables: 'Di-no' },
  { word: 'Hose', emoji: '👖', syllables: 'Ho-se' },
  { word: 'Hut', emoji: '👒', syllables: 'Hut' },
  { word: 'Hase', emoji: '🐇', syllables: 'Ha-se' },
  { word: 'Hund', emoji: '🐶', syllables: 'Hund' },
  { word: 'Ball', emoji: '⚽', syllables: 'Ball' },
  { word: 'Banane', emoji: '🍌', syllables: 'Ba-na-ne' },
  { word: 'Bus', emoji: '🚌', syllables: 'Bus' },
  { word: 'Blume', emoji: '🌸', syllables: 'Blu-me' },
  { word: 'Feder', emoji: '🪶', syllables: 'Fe-der' },
  { word: 'Ei', emoji: '🥚', syllables: 'Ei', nach: 'D' },
  { word: 'Eis', emoji: '🍦', syllables: 'Eis', nach: 'D' },
  { word: 'Biene', emoji: '🐝', syllables: 'Bie-ne' },
  // Au K Sch P Ü Z
  { word: 'Maus', emoji: '🐭', syllables: 'Maus', nach: 'F' },
  { word: 'Auto', emoji: '🚗', syllables: 'Au-to', nach: 'F' },
  { word: 'Rakete', emoji: '🚀', syllables: 'Ra-ke-te' },
  { word: 'Kamel', emoji: '🐫', syllables: 'Ka-mel' },
  { word: 'Kuh', emoji: '🐮', syllables: 'Kuh' },
  { word: 'Krone', emoji: '👑', syllables: 'Kro-ne' },
  { word: 'Kiwi', emoji: '🥝', syllables: 'Ki-wi' },
  { word: 'Wolke', emoji: '☁️', syllables: 'Wol-ke' },
  { word: 'Fisch', emoji: '🐟', syllables: 'Fisch', nach: 'K' },
  { word: 'Opa', emoji: '👴', syllables: 'O-pa' },
  { word: 'Pilz', emoji: '🍄', syllables: 'Pilz' },
  { word: 'Pinsel', emoji: '🖌️', syllables: 'Pin-sel' },
  { word: 'Tür', emoji: '🚪', syllables: 'Tür' },
  { word: 'Zebra', emoji: '🦓', syllables: 'Ze-bra' },
  { word: 'Zelt', emoji: '⛺', syllables: 'Zelt' },
  { word: 'Kerze', emoji: '🕯️', syllables: 'Ker-ze' },
  // G Eu ch Ö J ß Ä …
  { word: 'Igel', emoji: '🦔', syllables: 'I-gel' },
  { word: 'Gabel', emoji: '🍴', syllables: 'Ga-bel' },
  { word: 'Gurke', emoji: '🥒', syllables: 'Gur-ke' },
  { word: 'Eule', emoji: '🦉', syllables: 'Eu-le', nach: 'G' },
  { word: 'Löwe', emoji: '🦁', syllables: 'Lö-we' },
  { word: 'Jojo', emoji: '🪀', syllables: 'Jo-jo' },
  { word: 'Fuß', emoji: '🦶', syllables: 'Fuß' },
  { word: 'Käse', emoji: '🧀', syllables: 'Kä-se' },
  { word: 'Stern', emoji: '⭐', syllables: 'Stern', nach: 'Ä' },
  { word: 'Vogel', emoji: '🐦', syllables: 'Vo-gel' },
  { word: 'Taxi', emoji: '🚕', syllables: 'Ta-xi' },
];

/** Glyphen eines Worts: erster Buchstabe groß (Namenwort), Rest klein. */
function glyphsOf(w: Word): Glyph[] | null {
  const out: Glyph[] = [];
  for (const [i, ch] of [...w.word].entries()) {
    const g = GLYPH_MAP.get(i === 0 ? ch.toUpperCase() : ch.toLowerCase());
    if (!g) return null;
    out.push(g);
  }
  return out;
}

/** Wörter, deren Buchstaben (und ggf. Buchstabengruppen) schon dran waren. */
export function availableWords(): { w: Word; glyphs: Glyph[] }[] {
  const unlockedLetters = new Set(LUPE_ORDER.filter((c) => GLYPH_MAP.get(c) && isUnlocked(GLYPH_MAP.get(c)!)));
  return WORDS.map((w) => ({ w, glyphs: glyphsOf(w) }))
    .filter((x): x is { w: Word; glyphs: Glyph[] } => !!x.glyphs && x.glyphs.every(isUnlocked))
    .filter((x) => !x.w.nach || unlockedLetters.has(x.w.nach));
}

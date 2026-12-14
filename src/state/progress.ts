import { applyBackup, makeBackup, type Backup, type BackupKind } from './backup';
import { GLYPHS, LUPE_ORDER, UNITS } from '../glyphs/glyphs';
import type { Glyph, Group } from '../glyphs/types';

export interface CharStats {
  tries: number;
  ok: number;
  mirrored: number;
  order: number;
  direction: number;
  /** Beste Sternzahl 0–3. */
  stars: number;
  /** „Baustellen-Wert“: steigt beim Spiegeln/Fehlern, sinkt bei Erfolg. Steuert die Wiederholung. */
  trouble: number;
  last: number;
}

/** Tagesprotokoll für den Lernverlauf im Elternbereich. */
export interface DayLog {
  /** Frei geschriebene Versuche und wie sie ausgingen. */
  tries: number;
  ok: number;
  mirrored: number;
  order: number;
  direction: number;
  /** Übungszeit in ms. */
  ms: number;
  /** An diesem Tag verdiente Sterne. */
  stars: number;
  /** Stand am Ende des Tages: Zeichen mit 3 Sternen / Zeichen, die gerade Baustelle sind. */
  mastered: number;
  trouble: number;
}

export type Tolerance = 'leicht' | 'normal' | 'streng';

export interface Settings {
  tolerance: Tolerance;
  speech: boolean;
  sound: boolean;
  /** Veraltet: früher Gruppen-Schalter. Wird beim Laden in `locked` übernommen. */
  groups?: Record<string, boolean>;
  /** Zeichen, die noch nicht dran waren und deshalb nicht geübt werden (Elternbereich). */
  locked: string[];
  /** Name der gewählten Systemstimme ('' = automatisch). */
  voiceName: string;
  /** Übungszeit pro Tag in Minuten (0 = unbegrenzt). */
  dailyLimit: number;
  /** Mission: die schwächste Station gelegentlich als Zusatzrunde wiederholen. */
  repeatWeak: boolean;
  /** Schriftgröße im Schreibbereich: Höhe eines Großbuchstabens in Pixeln (0 = so groß wie möglich). */
  writeSize: number;
}

interface Save {
  v: 1;
  stats: Record<string, CharStats>;
  totalStars: number;
  pen: string;
  settings: Settings;
  voices: string[];
  /** Selbst aufgenommene Laute, Schlüssel ist der kleine Buchstabe. */
  sounds?: Record<string, string>;
  detectiveBest: number;
  /** Heute verbrauchte Übungszeit. */
  usage?: { day: string; ms: number; extra?: number };
  /** Lernverlauf: ein Eintrag je Übungstag, Schlüssel JJJJ-MM-TT. */
  days?: Record<string, DayLog>;
  /** Mission: wie viele Stationen schon geschafft sind (bestimmt, welche als Nächstes kommt). */
  missionStep?: number;
  stations?: Record<string, number[]>;
  lastStation?: string;
  sinceExtra?: number;
  /** Sternestand, ab dem die Sticker nach dem ersten Album gezählt werden. */
  bonusFrom?: number;
}

const KEY = 'schreibonaut.v1';

/** Stand laut Elternbrief (Nov. 2026): Buchstaben bis einschließlich T, alle Ziffern. */
const LEARNED_UNTIL = 'T';
function initialLocked(): string[] {
  const later = LUPE_ORDER.slice(LUPE_ORDER.indexOf(LEARNED_UNTIL) + 1);
  return UNITS.filter((u) => later.includes(u[0].char)).flat().map((g) => g.char);
}

const defaults = (): Save => ({
  v: 1,
  stats: {},
  totalStars: 0,
  pen: 'stern',
  settings: { tolerance: 'normal', speech: true, sound: true, voiceName: '', locked: initialLocked(), dailyLimit: 0, repeatWeak: true, writeSize: 0 },
  voices: [],
  detectiveBest: 0,
});

let data: Save = load();

function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Save;
      const def = defaults();
      const settings: Settings = { ...def.settings, ...d.settings };
      // Alte Gruppen-Schalter (ziffern/gross/klein/buchstaben) in gesperrte Zeichen umwandeln.
      const old = settings.groups;
      if (old) {
        const off = (g: Group) => (g === 'ziffern' ? old.ziffern === false : old.buchstaben === false || (old.gross === false && old.klein === false));
        settings.locked = [...new Set([...(settings.locked ?? []), ...GLYPHS.filter((gl) => off(gl.group)).map((gl) => gl.char)])];
        delete settings.groups;
      }
      return { ...def, ...d, settings };
    }
  } catch { /* privater Modus o. Ä. */ }
  return defaults();
}

function persist(): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; /* voll / gesperrt */ }
}

export const settings = () => data.settings;
export function updateSettings(p: Partial<Settings>) { data.settings = { ...data.settings, ...p }; persist(); }
export const toleranceFactor = () => ({ leicht: 1.35, normal: 1, streng: 0.8 })[data.settings.tolerance];

export function stats(char: string): CharStats {
  return data.stats[char] ?? { tries: 0, ok: 0, mirrored: 0, order: 0, direction: 0, stars: 0, trouble: 0, last: 0 };
}
export const allStats = () => data.stats;

// ── Lernverlauf ──
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function snapshot() {
  const all = Object.values(data.stats);
  return { mastered: all.filter((s) => s.stars >= 3).length, trouble: all.filter((s) => s.trouble >= 2).length };
}
/** Eintrag für heute (wird bei Bedarf angelegt). */
function day(): DayLog {
  const days = (data.days ??= {});
  return (days[dayKey()] ??= { tries: 0, ok: 0, mirrored: 0, order: 0, direction: 0, ms: 0, stars: 0, ...snapshot() });
}
export const dayLogs = (): Record<string, DayLog> => data.days ?? {};

export type Outcome = 'ok' | 'mirrored' | 'upsideDown' | 'order' | 'direction' | 'unclear';

/**
 * Ergebnis eines Versuchs festhalten. `written = false` für Fehler, bei denen nichts geschrieben
 * wurde (Spiegel-Detektiv): Sie zählen fürs Zeichen, aber nicht in die Tagesquote im Lernverlauf.
 */
export function record(char: string, outcome: Outcome, written = true) {
  const s = { ...stats(char) };
  s.tries++;
  s.last = Date.now();
  switch (outcome) {
    case 'ok': s.ok++; s.trouble = Math.max(0, s.trouble - 1); break;
    case 'mirrored': case 'upsideDown': s.mirrored++; s.trouble += 3; break;
    case 'order': s.order++; s.trouble += 1.5; break;
    case 'direction': s.direction++; s.trouble += 1.5; break;
    case 'unclear': s.trouble += 0.5; break;
  }
  s.trouble = Math.min(s.trouble, 12);
  data.stats[char] = s;
  const d = day();
  if (written) {
    d.tries++;
    if (outcome === 'ok') d.ok++;
    else if (outcome === 'mirrored' || outcome === 'upsideDown') d.mirrored++;
    else if (outcome === 'order') d.order++;
    else if (outcome === 'direction') d.direction++;
  }
  Object.assign(d, snapshot());
  persist();
}

export function awardStars(char: string, n: number) {
  const s = { ...stats(char) };
  s.stars = Math.max(s.stars, n);
  data.stats[char] = s;
  data.totalStars += n;
  Object.assign(day(), snapshot()).stars += n;
  persist();
}
export const totalStars = () => data.totalStars;
export function addStars(n: number) { data.totalStars += n; day().stars += n; persist(); }

// ── Mission: Stationen reihum ──
/** Laufende Mission: Station und ihr Schritt in der Reihenfolge (`step: null` = Zusatzrunde). */
let pendingMission: { id: string; step: number | null } | null = null;
export const missionStep = () => data.missionStep ?? 0;
/** Die letzten Ergebnisse je Station (Anteil fehlerfreier Runden, 0–1), neuestes zuletzt. */
export const stationScores = (): Record<string, number[]> => data.stations ?? {};
export const lastStation = () => data.lastStation ?? null;
/** Reguläre Stationen seit der letzten Zusatzrunde. */
export const sinceExtra = () => data.sinceExtra ?? 0;
/** Eine Mission beginnt (`null`: keine läuft – z. B. zurück auf dem Startbildschirm). */
export function beginMission(m: { id: string; step: number | null } | null) {
  pendingMission = m;
  // Eine Zusatzrunde gilt schon mit dem Start als angeboten: Wird sie abgebrochen, verfällt sie.
  if (m && m.step === null) { data.sinceExtra = 0; persist(); }
}
/**
 * Station geschafft: Ergebnis merken, beim nächsten Mal kommt die nächste dran.
 * Ohne laufende Mission (Spiel direkt über die Kachel gestartet) passiert nichts.
 */
export function completeMission(score: number) {
  if (!pendingMission) return;
  const { id, step } = pendingMission;
  pendingMission = null;
  data.stations = { ...data.stations, [id]: [...(data.stations?.[id] ?? []), Math.max(0, Math.min(1, score))].slice(-3) };
  data.lastStation = id;
  if (step !== null) { data.missionStep = step + 1; data.sinceExtra = sinceExtra() + 1; }
  persist();
}

// ── Belohnungen ──
export interface Pen { id: string; name: string; emoji: string; cost: number }
export const PENS: Pen[] = [
  { id: 'stern', name: 'Sternenstaub', emoji: '✨', cost: 0 },
  { id: 'regenbogen', name: 'Regenbogen', emoji: '🌈', cost: 10 },
  { id: 'feuer', name: 'Raketenfeuer', emoji: '🔥', cost: 30 },
  { id: 'komet', name: 'Komet', emoji: '☄️', cost: 60 },
  { id: 'laser', name: 'Laser', emoji: '💚', cost: 100 },
  { id: 'galaxie', name: 'Galaxie', emoji: '🌌', cost: 160 },
];
/** Erstes Album (Weltraum) und zweites Album (Abenteuer), in der Reihenfolge, in der sie verdient werden. */
export const ALBUMS: { name: string; stickers: string[] }[] = [
  { name: '🚀 Weltraum', stickers: ['🪐', '🌍', '🌙', '⭐', '☄️', '👽', '🛸', '🛰️', '👩‍🚀', '🌞', '🌟', '🌌', '🔭', '🌕', '👾', '🚀', '🌠', '🧑‍🚀', '🌑', '💫', '🌈', '🦄', '🐉', '🤖', '🏆', '👑', '💎', '🎆', '🐙', '🦖'] },
  { name: '🗺️ Abenteuer', stickers: ['🦁', '🐯', '🐼', '🦊', '🐬', '🦈', '🐳', '🦉', '🦋', '🐢', '🦕', '🐲', '🧙', '🧚', '🏰', '⚔️', '🛡️', '🏴‍☠️', '🗝️', '🧭', '🎈', '🎨', '⚽', '🏀', '🎸', '🚂', '🚒', '🚁', '🏎️', '🎁'] },
];
export const STICKERS = ALBUMS.flatMap((a) => a.stickers);
const FIRST_ALBUM = ALBUMS[0].stickers.length;
export const STARS_PER_STICKER = 8;

export const currentPen = () => data.pen;
export function setPen(id: string) { data.pen = id; persist(); }
export const penUnlocked = (p: Pen) => data.totalStars >= p.cost;
/**
 * Wie viele Sticker es für `total` Sterne gibt. Das erste Album füllt sich ab dem ersten Stern. Die
 * Sticker danach zählen erst ab `bonusFrom` – dem Sternestand, als das zweite Album dazukam –,
 * damit ein Kind mit vielen Sternen sie nicht alle auf einmal bekommt, sondern neu verdient.
 */
export function stickersFor(total: number, bonusFrom: number): { count: number; toNext: number } {
  const first = FIRST_ALBUM * STARS_PER_STICKER;
  const earned = total < first
    ? Math.floor(total / STARS_PER_STICKER)
    : FIRST_ALBUM + Math.floor((total - Math.max(first, bonusFrom)) / STARS_PER_STICKER);
  const base = total < first ? 0 : Math.max(first, bonusFrom);
  return { count: Math.min(STICKERS.length, earned), toNext: STARS_PER_STICKER - ((total - base) % STARS_PER_STICKER) };
}
/** Sternestand, ab dem die Sticker nach dem ersten Album zählen (wird beim ersten Bedarf festgehalten). */
function bonusFrom(): number {
  if (data.bonusFrom === undefined) { data.bonusFrom = Math.max(FIRST_ALBUM * STARS_PER_STICKER, data.totalStars); persist(); }
  return data.bonusFrom;
}
export const stickerCount = () => stickersFor(data.totalStars, bonusFrom()).count;
export const starsToNextSticker = () => stickersFor(data.totalStars, bonusFrom()).toNext;

// ── Stimme der Eltern ──
export const voices = () => data.voices;
export function setVoices(v: string[]) { data.voices = v; persist(); }
export const sounds = (): Record<string, string> => data.sounds ?? {};
/** Aufnahme für einen Laut speichern (`null` löscht sie). `false`, wenn der Speicher voll ist. */
export function setSound(c: string, url: string | null): boolean {
  const all = { ...sounds() };
  if (url) all[c] = url; else delete all[c];
  const before = data.sounds;
  data.sounds = all;
  if (persist()) return true;
  data.sounds = before;
  return false;
}

export const detectiveBest = () => data.detectiveBest;
export function setDetectiveBest(n: number) { data.detectiveBest = Math.max(data.detectiveBest, n); persist(); }

// ── Sichern & Übertragen ──
export const exportBackup = (kind: BackupKind): Backup => makeBackup(kind, data);
/** Eingelesene Datei übernehmen. `false`, wenn der Speicher dafür nicht reicht (dann bleibt alles beim Alten). */
export function importBackup(b: Backup): boolean {
  const before = data;
  data = applyBackup(data, defaults(), b);
  if (persist()) return true;
  data = before;
  return false;
}

export function resetAll() { const s = data.settings; data = defaults(); data.settings = s; persist(); }

// ── Wiederholung ──
export const isUnlocked = (g: Glyph) => !data.settings.locked.includes(g.char);
export function enabled(glyphs: Glyph[]): Glyph[] {
  return glyphs.filter(isUnlocked);
}
/** Lerneinheit (z. B. [A, a]) frei- oder wegschalten. */
export function setUnitUnlocked(unit: Glyph[], on: boolean) {
  const chars = unit.map((g) => g.char);
  const rest = data.settings.locked.filter((c) => !chars.includes(c));
  updateSettings({ locked: on ? rest : [...rest, ...chars] });
}

/** Zeichen, die gerade oft gespiegelt oder falsch geschrieben werden. */
export function troubleGlyphs(glyphs: Glyph[]): Glyph[] {
  return enabled(glyphs).filter((g) => stats(g.char).trouble >= 2).sort((a, b) => stats(b.char).trouble - stats(a.char).trouble);
}

/** Gewicht für die Wiederholung: Baustellen und neue Zeichen kommen öfter dran. */
function weight(g: Glyph) {
  const s = stats(g.char);
  return 1 + s.trouble * 2 + (s.tries === 0 ? 1.5 : 0) + (3 - s.stars) * 0.5;
}

/** Gewichtete Auswahl von n Lerneinheiten (Buchstaben-Paare bleiben zusammen). */
export function pickUnits(units: Glyph[][], n: number): Glyph[] {
  return pickWeighted(units.filter((u) => u.every(isUnlocked)).map((u) => ({ g: u, w: Math.max(...u.map(weight)) })), n).flat();
}

/** Gewichtete Zufallsauswahl einzelner Zeichen. */
export function pickMix(glyphs: Glyph[], n: number): Glyph[] {
  return pickWeighted(enabled(glyphs).map((g) => ({ g, w: weight(g) })), n);
}

function pickWeighted<T>(pool: { g: T; w: number }[], n: number): T[] {
  const out: T[] = [];
  while (out.length < n && pool.length) {
    const sum = pool.reduce((a, p) => a + p.w, 0);
    let r = Math.random() * sum;
    const i = pool.findIndex((p) => (r -= p.w) <= 0);
    out.push(pool.splice(i < 0 ? 0 : i, 1)[0].g);
  }
  return out;
}

// ── Übungszeit pro Tag ──
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const usage = () => (data.usage?.day === today() ? data.usage : { day: today(), ms: 0, extra: 0 });
/** Heute verbrauchte Zeit in ms (an einem neuen Tag automatisch 0). */
export const usedToday = () => usage().ms;
export function addUsage(ms: number, save: boolean) {
  const u = usage();
  data.usage = { ...u, ms: u.ms + ms };
  if (ms > 0) day().ms += ms;
  if (save) persist();
}
/** Verbleibende Zeit in ms, `Infinity` ohne Begrenzung. */
export function remainingToday(): number {
  const lim = data.settings.dailyLimit;
  const u = usage();
  return lim > 0 ? Math.max(0, lim * 60000 + (u.extra ?? 0) - u.ms) : Infinity;
}
/** Eltern: heute Zeit dazugeben; `Infinity` gibt wieder die volle Tageszeit. */
export function giveTime(ms: number) {
  const u = usage();
  const add = ms === Infinity ? data.settings.dailyLimit * 60000 - remainingToday() : ms;
  const extra = (u.extra ?? 0) + Math.max(0, add);
  data.usage = { ...u, extra };
  persist();
}

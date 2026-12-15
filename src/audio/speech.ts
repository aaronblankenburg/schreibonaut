import { play, prepare, setClipLogger } from './clips';
import { ANLAUT } from '../glyphs/glyphs';
import { settings, sounds, voices } from '../state/progress';

/*
 * Alles, was gesprochen wird – Sprachausgabe und die aufgenommenen Lobsätze der Eltern –,
 * läuft über dieses Modul, damit nie zwei Stimmen gleichzeitig sprechen.
 */
let stopCurrent: (() => void) | null = null;

/** Laufende Aufnahme anhalten. */
function stopClip() {
  const stop = stopCurrent;
  stopCurrent = null;
  stop?.();
}

/** Eine Aufnahme abspielen; erfüllt, wenn sie zu Ende ist (oder abgebrochen wurde). */
export function playClip(url: string): Promise<void> {
  stopSpeaking();
  return runClip(url);
}

function runClip(url: string): Promise<void> {
  return new Promise((resolve) => {
    const stop = play(url, () => {
      if (stopCurrent === stop) stopCurrent = null;
      resolve();
    });
    stopCurrent = stop;
  });
}

const PRAISE = ['Super!', 'Raketenstark!', 'Klasse gemacht!', 'Spitze!', 'Wow, genau richtig!', 'Toll, das sieht prima aus!', 'Du bist ein echter Schreibonaut!', 'Volltreffer!'];

/** Loben: oft mit der aufgenommenen Stimme der Eltern, sonst per Sprachausgabe. Gibt den Text zurück. */
export async function praise(onText?: (text: string) => void): Promise<void> {
  const v = voices();
  const text = PRAISE[Math.floor(Math.random() * PRAISE.length)];
  onText?.(text);
  if (v.length && Math.random() < 0.6) return playClip(v[Math.floor(Math.random() * v.length)]);
  return say(text);
}

/** Bewertung: natürliche/neuronale Stimmen zuerst. */
function score(v: SpeechSynthesisVoice): number {
  const n = v.name.toLowerCase();
  let s = 0;
  if (/natural|neural|premium|enhanced|erweitert|wavenet/.test(n)) s += 4;
  if (n.includes('google')) s += 2;
  if (v.lang === 'de-DE') s += 1;
  return s;
}

/**
 * Deutsche Stimmen, die auf dem Gerät selbst laufen, die besten zuerst. Online-Stimmen, bei denen
 * der Text an einen Dienst geschickt würde, bleiben aus Datenschutzgründen außen vor.
 */
export function germanVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const now = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().replace('_', '-').startsWith('de')).sort((a, b) => score(b) - score(a));
  // Manche Geräte (Android) melden zwischendurch gar keine Stimmen – dann gilt die zuletzt bekannte Liste.
  if (now.length) known = now;
  return known;
}
let known: SpeechSynthesisVoice[] = [];

/** Stimme für die nächste Ansage; wartet kurz, falls das Gerät seine Stimmen noch nicht gemeldet hat. */
async function voiceSoon(): Promise<SpeechSynthesisVoice | null> {
  for (let i = 0; i < 8; i++) {
    const v = currentVoice();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}

/** Wie viele Stimmen das Gerät gerade meldet – fürs Protokoll. */
function voiceCounts(): string {
  const all = speechSynthesis.getVoices();
  const de = all.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('de'));
  return `Stimmen insgesamt ${all.length}, deutsch ${de.length}, davon auf dem Gerät ${de.filter((v) => v.localService).length}`;
}

function currentVoice(): SpeechSynthesisVoice | null {
  const all = germanVoices();
  return all.find((v) => v.name === settings().voiceName) ?? all[0] ?? null;
}

/** Stimmen werden in manchen Browsern erst später geladen. */
export function onVoicesChanged(cb: () => void) {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', cb);
}

/*
 * Einzeln stehende Buchstaben: Eine Sprachausgabe kann keinen Laut ohne Vokal sprechen – aus „nnnn“
 * macht sie „en en en“. Deshalb wird ein Mitlaut mit seinem Anlautwort angesagt („N wie Nase“),
 * so wie in der Buchstabentabelle der Schule. Haben die Eltern den Laut selbst aufgenommen (das geht
 * auch für Selbstlaute), wird an der Stelle die Aufnahme abgespielt.
 */
export const LAUT_BUCHSTABEN = [...'abcdefghijklmnopqrstuvwxyzäöüß'];
const SINGLE_LETTER = /(^|[^\p{L}\p{N}])([a-zäöüß])(?![\p{L}\p{N}])/giu;
const VOWEL = /[aeiouäöü]/;

export type Piece = string | { sound: string };

/**
 * Zerlegt den Text in Sprechtext und Aufnahmen. Pfeile und Emojis fallen weg; ein einzelner Mitlaut
 * wird zur Aufnahme, falls `recorded` ihn kennt, sonst bekommt er sein Anlautwort dazu.
 */
export function pieces(text: string, recorded: (c: string) => boolean = () => false): Piece[] {
  const clean = text.replace(/[←→↘↙↑↓]/g, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim();
  const out: Piece[] = [];
  let buf = '', pos = 0;
  for (const m of clean.matchAll(SINGLE_LETTER)) {
    const at = m.index! + m[1].length, end = at + m[2].length;
    const before = clean.slice(pos, at), rest = clean.slice(end);
    // „das scharfe S“ meint das ß.
    const c = /scharfes? $/i.test(clean.slice(0, at)) ? 'ß' : m[2].toLowerCase();
    buf += before;
    pos = end;
    // Eine Silbe aus einem Buchstaben („O – ma“) ist kein einzelner Buchstabe.
    if (/– $/.test(clean.slice(0, at)) || /^ –/.test(rest)) buf += m[2];
    else if (recorded(c)) {
      if (/[\p{L}\p{N}]/u.test(buf)) out.push(buf.trim());
      out.push({ sound: c });
      buf = '';
    } else {
      // Selbstlaute spricht die Stimme richtig aus, sie brauchen kein Anlautwort.
      const word = VOWEL.test(c) ? '' : ANLAUT[c]?.[0];
      buf += m[2] + (word && !/^ wie /.test(rest) ? ` wie ${word}` : '');
    }
  }
  buf += clean.slice(pos);
  if (/[\p{L}\p{N}]/u.test(buf)) out.push(buf.trim());
  return out;
}

/** Text so, wie ihn die Sprachausgabe ohne Aufnahmen spricht. */
export const spoken = (text: string): string => pieces(text).filter((p): p is string => typeof p === 'string').join(' ');

/** Zählt hoch, sobald etwas Neues gesprochen oder alles angehalten wird – beendet laufende Ansagen. */
let turn = 0;

/** Protokoll der letzten Ansagen und Aufnahmen – zur Fehlersuche (in der Konsole: `__speechLog()`). */
const log: string[] = [];
function note(what: string) {
  const d = new Date();
  log.push(`${d.toTimeString().slice(0, 8)}.${String(d.getMilliseconds()).padStart(3, '0')} ${what}`);
  if (log.length > 80) log.shift();
}
setClipLogger(note);
if (typeof window !== 'undefined') (window as unknown as { __speechLog: () => string[] }).__speechLog = () => log;

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function utter(text: string): Promise<void> {
  const mine = turn;
  const short = text.length > 28 ? `${text.slice(0, 28)}…` : text;
  // Ohne lokale deutsche Stimme lieber stumm bleiben, als den Browser eine Online-Stimme wählen zu lassen.
  const voice = await voiceSoon();
  if (!voice) { note(`keine Stimme (${voiceCounts()}): „${short}“`); return; }
  if (turn !== mine) return;
  return new Promise((resolve) => {
    let finished = false, started = false;
    const done = (why: string) => {
      if (finished) return;
      finished = true;
      note(`${why}: „${short}“`);
      resolve();
    };
    const speak = () => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.voice = voice;
      u.rate = 0.92;
      u.pitch = 1.1;
      u.onstart = () => { started = true; note(`spricht: „${short}“`); };
      u.onend = () => done(started ? 'fertig' : 'fertig ohne Start');
      u.onerror = (e) => done(`Fehler ${e.error}`);
      // Manche Browser bleiben nach einer Unterbrechung im Pause-Zustand hängen.
      if (speechSynthesis.paused) speechSynthesis.resume();
      speechSynthesis.speak(u);
    };
    speak();
    // Hat die Stimme nach kurzer Zeit gar nicht angefangen, ging der Auftrag verloren: noch einmal.
    setTimeout(() => {
      if (finished || started || turn !== mine || speechSynthesis.speaking || speechSynthesis.pending) return;
      note(`nicht gestartet, zweiter Versuch: „${short}“`);
      speak();
    }, 1500);
    // Sicherheitsnetz, falls das Ende nie gemeldet wird
    setTimeout(() => done('Zeit abgelaufen'), 2500 + text.length * 160);
  });
}

/** Spricht den Text. Gibt ein Promise zurück, das nach dem Sprechen erfüllt ist. */
export async function say(text: string, { interrupt = true } = {}): Promise<void> {
  const busy = 'speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending);
  if (interrupt) stopSpeaking();
  if (!settings().speech || !('speechSynthesis' in window)) return;
  const mine = turn;
  const rec = sounds();
  const all = pieces(text, (c) => c in rec);
  // Aufnahmen schon vorbereiten, während der erste Satzteil gesprochen wird.
  for (const p of all) if (typeof p !== 'string') void prepare(rec[p.sound]);
  // Direkt nach dem Abbrechen verschlucken manche Geräte die nächste Ansage – kurz Luft lassen.
  if (interrupt && busy) await pause(90);
  for (const p of all) {
    if (turn !== mine) return;
    if (typeof p === 'string') await utter(p);
    else { note(`Aufnahme „${p.sound}“`); await runClip(rec[p.sound]); }
  }
}

export function stopSpeaking() {
  turn++;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  stopClip();
}

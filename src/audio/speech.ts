import { ANLAUT } from '../glyphs/glyphs';
import { settings, sounds, voices } from '../state/progress';

/*
 * Alles, was gesprochen wird – Sprachausgabe und die aufgenommenen Lobsätze der Eltern –,
 * läuft über dieses Modul, damit nie zwei Stimmen gleichzeitig sprechen.
 */
let clip: HTMLAudioElement | null = null;
let clipDone: (() => void) | null = null;

/** Laufende Aufnahme anhalten. */
function stopClip() {
  if (clip) { clip.pause(); clip = null; }
  if (clipDone) { const d = clipDone; clipDone = null; d(); }
}

/** Eine Aufnahme abspielen; erfüllt, wenn sie zu Ende ist (oder abgebrochen wurde). */
export function playClip(url: string): Promise<void> {
  stopSpeaking();
  return runClip(url);
}

function runClip(url: string): Promise<void> {
  return new Promise((resolve) => {
    const a = new Audio(url);
    clip = a;
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      if (clip === a) clip = null;
      if (clipDone === done) clipDone = null;
      resolve();
    };
    clipDone = done;
    a.onended = done;
    a.onerror = done;
    a.play().catch(done);
    setTimeout(done, 10000); // Sicherheitsnetz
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
  return speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith('de')).sort((a, b) => score(b) - score(a));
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
 * Einzeln stehende Mitlaute: Eine Sprachausgabe kann keinen Laut ohne Vokal sprechen – aus „nnnn“
 * macht sie „en en en“. Deshalb wird der Buchstabe mit seinem Anlautwort angesagt („N wie Nase“),
 * so wie in der Buchstabentabelle der Schule. Haben die Eltern den Laut selbst aufgenommen, wird
 * an der Stelle die Aufnahme abgespielt.
 */
export const LAUT_BUCHSTABEN = [...'bcdfghjklmnpqrstvwxyzß'];
const SINGLE_CONSONANT = /(^|[^\p{L}\p{N}])([b-df-hj-np-tv-zß])(?![\p{L}\p{N}])/giu;

export type Piece = string | { sound: string };

/**
 * Zerlegt den Text in Sprechtext und Aufnahmen. Pfeile und Emojis fallen weg; ein einzelner Mitlaut
 * wird zur Aufnahme, falls `recorded` ihn kennt, sonst bekommt er sein Anlautwort dazu.
 */
export function pieces(text: string, recorded: (c: string) => boolean = () => false): Piece[] {
  const clean = text.replace(/[←→↘↙↑↓]/g, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim();
  const out: Piece[] = [];
  let buf = '', pos = 0;
  for (const m of clean.matchAll(SINGLE_CONSONANT)) {
    const at = m.index! + m[1].length, end = at + m[2].length;
    const before = clean.slice(pos, at), rest = clean.slice(end);
    // „das scharfe S“ meint das ß.
    const c = /scharfes? $/i.test(clean.slice(0, at)) ? 'ß' : m[2].toLowerCase();
    buf += before;
    pos = end;
    if (recorded(c)) {
      if (/[\p{L}\p{N}]/u.test(buf)) out.push(buf.trim());
      out.push({ sound: c });
      buf = '';
    } else {
      const word = ANLAUT[c]?.[0];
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

function utter(text: string): Promise<void> {
  return new Promise((resolve) => {
    // Ohne lokale deutsche Stimme lieber stumm bleiben, als den Browser eine Online-Stimme wählen zu lassen.
    const voice = currentVoice();
    if (!voice) { resolve(); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'de-DE';
    u.voice = voice;
    u.rate = 0.92;
    u.pitch = 1.1;
    const done = () => resolve();
    u.onend = done;
    u.onerror = done;
    // Sicherheitsnetz, falls onend nie kommt
    setTimeout(done, 400 + text.length * 110);
    speechSynthesis.speak(u);
  });
}

/** Spricht den Text. Gibt ein Promise zurück, das nach dem Sprechen erfüllt ist. */
export async function say(text: string, { interrupt = true } = {}): Promise<void> {
  if (interrupt) stopSpeaking();
  if (!settings().speech || !('speechSynthesis' in window)) return;
  const mine = turn;
  const rec = sounds();
  for (const p of pieces(text, (c) => c in rec)) {
    if (turn !== mine) return;
    if (typeof p === 'string') await utter(p);
    else await runClip(rec[p.sound]);
  }
}

export function stopSpeaking() {
  turn++;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  stopClip();
}

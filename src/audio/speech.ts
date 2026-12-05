import { settings, voices } from '../state/progress';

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
 * Laute statt Buchstabennamen: Ein einzeln stehender Mitlaut wird so gesprochen, wie er klingt
 * („mmmm“, nicht „em“) – so lernen es die Kinder in der Schule. Selbstlaute klingen ohnehin wie ihr
 * Name. Die Schreibweisen sind auf Sprachausgaben abgestimmt und lassen sich hier anpassen; im
 * Elternbereich kann man sie anhören. Verschlusslaute (b, d, g, k, p, t) lassen sich nicht halten,
 * sie bekommen deshalb einen kurzen Nachklang.
 */
export const LAUTE: Record<string, string> = {
  b: 'bö', c: 'kö', d: 'dö', f: 'ffff', g: 'gö', h: 'hhhh', j: 'jjjj', k: 'kö', l: 'llll', m: 'mmmm',
  n: 'nnnn', p: 'pö', q: 'kw', r: 'rrrr', s: 'ssss', t: 'tö', v: 'ffff', w: 'wwww', x: 'ks', y: 'jjjj',
  z: 'ts', ß: 'ssss',
};
const SINGLE_CONSONANT = /(^|[^\p{L}\p{N}])([b-df-hj-np-tv-zß])(?![\p{L}\p{N}])/giu;

/** Text so, wie er gesprochen wird: ohne Pfeile und Emojis, einzelne Mitlaute als Laut. */
export function spoken(text: string): string {
  return text.replace(/[←→↘↙↑↓]/g, '').replace(/\p{Extended_Pictographic}/gu, '')
    .replace(SINGLE_CONSONANT, (_, before: string, c: string) => before + LAUTE[c.toLowerCase()])
    .replace(/\s+/g, ' ').trim();
}

/** Spricht den Text. Gibt ein Promise zurück, das nach dem Sprechen erfüllt ist. */
export function say(text: string, { interrupt = true } = {}): Promise<void> {
  if (interrupt) stopClip();
  if (!settings().speech || !('speechSynthesis' in window)) return Promise.resolve();
  return new Promise((resolve) => {
    if (interrupt) { speechSynthesis.cancel(); stopClip(); }
    const u = new SpeechSynthesisUtterance(spoken(text));
    u.lang = 'de-DE';
    // Ohne lokale deutsche Stimme lieber stumm bleiben, als den Browser eine Online-Stimme wählen zu lassen.
    const voice = currentVoice();
    if (!voice) { resolve(); return; }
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

export function stopSpeaking() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  stopClip();
}

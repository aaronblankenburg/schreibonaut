import { audioContext, resetAudioContext } from './sfx';

/*
 * Aufnahmen der Eltern (Lob, Laute) abspielen. Beim Aufnehmen vergeht immer ein unterschiedlich
 * langer Moment, bis jemand spricht – diese Stille wird beim Abspielen übersprungen, damit ein Laut
 * mitten im Satz ohne Pause kommt.
 */
export interface Range { start: number; end: number }

const WINDOW = 0.01, LEAD = 0.03, TAIL = 0.08;

/** Der Teil der Aufnahme (in Sekunden), in dem wirklich etwas zu hören ist – mit etwas Rand. */
export function audible(data: Float32Array, rate: number): Range {
  const win = Math.max(1, Math.round(rate * WINDOW));
  const level: number[] = [];
  for (let i = 0; i < data.length; i += win) {
    let sum = 0;
    const n = Math.min(win, data.length - i);
    for (let k = 0; k < n; k++) sum += data[i + k] * data[i + k];
    level.push(Math.sqrt(sum / n));
  }
  const whole = { start: 0, end: data.length / rate };
  const peak = Math.max(0, ...level);
  if (peak < 0.005) return whole; // nur Stille: nichts abschneiden
  const loud = (v: number) => v > Math.max(0.01, peak * 0.12);
  // Ein einzelnes lautes Fenster (Knacken beim Einschalten des Mikrofons) zählt noch nicht.
  let first = level.findIndex((v, i) => loud(v) && loud(level[i + 1] ?? 0));
  if (first < 0) first = level.findIndex(loud);
  let last = level.length - 1;
  while (last > first && !loud(level[last])) last--;
  return {
    start: Math.max(0, (first * win) / rate - LEAD),
    end: Math.min(whole.end, ((last + 1) * win) / rate + TAIL),
  };
}

interface Decoded { buf: AudioBuffer; range: Range }
const cache = new Map<string, Promise<Decoded | null>>();

/** Meldungen fürs Diagnose-Protokoll im Elternbereich; die letzte lässt sich dort direkt anzeigen. */
let logger: (what: string) => void = () => {};
let last = '';
const watchers = new Set<(what: string) => void>();
function report(what: string) { last = what; logger(what); for (const w of watchers) w(what); }
export function setClipLogger(fn: (what: string) => void) { logger = fn; }
/** Über jede Meldung zu Aufnahme und Wiedergabe informiert werden; die Rückgabe meldet wieder ab. */
export function watchClips(fn: (what: string) => void): () => void { watchers.add(fn); return () => { watchers.delete(fn); }; }
export const lastClipNote = () => last;
const kind = (url: string) => url.slice(5, url.indexOf(';') > 0 ? url.indexOf(';') : 20);

/** Inhalt einer Data-URL (ohne fetch – das klappt nicht in jedem Browser). */
function bytesOf(url: string): ArrayBuffer {
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** decodeAudioData in beiden Schreibweisen (ältere Safari-Versionen kennen nur die mit Rückruf). */
const decode = (c: AudioContext, bytes: ArrayBuffer) => new Promise<AudioBuffer>((res, rej) => {
  const p = c.decodeAudioData(bytes, res, rej) as Promise<AudioBuffer> | undefined;
  p?.then(res, rej);
});

/** Aufnahme entschlüsseln und zuschneiden (einmal je Aufnahme, danach aus dem Zwischenspeicher). */
export function prepare(url: string): Promise<Decoded | null> {
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      const c = audioContext();
      if (!c) { report('Aufnahme: kein Audio-Ausgang'); return null; }
      try {
        const buf = await decode(c, bytesOf(url));
        return { buf, range: audible(buf.getChannelData(0), buf.sampleRate) };
      } catch (e) {
        report(`Aufnahme (${kind(url)}) nicht lesbar: ${(e as Error)?.message ?? e}`);
        return null;
      }
    })();
    cache.set(url, p);
    // Fehlschläge nicht merken – beim nächsten Mal noch einmal versuchen.
    void p.then((d) => { if (!d && cache.get(url) === p) cache.delete(url); });
    if (cache.size > 60) cache.delete(cache.keys().next().value!);
  }
  return p;
}

/*
 * iPhone und iPad lassen Ton nur zu, wenn er einmal durch eine Berührung angestoßen wurde, und
 * schalten Web-Audio im Lautlos-Modus stumm. Deshalb: bei jeder Berührung den Ausgang aufwecken,
 * das eine Audio-Element „freischalten“ und die App als Wiedergabe-App anmelden.
 */
/**
 * Anmeldung beim System (nur iPhone/iPad): „playback“ spielt auch im Lautlos-Modus, sperrt aber das
 * Mikrofon – zum Aufnehmen muss deshalb kurz auf „play-and-record“ umgeschaltet werden.
 */
export function audioSession(type: 'playback' | 'play-and-record') {
  try {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = type;
  } catch { /* nicht überall vorhanden */ }
}

let element: HTMLAudioElement | null = null;
let unlocked = false;
function unlock() {
  const c = audioContext();
  if (c && c.state !== 'running') void c.resume().catch(() => {});
  if (unlocked) return;
  unlocked = true;
  audioSession('playback');
  try {
    // Ein kurzes, stilles Stück einmal in der Berührung abspielen – danach darf dieses Element
    // auch ohne Berührung spielen (mitten in einer Ansage).
    const a = new Audio(dataUrl(encodeWav(new Float32Array(800), WAV_RATE), 'audio/wav'));
    element = a;
    a.play().then(() => report('Audio-Element freigeschaltet'), (e) => { report(`Audio-Element nicht freigeschaltet: ${(e as Error)?.name}`); unlocked = false; });
  } catch { element = null; unlocked = false; }
}
if (typeof window !== 'undefined') {
  for (const ev of ['touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
}

const soon = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Spielt eine Aufnahme ab. `done` wird genau einmal gerufen, wenn sie zu Ende ist; die Rückgabe
 * hält sie vorzeitig an.
 *
 * Zwei Wege: das Audio-Element (spielt auf iPhone/iPad auch im Lautlos-Modus und nach einer
 * Mikrofon-Aufnahme zuverlässig) und Web-Audio (kann Stille am Anfang überspringen). Fertig
 * zugeschnittene WAV-Aufnahmen nehmen zuerst das Element, ältere Aufnahmen zuerst Web-Audio; klappt
 * der eine Weg nicht, kommt der andere dran.
 */
export function play(url: string, done: () => void): () => void {
  let finished = false, halt = () => {};
  const end = () => { if (!finished) { finished = true; done(); } };

  const viaElement = (otherwise: (() => void) | null) => {
    const a = element ?? new Audio();
    const fail = (why: string) => {
      report(`Audio-Element: ${why}`);
      a.onended = a.onerror = null;
      if (otherwise) otherwise(); else end();
    };
    a.onended = () => { report('Aufnahme gespielt (Audio-Element)'); end(); };
    a.onerror = () => fail(`Fehler ${a.error?.code ?? ''}`);
    halt = () => { a.onended = a.onerror = null; a.pause(); };
    a.src = url;
    a.play().catch((e) => { if (!finished) fail(`blockiert (${(e as Error)?.name})`); });
  };

  const viaWebAudio = (otherwise: (() => void) | null) => {
    const fail = (why: string) => { report(`Web-Audio: ${why}`); if (otherwise) otherwise(); else end(); };
    void prepare(url).then(async (d) => {
      if (finished) return;
      if (!d) { fail('nicht entschlüsselt'); return; }
      const c = audioContext();
      // resume() kann ohne Berührung ewig offen bleiben – nicht darauf warten.
      if (c && c.state !== 'running') await Promise.race([c.resume().catch(() => {}), soon(250)]);
      if (finished) return;
      if (!c || c.state !== 'running') { fail(`Ausgang ${c?.state ?? 'fehlt'}`); return; }
      const src = c.createBufferSource();
      src.buffer = d.buf;
      src.connect(c.destination);
      halt = () => { src.onended = null; try { src.stop(); } catch { /* schon zu Ende */ } };
      src.onended = () => { report('Aufnahme gespielt (Web-Audio)'); end(); };
      src.start(0, d.range.start, d.range.end - d.range.start);
    });
  };

  if (isWav(url)) viaElement(() => viaWebAudio(null)); else viaWebAudio(() => viaElement(null));
  setTimeout(() => { if (!finished) report('Aufnahme: kein Ende gemeldet'); end(); }, 10000); // Sicherheitsnetz
  return () => { halt(); end(); };
}

/*
 * Aufnahmen entstehen je nach Gerät in einem anderen Format (Android: WebM/Opus, iPad: MP4/AAC), und
 * nicht jedes Gerät kann das Format des anderen abspielen. WAV kann jedes – deshalb werden Aufnahmen
 * nach dem Aufnehmen und beim Exportieren umgewandelt (zugeschnitten, mono, 16 kHz).
 */
const WAV_RATE = 16000;
export const isWav = (url: string) => url.startsWith('data:audio/wav');

/** Mono-Signal (−1 … 1) als 16-Bit-WAV. */
export function encodeWav(data: Float32Array, rate: number): Uint8Array {
  const buf = new ArrayBuffer(44 + data.length * 2), v = new DataView(buf);
  const text = (at: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(at + i, t.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + data.length * 2, true); text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, data[i])) * 32767), true);
  return new Uint8Array(buf);
}

function dataUrl(bytes: Uint8Array, type: string): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(bin)}`;
}

/** Aufnahme als zugeschnittenes WAV. `null`, wenn dieses Gerät sie nicht lesen kann. */
export async function toWav(url: string): Promise<string | null> {
  if (isWav(url)) return url;
  const d = await prepare(url);
  if (!d) return null;
  try {
    const len = Math.max(0.05, d.range.end - d.range.start);
    const Offline = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    const off = new Offline(1, Math.ceil(len * WAV_RATE), WAV_RATE);
    const src = off.createBufferSource();
    src.buffer = d.buf;
    src.connect(off.destination);
    src.start(0, d.range.start, len);
    const out = await off.startRendering();
    return dataUrl(encodeWav(out.getChannelData(0), WAV_RATE), 'audio/wav');
  } catch { return null; }
}

/** Kann dieses Gerät die Aufnahme abspielen? */
export const playable = async (url: string): Promise<boolean> => (await prepare(url)) !== null;

/** Auf 16 kHz herunterrechnen (Mittelwert je Zielabschnitt – für Sprache völlig ausreichend). */
export function downsample(data: Float32Array, from: number, to = WAV_RATE): Float32Array {
  if (from <= to) return data;
  const step = from / to, out = new Float32Array(Math.floor(data.length / step));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * step), b = Math.min(data.length, Math.max(a + 1, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let k = a; k < b; k++) sum += data[k];
    out[i] = sum / (b - a);
  }
  return out;
}

/**
 * Nimmt `ms` Millisekunden vom Mikrofon auf und liefert ein zugeschnittenes WAV als Data-URL.
 * Bewusst ohne MediaRecorder: Dessen Format hängt vom Gerät ab (und das iPad kann seine eigenen
 * Aufnahmen teils nicht wieder lesen). Hier werden die rohen Tonwerte mitgeschnitten.
 */
export async function recordWav(ms: number, onStart: () => void): Promise<string | { error: string }> {
  if (!navigator.mediaDevices?.getUserMedia) return { error: 'Aufnehmen geht nur, wenn die App über https geöffnet ist.' };
  audioSession('play-and-record');
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
    audioSession('playback');
    const name = (e as Error)?.name ?? '';
    report(`Mikrofon: ${name}`);
    return { error: name === 'NotAllowedError'
      ? 'Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen des Geräts bzw. Browsers das Mikrofon für diese Seite erlauben.'
      : `Das Mikrofon lässt sich nicht öffnen (${name || 'unbekannter Fehler'}).` };
  }
  const close = () => { stream.getTracks().forEach((t) => t.stop()); audioSession('playback'); };
  try {
    const c = audioContext();
    if (!c) { close(); return { error: 'Auf diesem Gerät lässt sich kein Ton aufnehmen.' }; }
    if (c.state !== 'running') await Promise.race([c.resume().catch(() => {}), soon(500)]);
    const source = c.createMediaStreamSource(stream);
    const tap = c.createScriptProcessor(4096, 1, 1);
    const mute = c.createGain();
    mute.gain.value = 0; // mitschneiden, aber nicht auf den Lautsprecher geben
    const chunks: Float32Array[] = [];
    tap.onaudioprocess = (e) => { chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
    source.connect(tap); tap.connect(mute); mute.connect(c.destination);
    onStart();
    await soon(ms);
    tap.onaudioprocess = null;
    source.disconnect(); tap.disconnect(); mute.disconnect();
    const rate = c.sampleRate;
    const state = c.state;
    close();
    // Nach einer Mikrofon-Aufnahme bleibt der Ton-Ausgang auf iPhone/iPad oft stumm – neu anlegen.
    resetAudioContext();
    const all = new Float32Array(chunks.reduce((n, ch) => n + ch.length, 0));
    let at = 0;
    for (const ch of chunks) { all.set(ch, at); at += ch.length; }
    let peak = 0;
    for (let i = 0; i < all.length; i++) peak = Math.max(peak, Math.abs(all[i]));
    report(`Aufnahme: ${(all.length / rate).toFixed(2)} s bei ${rate} Hz, Pegel ${Math.round(peak * 100)} %, Ausgang ${state}`);
    if (!all.length) return { error: 'Vom Mikrofon kam kein Ton an. Bitte noch einmal versuchen.' };
    if (peak < 0.005) return { error: 'Die Aufnahme ist stumm geblieben. Bitte noch einmal versuchen und etwas lauter sprechen.' };
    const r = audible(all, rate);
    const cut = all.subarray(Math.floor(r.start * rate), Math.ceil(r.end * rate));
    return dataUrl(encodeWav(downsample(cut, rate), Math.min(rate, WAV_RATE)), 'audio/wav');
  } catch (e) {
    close();
    report(`Aufnahme fehlgeschlagen: ${(e as Error)?.message ?? e}`);
    return { error: 'Die Aufnahme hat nicht geklappt.' };
  }
}

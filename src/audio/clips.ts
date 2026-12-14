import { audioContext } from './sfx';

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

/** Aufnahme entschlüsseln und zuschneiden (einmal je Aufnahme, danach aus dem Zwischenspeicher). */
export function prepare(url: string): Promise<Decoded | null> {
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      const c = audioContext();
      if (!c) return null;
      try {
        const bytes = await (await fetch(url)).arrayBuffer();
        const buf = await c.decodeAudioData(bytes);
        return { buf, range: audible(buf.getChannelData(0), buf.sampleRate) };
      } catch { return null; }
    })();
    cache.set(url, p);
    if (cache.size > 60) cache.delete(cache.keys().next().value!);
  }
  return p;
}

/**
 * Spielt eine Aufnahme ab. `done` wird genau einmal gerufen, wenn sie zu Ende ist; die Rückgabe
 * hält sie vorzeitig an.
 */
export function play(url: string, done: () => void): () => void {
  let finished = false, halt = () => {};
  const end = () => { if (!finished) { finished = true; done(); } };
  const viaElement = () => {
    const a = new Audio(url);
    halt = () => a.pause();
    a.onended = end;
    a.onerror = end;
    a.play().catch(end);
  };
  void prepare(url).then(async (d) => {
    if (finished) return;
    const c = audioContext();
    if (c && c.state !== 'running') await c.resume().catch(() => {});
    if (finished) return;
    if (!d || !c || c.state !== 'running') { viaElement(); return; }
    const src = c.createBufferSource();
    src.buffer = d.buf;
    src.connect(c.destination);
    halt = () => { try { src.stop(); } catch { /* schon zu Ende */ } };
    src.onended = end;
    src.start(0, d.range.start, d.range.end - d.range.start);
  });
  setTimeout(end, 10000); // Sicherheitsnetz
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

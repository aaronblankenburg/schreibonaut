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

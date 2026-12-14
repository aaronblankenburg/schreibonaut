import { settings } from '../state/progress';

let ctx: AudioContext | null = null;
/** Der eine Audio-Ausgang der App (für Töne und Aufnahmen). */
export function audioContext(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}
/** Ausgang verwerfen; der nächste Zugriff legt einen neuen an (nötig nach Mikrofon-Aufnahmen auf dem iPad). */
export function resetAudioContext() {
  const old = ctx;
  ctx = null;
  try { void old?.close(); } catch { /* egal */ }
}
const ac = (): AudioContext | null => (settings().sound ? audioContext() : null);

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, slide?: number) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  tap: () => tone(660, 0, 0.08, 'triangle', 0.1),
  pop: () => { tone(520, 0, 0.12, 'sine', 0.2, 900); },
  star: () => { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, i * 0.06, 0.25, 'triangle', 0.12)); },
  success: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.35, 'triangle', 0.18)); tone(1568, 0.5, 0.6, 'sine', 0.1); },
  /** Sanfter Hinweiston – bewusst kein „Fehler-Buzzer“. */
  hint: () => { tone(440, 0, 0.18, 'sine', 0.12); tone(392, 0.16, 0.25, 'sine', 0.12); },
  whoosh: () => {
    const c = ac(); if (!c) return;
    const len = 0.5, buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / d.length);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(300, c.currentTime); f.frequency.exponentialRampToValueAtTime(2500, c.currentTime + len);
    const g = c.createGain(); g.gain.value = 0.25;
    src.connect(f).connect(g).connect(c.destination); src.start();
  },
  boom: () => { tone(160, 0, 0.35, 'sawtooth', 0.15, 40); tone(880, 0, 0.15, 'square', 0.05, 220); },
};

export function vibrate(ms = 15) {
  try { navigator.vibrate?.(ms); } catch { /* egal */ }
}

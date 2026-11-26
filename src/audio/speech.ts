import { settings } from '../state/progress';

/** Bewertung: natürliche/neuronale Stimmen zuerst, dann Google, dann offline verfügbare. */
function score(v: SpeechSynthesisVoice): number {
  const n = v.name.toLowerCase();
  let s = 0;
  if (/natural|neural|premium|enhanced|erweitert|wavenet/.test(n)) s += 4;
  if (n.includes('google')) s += 2;
  if (v.localService) s += 1;
  if (v.lang === 'de-DE') s += 1;
  return s;
}

/** Alle deutschen Stimmen des Geräts, die besten zuerst. */
export function germanVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('de')).sort((a, b) => score(b) - score(a));
}

function currentVoice(): SpeechSynthesisVoice | null {
  const all = germanVoices();
  return all.find((v) => v.name === settings().voiceName) ?? all[0] ?? null;
}

/** Stimmen werden in manchen Browsern erst später geladen. */
export function onVoicesChanged(cb: () => void) {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', cb);
}

/** Text für die Sprachausgabe säubern (Pfeile, Emojis). */
function clean(text: string): string {
  return text.replace(/[←→↘↙↑↓]/g, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim();
}

/** Spricht den Text. Gibt ein Promise zurück, das nach dem Sprechen erfüllt ist. */
export function say(text: string, { interrupt = true } = {}): Promise<void> {
  if (!settings().speech || !('speechSynthesis' in window)) return Promise.resolve();
  return new Promise((resolve) => {
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean(text));
    u.lang = 'de-DE';
    const voice = currentVoice();
    if (voice) u.voice = voice;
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
}

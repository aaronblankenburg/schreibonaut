/*
 * Übungszeit pro Tag (Elternbereich). Gezählt wird nur, während eine Aufgabe läuft (Mission oder
 * Spiel) und die App sichtbar ist – nicht in den Menüs. Ein Treibstoff-Balken oben zeigt, wie viel Zeit noch bleibt; kurz vor Schluss
 * gibt es eine Ansage, danach ist bis morgen (oder bis die Eltern freigeben) Schluss.
 */
import { say, stopSpeaking } from '../audio/speech';
import { addUsage, remainingToday, settings } from '../state/progress';
import { h } from './dom';
import { logo } from './logo';
import { go, start } from './router';

let paused = false;
/** Laufende Missionen/Spiele: Nur dann läuft die Uhr – und sie dürfen fertig gemacht werden, auch wenn die Zeit um ist. */
let holds = 0;
let overtimeSaid = false;
let blocker: HTMLElement | null = null;
let warned = new Set<number>();
let lastLimit = -1;

/** Im Elternbereich läuft die Uhr nicht. */
export function setTimePaused(p: boolean) { paused = p; setTimeout(() => tick(0)); } // nicht mitten im Bildschirmwechsel

/** Eine Mission läuft: Ist die Zeit um, darf sie noch fertig gemacht werden. Gibt die Freigabe zurück. */
export function holdTimeLimit(): () => void {
  holds++;
  let done = false;
  return () => { if (done) return; done = true; holds--; setTimeout(() => tick(0)); };
}

/** „noch 12 Minuten“ */
export function remainingText(ms = remainingToday()): string {
  if (ms === Infinity) return '';
  const min = Math.ceil(ms / 60000);
  return min <= 1 ? 'noch 1 Minute' : `noch ${min} Minuten`;
}

export function startTimeLimit(home: Parameters<typeof start>[0], gate: Parameters<typeof go>[0]) {
  const fuel = h('div', { class: 'fuel', 'aria-hidden': 'true' }, h('div', { class: 'fuel-bar' }));
  document.body.append(fuel);
  let n = 0;
  setInterval(() => {
    const visible = document.visibilityState === 'visible';
    tick(visible && !paused && holds > 0 && remainingToday() > 0 ? 1000 : 0, ++n % 5 === 0);
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') addUsage(0, true); });

  function render() {
    const lim = settings().dailyLimit;
    const left = remainingToday();
    if (lim !== lastLimit) { warned = new Set(); lastLimit = lim; }
    fuel.hidden = lim <= 0 || paused;
    if (lim > 0) {
      const bar = fuel.firstElementChild as HTMLElement;
      bar.style.width = `${(left / (lim * 60000)) * 100}%`;
      fuel.classList.toggle('low', left <= 2 * 60000);
    }
    for (const el of document.querySelectorAll<HTMLElement>('.fuel-label')) {
      el.hidden = lim <= 0;
      el.textContent = lim > 0 ? `⛽ ${remainingText(left)}` : '';
    }
    // Ansagen kurz vor Schluss
    for (const m of [5, 1]) {
      if (lim > m && left > 0 && left <= m * 60000 && !warned.has(m) && !paused) {
        warned.add(m);
        void say(m === 1 ? 'Noch eine Minute, dann ist Schluss für heute.' : `Noch ${m} Minuten, dann ist Schluss für heute.`, { interrupt: false });
      }
    }
    const over = lim > 0 && left <= 0 && !paused;
    if (over && holds > 0) {
      if (!overtimeSaid) {
        overtimeSaid = true;
        void say('Die Zeit ist um. Mach deine Mission noch fertig, dann ist Schluss für heute.', { interrupt: false });
      }
    } else if (over && !blocker) block();
    if (!over) overtimeSaid = false;
    if (!over && blocker) { blocker.remove(); blocker = null; }
  }

  function block() {
    stopSpeaking();
    blocker = h('div', { class: 'overlay timeup' },
      h('div', { class: 'overlay-card' },
        logo('timeup-rocket'),
        h('h2', {}, 'Schluss für heute!'),
        h('p', {}, 'Super geübt! Die Rakete muss jetzt auftanken. Morgen geht es weiter.'),
        h('button', { class: 'btn timeup-parents', onclick: () => { blocker?.remove(); blocker = null; go(gate); } }, '🔒 Eltern')));
    document.body.append(blocker);
    start(home); // laufende Übung beenden
    void say('Super geübt! Für heute ist Schluss. Morgen geht es weiter.');
  }

  tickImpl = (ms: number, save = false) => { if (ms) addUsage(ms, save); render(); };
  tick(0);
}

let tickImpl: (ms: number, save?: boolean) => void = () => {};
function tick(ms: number, save = false) { tickImpl(ms, save); }

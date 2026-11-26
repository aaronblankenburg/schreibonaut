/*
 * Navigation mit Browser-Verlauf: Jeder Bildschirm bekommt einen Verlaufseintrag.
 * So führt die Zurück-Taste/-Geste des Handys (und der ←-Knopf) zum vorigen Bildschirm
 * statt aus der App heraus. Erst auf dem Startbildschirm verlässt „Zurück“ die App.
 */
export type Screen = (root: HTMLElement) => (() => void) | void;

const stack: Screen[] = [];
let cleanup: (() => void) | void;
/** Rückfrage vor dem Verlassen des aktuellen Bildschirms (z. B. mitten in einer Übung). */
let guard: (() => Promise<boolean>) | null = null;
let asking = false;

/** Vor dem Verlassen nachfragen; `null` hebt die Rückfrage auf. Gilt nur für den aktuellen Bildschirm. */
export function setLeaveGuard(fn: (() => Promise<boolean>) | null) { guard = fn; }

/** Event, mit dem eine offene Rückfrage geschlossen wird („Zurück“ während die Frage offen ist = bleiben). */
export const DISMISS_EVENT = 'leave-guard-dismiss';

function render(screen: Screen) {
  guard = null;
  if (cleanup) cleanup();
  const r = document.getElementById('app')!;
  r.replaceChildren();
  r.scrollTop = 0;
  cleanup = screen(r);
}

/** Startbildschirm setzen (ersetzt den Verlauf der App). */
export function start(screen: Screen) {
  stack.length = 0;
  stack.push(screen);
  history.replaceState({ depth: 1 }, '');
  render(screen);
}

/** Zu einem neuen Bildschirm wechseln (Zurück führt hierher zurück). */
export function go(screen: Screen) {
  stack.push(screen);
  history.pushState({ depth: stack.length }, '');
  render(screen);
}

/** Aktuellen Bildschirm ersetzen, ohne neuen Verlaufseintrag (z. B. Sperre → Elternbereich). */
export function replace(screen: Screen) {
  stack[stack.length - 1] = screen;
  render(screen);
}

/** Einen Bildschirm zurück – wie die Zurück-Taste des Handys. */
export function back() {
  if (stack.length > 1) history.back();
}

window.addEventListener('popstate', (e) => {
  const depth = (e.state as { depth?: number } | null)?.depth ?? 1;
  if (depth >= stack.length) return; // „Vorwärts“ gibt es in der App nicht
  if (asking) {
    // Zurück, während die Rückfrage offen ist: Frage schließen und bleiben.
    history.pushState({ depth: stack.length }, '');
    window.dispatchEvent(new Event(DISMISS_EVENT));
    return;
  }
  if (guard) {
    // Erst einmal bleiben (Verlaufseintrag wiederherstellen) und nachfragen.
    history.pushState({ depth: stack.length }, '');
    const g = guard;
    asking = true;
    void g().then((leave) => {
      asking = false;
      if (leave) { guard = null; history.back(); }
    });
    return;
  }
  stack.length = Math.max(1, depth);
  render(stack[stack.length - 1]);
});

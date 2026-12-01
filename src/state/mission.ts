/**
 * Nächste Station der Mission: Die Stationen kommen reihum in fester Reihenfolge dran.
 * Stationen, die gerade nicht gehen (z. B. zu wenige Buchstaben für Wörter), werden übersprungen.
 * Gibt den Schritt zurück, auf dem die Station liegt, oder `null`, wenn keine geht.
 */
export function nextReady(step: number, ready: boolean[]): number | null {
  for (let i = 0; i < ready.length; i++) if (ready[(step + i) % ready.length]) return step + i;
  return null;
}

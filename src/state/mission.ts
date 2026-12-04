/**
 * Nächste Station der Mission: Die Stationen kommen reihum in fester Reihenfolge dran.
 * Stationen, die gerade nicht gehen (z. B. zu wenige Buchstaben für Wörter), werden übersprungen.
 * Gibt den Schritt zurück, auf dem die Station liegt, oder `null`, wenn keine geht.
 */
export function nextReady(step: number, ready: boolean[]): number | null {
  for (let i = 0; i < ready.length; i++) if (ready[(step + i) % ready.length]) return step + i;
  return null;
}

const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/**
 * Die schwächste Station – aber nur, wenn sie deutlich zurückliegt: mindestens zwei Ergebnisse,
 * im Schnitt weniger als 60 % fehlerfreie Runden und 20 Punkte unter dem Schnitt der anderen.
 * Ein einzelner schlechter Tag reicht also nicht.
 */
export function weakest(scores: Record<string, number[]>, ready: string[]): { id: string; avg: number } | null {
  const rated = [...new Set(ready)].filter((id) => (scores[id]?.length ?? 0) >= 2)
    .map((id) => ({ id, avg: avg(scores[id]) })).sort((a, b) => a.avg - b.avg);
  if (rated.length < 2) return null;
  const [w, ...rest] = rated;
  return w.avg < 0.6 && avg(rest.map((r) => r.avg)) - w.avg >= 0.2 ? w : null;
}

/**
 * Zusatzrunde für die schwächste Station? Höchstens jede vierte Mission, und nie so, dass
 * dieselbe Station zweimal hintereinander kommt (weder nach der letzten noch vor der nächsten).
 */
export function pickExtra(o: { scores: Record<string, number[]>; ready: string[]; last: string | null; next: string; sinceExtra: number }): string | null {
  if (o.sinceExtra < 3) return null;
  const w = weakest(o.scores, o.ready);
  return w && w.id !== o.last && w.id !== o.next ? w.id : null;
}

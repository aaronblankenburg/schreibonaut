import type { DayLog } from './progress';

/** Zusammengefasster Zeitraum (ein Tag oder eine Woche) für den Lernverlauf. */
export interface Bucket {
  /** Kurz für die Achse („30.“ / „24.11.“). */
  label: string;
  /** Ausführlich („Mo., 30.11.“ / „Woche ab 24.11.“). */
  title: string;
  tries: number;
  ok: number;
  mirrored: number;
  order: number;
  direction: number;
  ms: number;
  stars: number;
  /** Letzter bekannter Stand bis zum Ende des Zeitraums; `null` vor Beginn der Aufzeichnung. */
  mastered: number | null;
  trouble: number | null;
}

export type Mode = 'tage' | 'wochen';
export const SPAN: Record<Mode, number> = { tage: 14, wochen: 12 };

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dm = (d: Date) => `${d.getDate()}.${d.getMonth() + 1}.`;

/** Anteil in Prozent; `null`, wenn es nichts zu teilen gibt. */
export const pct = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);

/** `len` Tage ab `start` zusammenzählen. */
export function span(days: Record<string, DayLog>, start: Date, len: number): Omit<Bucket, 'label' | 'title'> {
  const b = { tries: 0, ok: 0, mirrored: 0, order: 0, direction: 0, ms: 0, stars: 0, mastered: null as number | null, trouble: null as number | null };
  for (let i = 0; i < len; i++) {
    const d = days[key(addDays(start, i))];
    if (!d) continue;
    b.tries += d.tries; b.ok += d.ok; b.mirrored += d.mirrored; b.order += d.order; b.direction += d.direction;
    b.ms += d.ms; b.stars += d.stars;
  }
  // Der Stand gilt weiter, auch an Tagen ohne Übung.
  const end = key(addDays(start, len - 1));
  const last = Object.keys(days).filter((k) => k <= end).sort().pop();
  if (last) { b.mastered = days[last].mastered; b.trouble = days[last].trouble; }
  return b;
}

/** Die letzten 14 Tage bzw. 12 Wochen (Montag bis Sonntag), ältester Zeitraum zuerst. */
export function buckets(days: Record<string, DayLog>, mode: Mode, now = new Date()): Bucket[] {
  const today = addDays(now, 0);
  const out: Bucket[] = [];
  if (mode === 'tage') {
    for (let i = SPAN.tage - 1; i >= 0; i--) {
      const d = addDays(today, -i);
      out.push({ label: `${d.getDate()}.`, title: `${WEEKDAYS[d.getDay()]}., ${dm(d)}`, ...span(days, d, 1) });
    }
  } else {
    const monday = addDays(today, -((today.getDay() + 6) % 7));
    for (let i = SPAN.wochen - 1; i >= 0; i--) {
      const d = addDays(monday, -7 * i);
      out.push({ label: dm(d), title: `Woche ab ${dm(d)}`, ...span(days, d, 7) });
    }
  }
  return out;
}

/** Die letzten 7 Tage und die 7 Tage davor – für den Vergleich „diese Woche / Vorwoche“. */
export function lastWeeks(days: Record<string, DayLog>, now = new Date()) {
  return { now: span(days, addDays(now, -6), 7), before: span(days, addDays(now, -13), 7) };
}

/** Obergrenze der Achse: runde Zahl, deren Hälfte auch rund ist. */
export function niceMax(v: number, min: number): number {
  const need = Math.max(v, min);
  for (let p = 1; ; p *= 10) for (const m of [2, 4, 10]) if (m * p >= need) return m * p;
}

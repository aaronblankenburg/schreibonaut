import { expect, it } from 'vitest';
import type { DayLog } from '../src/state/progress';
import { buckets, lastWeeks, niceMax, pct } from '../src/state/trends';

const day = (p: Partial<DayLog>): DayLog => ({ tries: 0, ok: 0, mirrored: 0, order: 0, direction: 0, ms: 0, stars: 0, mastered: 0, trouble: 0, ...p });
const days = {
  '2026-11-17': day({ tries: 10, ok: 5, mirrored: 4, ms: 300000, mastered: 2, trouble: 5 }),
  '2026-11-27': day({ tries: 10, ok: 8, mirrored: 1, ms: 600000, stars: 6, mastered: 4, trouble: 3 }),
  '2026-11-30': day({ tries: 20, ok: 18, mirrored: 0, order: 2, ms: 900000, stars: 9, mastered: 6, trouble: 1 }),
};
const now = new Date(2026, 10, 30, 18); // Montag

it('Tage: 14 Zeiträume, heute zuletzt, Stand gilt an übungsfreien Tagen weiter', () => {
  const b = buckets(days, 'tage', now);
  expect(b.length).toBe(14);
  expect(b[13]).toMatchObject({ label: '30.', title: 'Mo., 30.11.', tries: 20, ok: 18, mastered: 6 });
  expect(b[12]).toMatchObject({ title: 'So., 29.11.', tries: 0, mastered: 4, trouble: 3 });
  expect(b[0]).toMatchObject({ title: 'Di., 17.11.', tries: 10 });
});

it('Wochen: Montag bis Sonntag, vor Beginn der Aufzeichnung kein Stand', () => {
  const b = buckets(days, 'wochen', now);
  expect(b.length).toBe(12);
  expect(b[11]).toMatchObject({ title: 'Woche ab 30.11.', tries: 20 });
  expect(b[10]).toMatchObject({ title: 'Woche ab 23.11.', tries: 10, ok: 8, stars: 6 });
  expect(b[9]).toMatchObject({ title: 'Woche ab 16.11.', tries: 10, mirrored: 4 });
  expect(b[8]).toMatchObject({ tries: 0, mastered: null, trouble: null });
});

it('Vergleich der letzten 7 Tage mit den 7 Tagen davor', () => {
  const { now: cur, before } = lastWeeks(days, now);
  expect(pct(cur.ok, cur.tries)).toBeCloseTo((26 / 30) * 100);
  expect(pct(before.mirrored, before.tries)).toBe(40);
  expect(pct(0, 0)).toBeNull();
});

it('Achsen-Obergrenze ist rund', () => {
  expect([niceMax(0, 10), niceMax(11, 10), niceMax(37, 20), niceMax(41, 20), niceMax(3, 4)]).toEqual([10, 20, 40, 100, 4]);
});

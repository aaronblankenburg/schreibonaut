import { expect, it } from 'vitest';
import { nextReady, pickExtra, weakest } from '../src/state/mission';

it('Stationen kommen reihum dran, nicht verfügbare werden übersprungen', () => {
  expect(nextReady(0, [true, true, true])).toBe(0);
  expect(nextReady(4, [true, true, true])).toBe(4);
  expect(nextReady(1, [true, false, false])).toBe(3);
  expect(nextReady(7, [false, false])).toBeNull();
});


const ready = ['schreiben', 'woerter', 'countdown'];
const scores = { schreiben: [1, 0.67, 1], woerter: [0.2, 0.4, 0.2], countdown: [0.8, 0.6] };

it('schwächste Station nur, wenn sie deutlich zurückliegt', () => {
  expect(weakest(scores, ready)?.id).toBe('woerter');
  expect(weakest({ ...scores, woerter: [0.2] }, ready)).toBeNull(); // ein einzelnes Ergebnis reicht nicht
  expect(weakest({ schreiben: [0.8, 0.8], woerter: [0.7, 0.7] }, ready)).toBeNull(); // kein deutlicher Abstand
  expect(weakest(scores, ['schreiben', 'countdown'])).toBeNull(); // gesperrte Station zählt nicht
});

it('Zusatzrunde höchstens jede vierte Mission und nie zweimal hintereinander', () => {
  const o = { scores, ready, last: 'countdown', next: 'schreiben', sinceExtra: 3 };
  expect(pickExtra(o)).toBe('woerter');
  expect(pickExtra({ ...o, sinceExtra: 2 })).toBeNull();
  expect(pickExtra({ ...o, last: 'woerter' })).toBeNull();
  expect(pickExtra({ ...o, next: 'woerter' })).toBeNull();
});

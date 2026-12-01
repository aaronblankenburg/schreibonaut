import { expect, it } from 'vitest';
import { nextReady } from '../src/state/mission';

it('Stationen kommen reihum dran, nicht verfügbare werden übersprungen', () => {
  expect(nextReady(0, [true, true, true])).toBe(0);
  expect(nextReady(4, [true, true, true])).toBe(4);
  expect(nextReady(1, [true, false, false])).toBe(3);
  expect(nextReady(7, [false, false])).toBeNull();
});

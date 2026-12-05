import { expect, it } from 'vitest';
import { spoken } from '../src/audio/speech';

it('einzelne Mitlaute werden als Laut gesprochen, Wörter und Selbstlaute bleiben', () => {
  expect(spoken('Fahr das große R wie Rutsche mit dem Finger nach!')).toBe('Fahr das große rrrr wie Rutsche mit dem Finger nach!');
  expect(spoken('Hier brauchst du ein kleines s.')).toBe('Hier brauchst du ein kleines ssss.');
  expect(spoken('b: Stock zuerst!')).toBe('bö: Stock zuerst!');
  expect(spoken('Ein A mit zwei Pünktchen oben.')).toBe('Ein A mit zwei Pünktchen oben.');
  expect(spoken('das scharfe S wie Straße')).toBe('das scharfe ssss wie Straße');
  expect(spoken('Schreib die 5 → nach rechts ⭐')).toBe('Schreib die 5 nach rechts');
  expect(spoken('m')).toBe('mmmm');
});

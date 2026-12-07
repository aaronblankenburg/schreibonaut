import { expect, it } from 'vitest';
import { pieces, spoken } from '../src/audio/speech';

it('einzelne Mitlaute bekommen ihr Anlautwort, Wörter und Selbstlaute bleiben', () => {
  expect(spoken('Fahr das große R wie Rutsche mit dem Finger nach!')).toBe('Fahr das große R wie Rutsche mit dem Finger nach!');
  expect(spoken('Hier brauchst du ein kleines s.')).toBe('Hier brauchst du ein kleines s wie Sonne.');
  expect(spoken('b: Stock zuerst!')).toBe('b wie Birne: Stock zuerst!');
  expect(spoken('Ein A mit zwei Pünktchen oben.')).toBe('Ein A mit zwei Pünktchen oben.');
  expect(spoken('das scharfe S wie Straße')).toBe('das scharfe S wie Straße');
  expect(spoken('Das war ein scharfes S.')).toBe('Das war ein scharfes S wie Straße.');
  expect(spoken('Schreib die 5 → nach rechts ⭐')).toBe('Schreib die 5 nach rechts');
  expect(spoken('m')).toBe('m wie Maler');
});

it('aufgenommene Laute ersetzen den Buchstaben', () => {
  const has = (c: string) => c === 'r' || c === 'ß';
  expect(pieces('Fahr das große R wie Rutsche nach!', has)).toEqual(['Fahr das große', { sound: 'r' }, 'wie Rutsche nach!']);
  expect(pieces('r', has)).toEqual([{ sound: 'r' }]);
  expect(pieces('Hier brauchst du ein kleines r.', has)).toEqual(['Hier brauchst du ein kleines', { sound: 'r' }]);
  expect(pieces('das scharfe S wie Straße', has)).toEqual(['das scharfe', { sound: 'ß' }, 'wie Straße']);
  expect(pieces('Ein kleines n, dann ein r.', has)).toEqual(['Ein kleines n wie Nase, dann ein', { sound: 'r' }]);
});

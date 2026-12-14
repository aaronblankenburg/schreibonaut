import { expect, it } from 'vitest';
import { audible, downsample, encodeWav } from '../src/audio/clips';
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

it('auch Selbstlaute lassen sich aufnehmen; ohne Aufnahme bleiben sie, wie sie sind', () => {
  const has = (c: string) => c === 'a' || c === 'ä';
  expect(pieces('Ein A mit zwei Pünktchen: das große Ä wie Äpfel.', has)).toEqual(['Ein', { sound: 'a' }, 'mit zwei Pünktchen: das große', { sound: 'ä' }, 'wie Äpfel.']);
  expect(spoken('Schreib ein kleines e und ein O.')).toBe('Schreib ein kleines e und ein O.');
  expect(pieces('Alle Affen angeln.', has)).toEqual(['Alle Affen angeln.']);
  expect(pieces('Hör nochmal genau: A – mei – se', has)).toEqual(['Hör nochmal genau: A – mei – se']);
});

it('Stille am Anfang und Ende einer Aufnahme wird übersprungen', () => {
  const rate = 8000, d = new Float32Array(rate * 1.5);
  d[400] = 0.9; // Knacken beim Einschalten
  for (let i = rate * 0.6; i < rate * 1.0; i++) d[i] = 0.3 * Math.sin(i / 3);
  for (let i = 0; i < d.length; i++) d[i] += 0.002 * Math.sin(i * 1.7); // Rauschen
  const r = audible(d, rate);
  expect(r.start).toBeGreaterThan(0.5); expect(r.start).toBeLessThanOrEqual(0.6);
  expect(r.end).toBeGreaterThanOrEqual(1.0); expect(r.end).toBeLessThan(1.15);
  expect(audible(new Float32Array(rate), rate)).toEqual({ start: 0, end: 1 });
});

it('Aufnahmen werden als 16-Bit-WAV verpackt', () => {
  const w = encodeWav(new Float32Array([0, 1, -1, 2]), 16000), v = new DataView(w.buffer);
  expect(String.fromCharCode(...w.subarray(0, 4))).toBe('RIFF');
  expect(w.length).toBe(44 + 8);
  expect(v.getUint32(24, true)).toBe(16000);
  expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true), v.getInt16(50, true)]).toEqual([0, 32767, -32767, 32767]);
});

it('Aufnahmen werden auf 16 kHz heruntergerechnet', () => {
  const d = downsample(new Float32Array(48000).fill(0.5), 48000);
  expect(d.length).toBe(16000);
  expect(d[0]).toBeCloseTo(0.5); expect(d[15999]).toBeCloseTo(0.5);
  expect(downsample(new Float32Array(44100), 44100).length).toBe(16000);
  expect(downsample(new Float32Array(8000), 8000).length).toBe(8000);
});

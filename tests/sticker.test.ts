import { expect, it } from 'vitest';
import { STARS_PER_STICKER, STICKERS, stickersFor } from '../src/state/progress';

it('das erste Album füllt sich ab dem ersten Stern', () => {
  expect(stickersFor(0, 240)).toEqual({ count: 0, toNext: 8 });
  expect(stickersFor(17, 240)).toEqual({ count: 2, toNext: 7 });
  expect(stickersFor(239, 240).count).toBe(29);
  expect(stickersFor(240, 240)).toEqual({ count: 30, toNext: 8 });
  expect(stickersFor(250, 240)).toEqual({ count: 31, toNext: 6 });
});

it('wer schon viele Sterne hat, verdient die neuen Sticker neu', () => {
  expect(stickersFor(613, 613)).toEqual({ count: 30, toNext: 8 });
  expect(stickersFor(620, 613)).toEqual({ count: 30, toNext: 1 });
  expect(stickersFor(621, 613)).toEqual({ count: 31, toNext: 8 });
  expect(stickersFor(613 + 30 * STARS_PER_STICKER + 50, 613).count).toBe(STICKERS.length);
  expect(new Set(STICKERS).size).toBe(STICKERS.length);
  expect(STICKERS.length).toBe(60);
});
